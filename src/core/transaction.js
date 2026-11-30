import { sha256, signData, verifySignature, addressFromPublicKey } from './crypto.js';

export function createTxIn({ txId, outputIndex, publicKey = '', signature = '' }) {
  return {
    txId,
    outputIndex,
    publicKey,
    signature,
  };
}

export function createTxOut({ address, amount }) {
  return {
    address,
    amount: Number(amount),
  };
}

export function getSignablePayload(tx) {
  const sanitizedInputs = tx.inputs.map((inp) => ({
    txId: inp.txId,
    outputIndex: inp.outputIndex,
    publicKey: inp.publicKey,
  }));

  return JSON.stringify({
    inputs: sanitizedInputs,
    outputs: tx.outputs,
    timestamp: tx.timestamp,
    isCoinbase: Boolean(tx.isCoinbase),
  });
}

export async function calculateTxId(tx) {
  const payload = JSON.stringify({
    inputs: tx.inputs,
    outputs: tx.outputs,
    timestamp: tx.timestamp,
    isCoinbase: Boolean(tx.isCoinbase),
  });
  return sha256(payload);
}

export function buildTransaction({ inputs, outputs, isCoinbase = false }) {
  return {
    txId: '',
    inputs,
    outputs,
    timestamp: Date.now(),
    isCoinbase,
  };
}

export async function signTransaction(tx, privateKeyJwk) {
  const signable = getSignablePayload(tx);
  const signature = await signData(signable, privateKeyJwk);

  const signedInputs = tx.inputs.map((inp) => ({
    ...inp,
    signature,
  }));

  const signedTx = {
    ...tx,
    inputs: signedInputs,
  };
  signedTx.txId = await calculateTxId(signedTx);
  return signedTx;
}

export function buildManualSelection(selectedUtxos, targetAmount) {
  if (!Array.isArray(selectedUtxos) || selectedUtxos.length === 0) return null;
  if (!Number.isFinite(targetAmount) || targetAmount <= 0) return null;
  const totalSelected = selectedUtxos.reduce((sum, u) => sum + u.amount, 0);
  if (totalSelected < targetAmount) return null;
  return {
    selected: selectedUtxos,
    totalSelected,
    change: totalSelected - targetAmount,
  };
}

export function getUtxoKey(txId, outputIndex) {
  return `${txId}:${outputIndex}`;
}

export async function validateTransaction(tx, utxoPool) {
  const steps = [];
  const fail = (rule, detail) => {
    steps.push({ rule, passed: false, detail });
    return { valid: false, steps, totalIn: 0, totalOut: 0, error: detail };
  };

  if (!tx) {
    return fail('Cấu trúc giao dịch', 'Giao dịch không tồn tại (null/undefined).');
  }

  if (tx.isCoinbase) {
    const hasValidOutputs =
      Array.isArray(tx.outputs) &&
      tx.outputs.length > 0 &&
      tx.outputs.every((o) => Number.isFinite(o.amount) && o.amount > 0 && o.address);

    if (!hasValidOutputs) {
      return fail('Coinbase Output', 'Giao dịch khởi tạo phải có Output hợp lệ với số lượng > 0.');
    }
    const totalOut = tx.outputs.reduce((sum, o) => sum + o.amount, 0);
    steps.push({
      rule: 'Giao dịch khởi tạo (Coinbase)',
      passed: true,
      detail: `Phát hành hợp lệ ${totalOut} token vào hệ thống.`,
    });
    return { valid: true, steps, totalIn: 0, totalOut, error: null };
  }

  if (!Array.isArray(tx.inputs) || tx.inputs.length === 0) {
    return fail('1. Kiểm tra cấu trúc', 'Danh sách đầu vào (TxIn) không được rỗng.');
  }
  if (!Array.isArray(tx.outputs) || tx.outputs.length === 0) {
    return fail('1. Kiểm tra cấu trúc', 'Danh sách đầu ra (TxOut) không được rỗng.');
  }
  steps.push({
    rule: '1. Kiểm tra cấu trúc',
    passed: true,
    detail: `Có ${tx.inputs.length} TxIn và ${tx.outputs.length} TxOut.`,
  });

  for (let i = 0; i < tx.outputs.length; i++) {
    const out = tx.outputs[i];
    if (!out.address || !Number.isFinite(out.amount) || out.amount <= 0) {
      return fail(
        '2. Giá trị đầu ra dương',
        `TxOut #${i} không hợp lệ (số lượng phải > 0 và có địa chỉ nhận).`
      );
    }
  }
  steps.push({
    rule: '2. Giá trị đầu ra dương',
    passed: true,
    detail: 'Tất cả TxOut đều có số token > 0 và địa chỉ nhận hợp lệ.',
  });

  const seenKeys = new Set();
  const referencedUtxos = [];

  for (let i = 0; i < tx.inputs.length; i++) {
    const inp = tx.inputs[i];
    const key = getUtxoKey(inp.txId, inp.outputIndex);

    if (seenKeys.has(key)) {
      return fail(
        '3. Không trùng lặp Input',
        `Phát hiện TxIn trùng lặp trỏ tới cùng UTXO (${inp.txId.slice(0, 8)}...:${inp.outputIndex}).`
      );
    }
    seenKeys.add(key);

    const utxo = utxoPool[key];
    if (!utxo) {
      return fail(
        '4. Chống Double-spending (UTXO Pool)',
        `UTXO (${inp.txId.slice(0, 8)}...:${inp.outputIndex}) không tồn tại hoặc ĐÃ BỊ CHI TIÊU trước đó!`
      );
    }
    referencedUtxos.push({ inp, utxo, index: i });
  }

  steps.push({
    rule: '3. Không trùng lặp Input',
    passed: true,
    detail: 'Không có hai TxIn nào trỏ tới cùng một UTXO.',
  });
  steps.push({
    rule: '4. Chống Double-spending (UTXO Pool)',
    passed: true,
    detail: `Tất cả ${tx.inputs.length} UTXO đầu vào đều đang tồn tại và chưa bị tiêu trong UTXO Pool.`,
  });

  const signable = getSignablePayload(tx);
  for (const { inp, utxo, index } of referencedUtxos) {
    const derivedAddr = await addressFromPublicKey(inp.publicKey);
    if (derivedAddr !== utxo.address) {
      return fail(
        '5. Xác minh chữ ký & Quyền sở hữu',
        `TxIn #${index}: Public Key không khớp với chủ sở hữu của UTXO (${utxo.address.slice(0, 12)}...).`
      );
    }

    const sigValid = await verifySignature(signable, inp.signature, inp.publicKey);
    if (!sigValid) {
      return fail(
        '5. Xác minh chữ ký & Quyền sở hữu',
        `TxIn #${index}: Chữ ký số không hợp lệ hoặc dữ liệu giao dịch đã bị chỉnh sửa!`
      );
    }
  }
  steps.push({
    rule: '5. Xác minh chữ ký & Quyền sở hữu',
    passed: true,
    detail: 'Chữ ký số ECDSA hợp lệ và khớp với chủ sở hữu UTXO.',
  });

  const totalIn = referencedUtxos.reduce((sum, item) => sum + item.utxo.amount, 0);
  const totalOut = tx.outputs.reduce((sum, out) => sum + out.amount, 0);

  if (totalIn < totalOut) {
    return fail(
      '6. Bảo toàn giá trị (Input >= Output)',
      `Tổng đầu vào (${totalIn}) nhỏ hơn tổng đầu ra (${totalOut}). Không thể tự tạo thêm token!`
    );
  }

  steps.push({
    rule: '6. Bảo toàn giá trị (Input >= Output)',
    passed: true,
    detail: `Tổng Input (${totalIn}) = Tổng Output (${totalOut})${totalIn > totalOut ? ` (Phí: ${totalIn - totalOut})` : ''}.`,
  });

  const expectedTxId = await calculateTxId(tx);
  if (!tx.txId || tx.txId !== expectedTxId) {
    return fail(
      '7. Toàn vẹn mã giao dịch (txId)',
      'Mã txId không khớp với dữ liệu băm SHA-256 của giao dịch!'
    );
  }

  steps.push({
    rule: '7. Toàn vẹn mã giao dịch (txId)',
    passed: true,
    detail: `txId (${tx.txId.slice(0, 12)}...) khớp với SHA-256 của giao dịch.`,
  });

  return { valid: true, steps, totalIn, totalOut, error: null };
}
