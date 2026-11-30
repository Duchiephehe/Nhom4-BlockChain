import { sha256, signData, verifySignature, addressFromPublicKey } from './crypto.js';

/**
 * Module Transaction (Nhiệm vụ cốt lõi của Thành viên 3)
 * - Định nghĩa TxIn, TxOut, Transaction
 * - Tính toán TxId & dữ liệu cần ký
 * - Validate Transaction theo đúng 6 quy tắc của mô hình UTXO
 */

/**
 * Tạo một Transaction Input (tham chiếu tới UTXO cũ chưa tiêu)
 */
export function createTxIn({ txId, outputIndex, publicKey = '', signature = '' }) {
  return {
    txId,
    outputIndex,
    publicKey,
    signature,
  };
}

/**
 * Tạo một Transaction Output (tạo UTXO mới cho người nhận hoặc tiền thối)
 */
export function createTxOut({ address, amount }) {
  return {
    address,
    amount: Number(amount),
  };
}

/**
 * Chuẩn hóa dữ liệu giao dịch để ký số (loại bỏ signature khỏi TxIn)
 */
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

/**
 * Tính mã định danh giao dịch (txId) bằng SHA-256
 */
export async function calculateTxId(tx) {
  const payload = JSON.stringify({
    inputs: tx.inputs,
    outputs: tx.outputs,
    timestamp: tx.timestamp,
    isCoinbase: Boolean(tx.isCoinbase),
  });
  return sha256(payload);
}

/**
 * Tạo giao dịch mới (chưa ký)
 */
export function buildTransaction({ inputs, outputs, isCoinbase = false }) {
  return {
    txId: '',
    inputs,
    outputs,
    timestamp: Date.now(),
    isCoinbase,
  };
}

/**
 * Ký toàn bộ TxIn của giao dịch bằng Private Key của người gửi và tính txId
 */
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

/**
 * Tạo khóa định danh cho một UTXO trong UTXO Pool
 */
export function getUtxoKey(txId, outputIndex) {
  return `${txId}:${outputIndex}`;
}

/**
 * Kiểm tra tính hợp lệ của một Transaction (Validate Transaction)
 * Trả về { valid: boolean, steps: Array<{ rule, passed, detail }>, totalIn, totalOut, error }
 */
export async function validateTransaction(tx, utxoPool) {
  const steps = [];
  const fail = (rule, detail) => {
    steps.push({ rule, passed: false, detail });
    return { valid: false, steps, totalIn: 0, totalOut: 0, error: detail };
  };

  if (!tx) {
    return fail('Cấu trúc giao dịch', 'Giao dịch không tồn tại (null/undefined).');
  }

  // Giao dịch Coinbase (khởi tạo token ban đầu) không có TxIn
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

  // Quy tắc 1: Inputs và Outputs không được rỗng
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

  // Quy tắc 2: Tất cả Output phải có amount > 0 và có address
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

  // Quy tắc 3 & 4: Tồn tại trong UTXO Pool (Chống Double-spending) & Không trùng TxIn trong cùng 1 Tx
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

  // Quy tắc 5: Xác minh chữ ký số & quyền sở hữu UTXO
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

  // Quy tắc 6: Cân bằng giá trị (Tổng Input >= Tổng Output)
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

  return { valid: true, steps, totalIn, totalOut, error: null };
}
