import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createWallet } from '../src/core/crypto.js';
import {
  createTxIn,
  createTxOut,
  buildTransaction,
  calculateTxId,
  signTransaction,
  buildManualSelection,
  getUtxoKey,
  validateTransaction,
} from '../src/core/transaction.js';
import {
  getWalletUTXOs,
  getWalletBalance,
  selectCoins,
  applyTransactionToPool,
} from '../src/core/utxoPool.js';

async function setupLedger() {
  const alice = await createWallet('Alice');
  const bob = await createWallet('Bob');
  const charlie = await createWallet('Charlie');

  const genesisTx = buildTransaction({
    inputs: [],
    outputs: [
      createTxOut({ address: alice.address, amount: 50 }),
      createTxOut({ address: alice.address, amount: 40 }),
      createTxOut({ address: bob.address, amount: 30 }),
    ],
    isCoinbase: true,
  });
  genesisTx.txId = await calculateTxId(genesisTx);
  const pool = applyTransactionToPool({}, genesisTx);

  return { alice, bob, charlie, genesisTx, pool };
}

async function buildSignedTransfer({ sender, receiverAddress, amount, pool, selectedUtxos }) {
  const utxos = selectedUtxos || selectCoins(getWalletUTXOs(pool, sender.address), amount).selected;
  const totalSelected = utxos.reduce((sum, u) => sum + u.amount, 0);
  const change = totalSelected - amount;

  const inputs = utxos.map((u) =>
    createTxIn({
      txId: u.txId,
      outputIndex: u.outputIndex,
      publicKey: sender.publicKeyHex,
    })
  );
  const outputs = [createTxOut({ address: receiverAddress, amount })];
  if (change > 0) {
    outputs.push(createTxOut({ address: sender.address, amount: change }));
  }

  const rawTx = buildTransaction({ inputs, outputs });
  return signTransaction(rawTx, sender.privateKeyJwk);
}

describe('transaction — buildManualSelection & getUtxoKey', () => {
  it('tạo UTXO key đúng định dạng txId:outputIndex', () => {
    assert.equal(getUtxoKey('abc123', 2), 'abc123:2');
  });

  it('kiểm tra chọn UTXO thủ công hợp lệ và các đầu vào không hợp lệ', () => {
    const picked = [
      { txId: 'a', outputIndex: 0, amount: 40 },
      { txId: 'b', outputIndex: 1, amount: 50 },
    ];

    const ok = buildManualSelection(picked, 70);
    assert.deepEqual(ok, { selected: picked, totalSelected: 90, change: 20 });

    assert.equal(buildManualSelection([], 10), null);
    assert.equal(buildManualSelection(null, 10), null);
    assert.equal(buildManualSelection(picked, 0), null);
    assert.equal(buildManualSelection(picked, -5), null);
    assert.equal(buildManualSelection(picked, Number.NaN), null);
    assert.equal(buildManualSelection(picked, 95), null);
  });
});

describe('transaction — Happy path & Validate 7 bước', () => {
  it('chấp nhận giao dịch hợp lệ qua đủ 7 bước và cập nhật UTXO Pool chính xác', async () => {
    const { alice, bob, pool } = await setupLedger();

    const tx = await buildSignedTransfer({
      sender: alice,
      receiverAddress: bob.address,
      amount: 70,
      pool,
    });

    const report = await validateTransaction(tx, pool);
    assert.equal(report.valid, true);
    assert.equal(report.error, null);
    assert.equal(report.totalIn, 90);
    assert.equal(report.totalOut, 90);
    assert.equal(report.steps.length, 7);
    assert.ok(report.steps.every((s) => s.passed));

    const nextPool = applyTransactionToPool(pool, tx);
    assert.equal(getWalletBalance(nextPool, alice.address), 20);
    assert.equal(getWalletBalance(nextPool, bob.address), 100);
  });

  it('chấp nhận giao dịch có phí (totalIn > totalOut) và từ chối/chấp nhận đúng Coinbase', async () => {
    const { alice, bob, pool } = await setupLedger();
    const utxo50 = getWalletUTXOs(pool, alice.address).find((u) => u.amount === 50);

    const rawFeeTx = buildTransaction({
      inputs: [
        createTxIn({
          txId: utxo50.txId,
          outputIndex: utxo50.outputIndex,
          publicKey: alice.publicKeyHex,
        }),
      ],
      outputs: [createTxOut({ address: bob.address, amount: 45 })],
    });
    const feeTx = await signTransaction(rawFeeTx, alice.privateKeyJwk);

    const feeReport = await validateTransaction(feeTx, pool);
    assert.equal(feeReport.valid, true);
    assert.equal(feeReport.totalIn, 50);
    assert.equal(feeReport.totalOut, 45);

    const badCoinbase = buildTransaction({
      inputs: [],
      outputs: [createTxOut({ address: alice.address, amount: 0 })],
      isCoinbase: true,
    });
    const cbReport = await validateTransaction(badCoinbase, pool);
    assert.equal(cbReport.valid, false);
    assert.equal(cbReport.steps[0].rule, 'Coinbase Output');
  });
});

describe('transaction — Kiểm thử 7 quy tắc từ chối & 3 kịch bản Double-Spending', () => {
  it('Bước 1 & 2: từ chối Tx null, rỗng Input/Output hoặc Output có giá trị <= 0', async () => {
    const { alice, bob, pool } = await setupLedger();

    const nullRes = await validateTransaction(null, pool);
    assert.equal(nullRes.valid, false);
    assert.equal(nullRes.steps[0].rule, 'Cấu trúc giao dịch');

    const noInputRes = await validateTransaction(
      buildTransaction({ inputs: [], outputs: [createTxOut({ address: bob.address, amount: 10 })] }),
      pool
    );
    assert.equal(noInputRes.valid, false);
    assert.match(noInputRes.steps[0].rule, /^1\./);

    const utxo = getWalletUTXOs(pool, alice.address)[0];
    const zeroOutTx = buildTransaction({
      inputs: [
        createTxIn({
          txId: utxo.txId,
          outputIndex: utxo.outputIndex,
          publicKey: alice.publicKeyHex,
        }),
      ],
      outputs: [createTxOut({ address: bob.address, amount: 0 })],
    });
    const zeroOutRes = await validateTransaction(zeroOutTx, pool);
    assert.equal(zeroOutRes.valid, false);
    assert.match(zeroOutRes.steps[1].rule, /^2\./);
  });

  it('Double-Spending dạng 1 (Bước 3): từ chối Tx chứa 2 TxIn trỏ cùng 1 UTXO', async () => {
    const { alice, bob, pool } = await setupLedger();
    const utxo50 = getWalletUTXOs(pool, alice.address).find((u) => u.amount === 50);

    const dupInput = createTxIn({
      txId: utxo50.txId,
      outputIndex: utxo50.outputIndex,
      publicKey: alice.publicKeyHex,
    });
    const rawDupTx = buildTransaction({
      inputs: [dupInput, { ...dupInput }],
      outputs: [createTxOut({ address: bob.address, amount: 80 })],
    });
    const signedDupTx = await signTransaction(rawDupTx, alice.privateKeyJwk);

    const res = await validateTransaction(signedDupTx, pool);
    assert.equal(res.valid, false);
    const failed = res.steps.at(-1);
    assert.equal(failed.passed, false);
    assert.match(failed.rule, /^3\./);
  });

  it('Double-Spending dạng 2 (Bước 4): từ chối phát lại (replay) giao dịch đã chi tiêu', async () => {
    const { alice, bob, pool } = await setupLedger();

    const tx = await buildSignedTransfer({
      sender: alice,
      receiverAddress: bob.address,
      amount: 40,
      pool,
    });

    const firstCheck = await validateTransaction(tx, pool);
    assert.equal(firstCheck.valid, true);
    const updatedPool = applyTransactionToPool(pool, tx);

    const replayCheck = await validateTransaction(tx, updatedPool);
    assert.equal(replayCheck.valid, false);
    const failed = replayCheck.steps.at(-1);
    assert.equal(failed.passed, false);
    assert.match(failed.rule, /^4\./);
  });

  it('Double-Spending dạng 3 (Bước 4): xung đột 2 Tx khác nhau cùng ký trên 1 UTXO', async () => {
    const { alice, bob, charlie, pool } = await setupLedger();
    const targetUtxo = getWalletUTXOs(pool, alice.address).find((u) => u.amount === 50);

    // Alice ký sẵn 2 giao dịch cùng dùng 1 UTXO 50 Token
    const txToBob = await buildSignedTransfer({
      sender: alice,
      receiverAddress: bob.address,
      amount: 50,
      pool,
      selectedUtxos: [targetUtxo],
    });
    const txToCharlie = await buildSignedTransfer({
      sender: alice,
      receiverAddress: charlie.address,
      amount: 50,
      pool,
      selectedUtxos: [targetUtxo],
    });

    // Tx gửi Bob được xác nhận và xóa UTXO khỏi Pool
    const resBob = await validateTransaction(txToBob, pool);
    assert.equal(resBob.valid, true);
    const poolAfterBob = applyTransactionToPool(pool, txToBob);

    // Tx gửi Charlie cùng UTXO đó lập tức bị từ chối ở bước 4
    const resCharlie = await validateTransaction(txToCharlie, poolAfterBob);
    assert.equal(resCharlie.valid, false);
    assert.match(resCharlie.steps.at(-1).rule, /^4\./);
    assert.equal(getWalletBalance(poolAfterBob, charlie.address), 0);
  });

  it('Bước 5: từ chối khi giả mạo dữ liệu sau ký hoặc dùng khóa của ví khác', async () => {
    const { alice, bob, charlie, pool } = await setupLedger();

    const validTx = await buildSignedTransfer({
      sender: alice,
      receiverAddress: bob.address,
      amount: 30,
      pool,
    });

    // Giả mạo amount sau khi đã ký
    const tamperedTx = {
      ...validTx,
      outputs: validTx.outputs.map((o, idx) => (idx === 0 ? { ...o, amount: 35 } : o)),
    };
    const tamperRes = await validateTransaction(tamperedTx, pool);
    assert.equal(tamperRes.valid, false);
    assert.match(tamperRes.steps.at(-1).rule, /^5\./);

    // Charlie cố ký vào UTXO của Alice bằng Private/Public Key của Charlie
    const aliceUtxo = getWalletUTXOs(pool, alice.address)[0];
    const stolenRaw = buildTransaction({
      inputs: [
        createTxIn({
          txId: aliceUtxo.txId,
          outputIndex: aliceUtxo.outputIndex,
          publicKey: charlie.publicKeyHex,
        }),
      ],
      outputs: [createTxOut({ address: charlie.address, amount: aliceUtxo.amount })],
    });
    const stolenSigned = await signTransaction(stolenRaw, charlie.privateKeyJwk);
    const ownerRes = await validateTransaction(stolenSigned, pool);
    assert.equal(ownerRes.valid, false);
    assert.match(ownerRes.steps.at(-1).rule, /^5\./);
  });

  it('Bước 6 & 7: từ chối khi Input < Output hoặc txId bị sai lệch', async () => {
    const { alice, bob, pool } = await setupLedger();
    const utxo40 = getWalletUTXOs(pool, alice.address).find((u) => u.amount === 40);

    // Input (40) < Output (45) -> fail bước 6
    const rawInflated = buildTransaction({
      inputs: [
        createTxIn({
          txId: utxo40.txId,
          outputIndex: utxo40.outputIndex,
          publicKey: alice.publicKeyHex,
        }),
      ],
      outputs: [createTxOut({ address: bob.address, amount: 45 })],
    });
    const signedInflated = await signTransaction(rawInflated, alice.privateKeyJwk);
    const inflateRes = await validateTransaction(signedInflated, pool);
    assert.equal(inflateRes.valid, false);
    assert.match(inflateRes.steps.at(-1).rule, /^6\./);

    // Chữ ký hợp lệ nhưng txId bị thay đổi -> fail bước 7
    const validTx = await buildSignedTransfer({
      sender: alice,
      receiverAddress: bob.address,
      amount: 40,
      pool,
      selectedUtxos: [utxo40],
    });
    const badTxId = { ...validTx, txId: 'f'.repeat(64) };
    const txIdRes = await validateTransaction(badTxId, pool);
    assert.equal(txIdRes.valid, false);
    assert.match(txIdRes.steps.at(-1).rule, /^7\./);
  });
});
