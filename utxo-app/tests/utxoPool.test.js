import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  roundTokenAmount,
  getWalletUTXOs,
  getWalletBalance,
  selectCoins,
  applyTransactionToPool,
  rebuildUtxoPoolFromBlocks,
  getSpentUTXOs,
  verifyUtxoPoolConsistency,
} from '../src/core/utxoPool.js';

function createSamplePool() {
  return {
    'tx0:0': { txId: 'tx0', outputIndex: 0, address: 'utxo_alice', amount: 50 },
    'tx0:1': { txId: 'tx0', outputIndex: 1, address: 'utxo_alice', amount: 40 },
    'tx0:2': { txId: 'tx0', outputIndex: 2, address: 'utxo_bob', amount: 30 },
    'tx1:0': { txId: 'tx1', outputIndex: 0, address: 'utxo_alice', amount: 30 },
  };
}

describe('utxoPool — Truy vấn ví, Số dư & Chuẩn hóa số thập phân', () => {
  it('lọc đúng danh sách UTXO kèm key và tính tổng số dư cho từng ví', () => {
    const pool = createSamplePool();

    const aliceUtxos = getWalletUTXOs(pool, 'utxo_alice');
    assert.equal(aliceUtxos.length, 3);
    assert.deepEqual(
      aliceUtxos.map((u) => u.key),
      ['tx0:0', 'tx0:1', 'tx1:0']
    );
    assert.equal(getWalletBalance(pool, 'utxo_alice'), 120);
    assert.equal(getWalletBalance(pool, 'utxo_bob'), 30);
  });

  it('trả về mảng rỗng hoặc 0 khi ví chưa có UTXO hoặc pool không hợp lệ', () => {
    const pool = createSamplePool();

    assert.deepEqual(getWalletUTXOs(pool, 'utxo_charlie'), []);
    assert.deepEqual(getWalletUTXOs(null, 'utxo_alice'), []);
    assert.equal(getWalletBalance(pool, 'utxo_charlie'), 0);
    assert.equal(getWalletBalance(undefined, 'utxo_alice'), 0);
  });

  it('tránh sai số dấu phẩy động khi cộng trừ token thập phân (0.1 + 0.2)', () => {
    assert.equal(roundTokenAmount(0.1 + 0.2), 0.3);
    assert.equal(roundTokenAmount(-0), 0);

    const decimalPool = {
      'd:0': { txId: 'd', outputIndex: 0, address: 'utxo_alice', amount: 0.7 },
      'd:1': { txId: 'd', outputIndex: 1, address: 'utxo_alice', amount: 0.1 },
      'd:2': { txId: 'd', outputIndex: 2, address: 'utxo_alice', amount: 0.1 },
    };

    assert.equal(getWalletBalance(decimalPool, 'utxo_alice'), 0.9);
    const res = selectCoins(getWalletUTXOs(decimalPool, 'utxo_alice'), 0.9, 'smallest');
    assert.ok(res);
    assert.equal(res.totalSelected, 0.9);
    assert.equal(res.change, 0);
  });
});

describe('utxoPool — Thuật toán Coin Selection', () => {
  it('chiến lược smallest chọn UTXO nhỏ trước và tính đúng tiền thối', () => {
    const aliceUtxos = getWalletUTXOs(createSamplePool(), 'utxo_alice');
    const originalOrder = aliceUtxos.map((u) => u.key);

    const exact = selectCoins(aliceUtxos, 70, 'smallest');
    assert.ok(exact);
    assert.deepEqual(
      exact.selected.map((u) => u.amount),
      [30, 40]
    );
    assert.equal(exact.totalSelected, 70);
    assert.equal(exact.change, 0);

    const withChange = selectCoins(aliceUtxos, 60, 'smallest');
    assert.ok(withChange);
    assert.deepEqual(
      withChange.selected.map((u) => u.amount),
      [30, 40]
    );
    assert.equal(withChange.totalSelected, 70);
    assert.equal(withChange.change, 10);

    assert.deepEqual(
      aliceUtxos.map((u) => u.key),
      originalOrder
    );
  });

  it('chiến lược largest ưu tiên UTXO lớn trước', () => {
    const aliceUtxos = getWalletUTXOs(createSamplePool(), 'utxo_alice');

    const res = selectCoins(aliceUtxos, 70, 'largest');
    assert.ok(res);
    assert.deepEqual(
      res.selected.map((u) => u.amount),
      [50, 40]
    );
    assert.equal(res.totalSelected, 90);
    assert.equal(res.change, 20);
  });

  it('trả về null khi tổng UTXO không đủ, ví rỗng hoặc targetAmount không hợp lệ (<= 0 / NaN)', () => {
    const aliceUtxos = getWalletUTXOs(createSamplePool(), 'utxo_alice');

    assert.equal(selectCoins(aliceUtxos, 121, 'smallest'), null);
    assert.equal(selectCoins([], 10, 'smallest'), null);
    assert.equal(selectCoins(aliceUtxos, 0, 'smallest'), null);
    assert.equal(selectCoins(aliceUtxos, -5, 'largest'), null);
    assert.equal(selectCoins(aliceUtxos, Number.NaN, 'optimal'), null);
    assert.equal(selectCoins(aliceUtxos, Number.POSITIVE_INFINITY, 'optimal'), null);
    assert.equal(
      selectCoins([{ key: 'dust:0', txId: 'dust', outputIndex: 0, amount: 1e-10 }], 1, 'smallest'),
      null
    );
  });

  it('chiến lược optimal ưu tiên khớp chính xác, ít tiền thối và ít input nhất', () => {
    // 1) Có UTXO 50 khớp chính xác -> chọn 1 UTXO [50] thay vì [10, 40]
    const utxos1 = [
      { key: 'a:0', txId: 'a', outputIndex: 0, amount: 10 },
      { key: 'a:1', txId: 'a', outputIndex: 1, amount: 40 },
      { key: 'a:2', txId: 'a', outputIndex: 2, amount: 50 },
    ];
    const res1 = selectCoins(utxos1, 50, 'optimal');
    assert.ok(res1);
    assert.deepEqual(
      res1.selected.map((u) => u.amount),
      [50]
    );
    assert.equal(res1.change, 0);

    // 2) Tập [60, 40, 30] cần 70 -> ghép [40, 30] = 70 (change = 0) thay vì [60, 40] = 100
    const utxos2 = [
      { key: 'b:0', txId: 'b', outputIndex: 0, amount: 60 },
      { key: 'b:1', txId: 'b', outputIndex: 1, amount: 40 },
      { key: 'b:2', txId: 'b', outputIndex: 2, amount: 30 },
    ];
    const res2 = selectCoins(utxos2, 70, 'optimal');
    assert.ok(res2);
    assert.equal(res2.totalSelected, 70);
    assert.equal(res2.change, 0);
    assert.equal(res2.selected.length, 2);

    // 3) Không có tập khớp chính xác: [100, 35, 30] cần 32 -> chọn [35] (change = 3)
    const utxos3 = [
      { key: 'c:0', txId: 'c', outputIndex: 0, amount: 100 },
      { key: 'c:1', txId: 'c', outputIndex: 1, amount: 35 },
      { key: 'c:2', txId: 'c', outputIndex: 2, amount: 30 },
    ];
    const res3 = selectCoins(utxos3, 32, 'optimal');
    assert.ok(res3);
    assert.deepEqual(
      res3.selected.map((u) => u.amount),
      [35]
    );
    assert.equal(res3.change, 3);

    // 4) Nhánh fallback khi số lượng UTXO > 20 và không có 1 UTXO khớp chính xác
    const manyUtxos = [
      ...Array.from({ length: 24 }, (_, idx) => ({
        key: `m:${idx}`,
        txId: 'm',
        outputIndex: idx,
        amount: 10,
      })),
      { key: 'm:24', txId: 'm', outputIndex: 24, amount: 35 },
    ];
    const resLarge = selectCoins(manyUtxos, 32, 'optimal');
    assert.ok(resLarge);
    assert.equal(resLarge.totalSelected, 35);
    assert.equal(resLarge.change, 3);
    assert.equal(resLarge.selected.length, 1);
  });
});

describe('utxoPool — Cập nhật Pool & Bảo vệ chống Double-Spending', () => {
  it('thêm toàn bộ output khi là giao dịch Coinbase mà không xóa input', () => {
    const emptyPool = {};
    const coinbaseTx = {
      txId: 'genesis_tx',
      inputs: [],
      outputs: [
        { address: 'utxo_alice', amount: 50 },
        { address: 'utxo_bob', amount: 30 },
      ],
      isCoinbase: true,
    };

    const nextPool = applyTransactionToPool(emptyPool, coinbaseTx);

    assert.deepEqual(Object.keys(emptyPool), []);
    assert.equal(Object.keys(nextPool).length, 2);
    assert.deepEqual(nextPool['genesis_tx:0'], {
      txId: 'genesis_tx',
      outputIndex: 0,
      address: 'utxo_alice',
      amount: 50,
    });
    assert.equal(getWalletBalance(nextPool, 'utxo_alice'), 50);
    assert.equal(getWalletBalance(nextPool, 'utxo_bob'), 30);
  });

  it('xóa UTXO đầu vào đã tiêu, thêm UTXO nhận + tiền thối và giữ nguyên pool cũ', () => {
    const currentPool = createSamplePool();
    const snapshotBefore = structuredClone(currentPool);

    const spendTx = {
      txId: 'tx_spend_1',
      inputs: [
        { txId: 'tx0', outputIndex: 1, publicKey: 'pk', signature: 'sig' },
        { txId: 'tx1', outputIndex: 0, publicKey: 'pk', signature: 'sig' },
      ],
      outputs: [
        { address: 'utxo_bob', amount: 60 },
        { address: 'utxo_alice', amount: 10 },
      ],
      isCoinbase: false,
    };

    const nextPool = applyTransactionToPool(currentPool, spendTx);

    assert.deepEqual(currentPool, snapshotBefore);
    assert.equal(nextPool['tx0:1'], undefined);
    assert.equal(nextPool['tx1:0'], undefined);
    assert.ok(nextPool['tx0:0']);
    assert.ok(nextPool['tx0:2']);
    assert.equal(nextPool['tx_spend_1:0'].amount, 60);
    assert.equal(nextPool['tx_spend_1:1'].amount, 10);
    assert.equal(getWalletBalance(nextPool, 'utxo_alice'), 60);
    assert.equal(getWalletBalance(nextPool, 'utxo_bob'), 90);
  });

  it('ném lỗi ở tầng UTXO Pool nếu cố tiêu UTXO không tồn tại hoặc trùng input (Double-Spending)', () => {
    const pool = createSamplePool();

    const missingInputTx = {
      txId: 'tx_bad_missing',
      inputs: [{ txId: 'tx999', outputIndex: 0 }],
      outputs: [{ address: 'utxo_bob', amount: 10 }],
      isCoinbase: false,
    };
    assert.throws(
      () => applyTransactionToPool(pool, missingInputTx),
      /không tồn tại hoặc đã bị chi tiêu/
    );

    const dupInputTx = {
      txId: 'tx_bad_dup',
      inputs: [
        { txId: 'tx0', outputIndex: 0 },
        { txId: 'tx0', outputIndex: 0 },
      ],
      outputs: [{ address: 'utxo_bob', amount: 100 }],
      isCoinbase: false,
    };
    assert.throws(
      () => applyTransactionToPool(pool, dupInputTx),
      /không tồn tại hoặc đã bị chi tiêu/
    );
  });
});

describe('utxoPool — Tái dựng Pool, Lịch sử Spent UTXO & Đối soát toàn vẹn', () => {
  it('tái dựng đúng UTXO Pool, trích xuất Spent UTXO và phát hiện sai lệch khi đối soát', () => {
    const blocks = [
      {
        index: 0,
        transactions: [
          {
            txId: 'tx_gen',
            timestamp: 1000,
            isCoinbase: true,
            inputs: [],
            outputs: [
              { address: 'utxo_alice', amount: 50 },
              { address: 'utxo_bob', amount: 30 },
            ],
          },
        ],
      },
      {
        index: 1,
        transactions: [
          {
            txId: 'tx_pay',
            timestamp: 2000,
            isCoinbase: false,
            inputs: [{ txId: 'tx_gen', outputIndex: 0 }],
            outputs: [
              { address: 'utxo_bob', amount: 20 },
              { address: 'utxo_alice', amount: 30 },
            ],
          },
        ],
      },
    ];

    const rebuilt = rebuildUtxoPoolFromBlocks(blocks);
    assert.equal(Object.keys(rebuilt).length, 3);
    assert.equal(getWalletBalance(rebuilt, 'utxo_alice'), 30);
    assert.equal(getWalletBalance(rebuilt, 'utxo_bob'), 50);

    const spent = getSpentUTXOs(blocks);
    assert.equal(spent.length, 1);
    assert.deepEqual(spent[0], {
      key: 'tx_gen:0',
      txId: 'tx_gen',
      outputIndex: 0,
      address: 'utxo_alice',
      amount: 50,
      spentByTxId: 'tx_pay',
      spentInBlockIndex: 1,
      spentAt: 2000,
    });

    const okCheck = verifyUtxoPoolConsistency(rebuilt, blocks);
    assert.equal(okCheck.consistent, true);
    assert.equal(okCheck.expectedCount, 3);
    assert.equal(okCheck.actualCount, 3);
    assert.equal(okCheck.error, null);

    // Giả lập Pool bị lệch (sửa amount, thiếu key và thừa key rác)
    const driftedPool = {
      ...rebuilt,
      'tx_pay:0': { ...rebuilt['tx_pay:0'], amount: 999 },
      'fake:0': { txId: 'fake', outputIndex: 0, address: 'utxo_bob', amount: 1 },
    };
    delete driftedPool['tx_gen:1'];
    const driftCheck = verifyUtxoPoolConsistency(driftedPool, blocks);
    assert.equal(driftCheck.consistent, false);
    assert.deepEqual(driftCheck.missingKeys, ['tx_gen:1']);
    assert.deepEqual(driftCheck.extraKeys, ['fake:0']);
    assert.deepEqual(driftCheck.mismatchedKeys, ['tx_pay:0']);

    // Giả lập chuỗi Block bị lỗi double-spend bên trong -> báo lỗi rõ ràng
    const corruptBlocks = [
      ...blocks,
      {
        index: 2,
        transactions: [
          {
            txId: 'tx_double',
            timestamp: 3000,
            isCoinbase: false,
            inputs: [{ txId: 'tx_gen', outputIndex: 0 }],
            outputs: [{ address: 'utxo_bob', amount: 50 }],
          },
        ],
      },
    ];
    const corruptCheck = verifyUtxoPoolConsistency(rebuilt, corruptBlocks);
    assert.equal(corruptCheck.consistent, false);
    assert.match(corruptCheck.error, /không tồn tại hoặc đã bị chi tiêu/);
  });
});
