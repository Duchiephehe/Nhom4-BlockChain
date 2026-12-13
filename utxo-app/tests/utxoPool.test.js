import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getWalletUTXOs,
  getWalletBalance,
  selectCoins,
  applyTransactionToPool,
} from '../src/core/utxoPool.js';

function createSamplePool() {
  return {
    'tx0:0': { txId: 'tx0', outputIndex: 0, address: 'utxo_alice', amount: 50 },
    'tx0:1': { txId: 'tx0', outputIndex: 1, address: 'utxo_alice', amount: 40 },
    'tx0:2': { txId: 'tx0', outputIndex: 2, address: 'utxo_bob', amount: 30 },
    'tx1:0': { txId: 'tx1', outputIndex: 0, address: 'utxo_alice', amount: 30 },
  };
}

describe('utxoPool — Truy vấn ví & Số dư', () => {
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

  it('trả về mảng rỗng và số dư 0 khi ví chưa có UTXO', () => {
    const pool = createSamplePool();

    assert.deepEqual(getWalletUTXOs(pool, 'utxo_charlie'), []);
    assert.equal(getWalletBalance(pool, 'utxo_charlie'), 0);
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

    // Đảm bảo không làm thay đổi thứ tự mảng đầu vào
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

  it('trả về null khi tổng UTXO không đủ hoặc ví rỗng', () => {
    const aliceUtxos = getWalletUTXOs(createSamplePool(), 'utxo_alice');

    assert.equal(selectCoins(aliceUtxos, 121, 'smallest'), null);
    assert.equal(selectCoins([], 10, 'smallest'), null);
  });

  it.todo('Giai đoạn 2: trả về null khi targetAmount <= 0 hoặc NaN trong selectCoins');
  it.todo('Giai đoạn 2: bổ sung chiến lược optimal (khớp chính xác / ít tiền thối nhất)');
});

describe('utxoPool — Cập nhật UTXO Pool (applyTransactionToPool)', () => {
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

    // Không đột biến currentPool cũ
    assert.deepEqual(currentPool, snapshotBefore);

    // Hai UTXO đã tiêu phải bị xóa khỏi nextPool
    assert.equal(nextPool['tx0:1'], undefined);
    assert.equal(nextPool['tx1:0'], undefined);

    // UTXO chưa tiêu của Alice và Bob vẫn còn nguyên
    assert.ok(nextPool['tx0:0']);
    assert.ok(nextPool['tx0:2']);

    // Hai UTXO mới được sinh ra với số dư chính xác
    assert.equal(nextPool['tx_spend_1:0'].amount, 60);
    assert.equal(nextPool['tx_spend_1:1'].amount, 10);
    assert.equal(getWalletBalance(nextPool, 'utxo_alice'), 60);
    assert.equal(getWalletBalance(nextPool, 'utxo_bob'), 90);
  });
});
