import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  bufferToHex,
  hexToBuffer,
  hexToBase64,
  base64ToHex,
  formatAddressShort,
  sha256,
  createWallet,
  addressFromPublicKey,
  exportWalletJson,
  importWalletJson,
  signData,
  verifySignature,
} from '../src/core/crypto.js';
import { createBlock, validateChain } from '../src/core/blockchain.js';
import { buildTransaction, createTxOut, calculateTxId } from '../src/core/transaction.js';

describe('crypto — Hash SHA-256 & Chuyển đổi định dạng', () => {
  it('sha256 tạo digest 64 ký tự hex nhất quán và có hiệu ứng tuyết lở', async () => {
    const h1 = await sha256('Nhom4-BlockChain');
    const h2 = await sha256('Nhom4-BlockChain');
    const h3 = await sha256('Nhom4-BlockChaiN');

    assert.equal(h1.length, 64);
    assert.match(h1, /^[0-9a-f]{64}$/);
    assert.equal(h1, h2);
    assert.notEqual(h1, h3);
  });

  it('chuyển đổi khứ hồi Hex <-> Buffer <-> Base64 và báo lỗi Hex sai', () => {
    const rawHex = '00ff10a5bc';
    const buf = hexToBuffer(`0x${rawHex}`);
    assert.equal(bufferToHex(buf), rawHex);

    const b64 = hexToBase64(rawHex);
    assert.ok(b64.length > 0);
    assert.equal(base64ToHex(b64), rawHex);

    assert.throws(() => hexToBuffer('xyz'), /Hex không hợp lệ/);
    assert.throws(() => hexToBuffer('abc'), /Hex không hợp lệ/);
    assert.equal(hexToBase64('invalid-hex'), '');
    assert.equal(base64ToHex('!!!invalid-base64!!!'), '');

    assert.equal(formatAddressShort('utxo_1234567890abcdef1234', 10, 6), 'utxo_12345...ef1234');
    assert.equal(formatAddressShort('short', 10, 6), 'short');
  });
});

describe('crypto — Ví ECDSA P-256, Ký số & Import/Export JSON', () => {
  it('tạo ví hợp lệ, dẫn xuất đúng địa chỉ và export/import khứ hồi', async () => {
    const wallet = await createWallet('Ví Dương');
    assert.equal(wallet.label, 'Ví Dương');
    assert.match(wallet.address, /^utxo_[0-9a-f]{24}$/);
    assert.equal(await addressFromPublicKey(wallet.publicKeyHex), wallet.address);
    assert.equal(await addressFromPublicKey(''), '');

    const json = exportWalletJson(wallet);
    const imported = await importWalletJson(json);
    assert.equal(imported.address, wallet.address);
    assert.equal(imported.publicKeyHex, wallet.publicKeyHex);
    assert.deepEqual(imported.privateKeyJwk, wallet.privateKeyJwk);

    // Từ chối khi địa chỉ trong JSON không khớp Public Key
    const parsed = JSON.parse(json);
    parsed.address = 'utxo_000000000000000000000000';
    await assert.rejects(() => importWalletJson(JSON.stringify(parsed)), /không khớp/);

    // Từ chối khi thiếu khóa
    await assert.rejects(() => importWalletJson('{}'), /thiếu publicKeyHex/);
  });

  it('ký số và xác minh chữ ký ECDSA P-256 chính xác', async () => {
    const alice = await createWallet('Alice');
    const bob = await createWallet('Bob');
    const message = 'Chuyển 70 Token cho Ví B';

    const sig = await signData(message, alice.privateKeyJwk);
    assert.equal(await verifySignature(message, sig, alice.publicKeyHex), true);
    assert.equal(await verifySignature(`${message}!`, sig, alice.publicKeyHex), false);
    assert.equal(await verifySignature(message, sig, bob.publicKeyHex), false);
    assert.equal(await verifySignature(message, '', alice.publicKeyHex), false);
    assert.equal(await verifySignature(message, 'not-hex', alice.publicKeyHex), false);
  });
});

describe('blockchain — Tạo Block & Kiểm tra toàn vẹn chuỗi', () => {
  it('xác nhận chuỗi hợp lệ và phát hiện khi sửa dữ liệu Block hoặc đứt gãy previousHash', async () => {
    const tx0 = buildTransaction({
      inputs: [],
      outputs: [createTxOut({ address: 'utxo_alice', amount: 100 })],
      isCoinbase: true,
    });
    tx0.txId = await calculateTxId(tx0);

    const block0 = await createBlock({
      index: 0,
      previousHash: '0'.repeat(64),
      transactions: [tx0],
    });
    const block1 = await createBlock({
      index: 1,
      previousHash: block0.hash,
      transactions: [],
    });

    const validReport = await validateChain([block0, block1]);
    assert.equal(validReport.valid, true);
    assert.equal(validReport.results.length, 2);
    assert.ok(validReport.results.every((r) => r.valid));

    // Giả lập sửa số tiền trong Block #0
    const tamperedChain = [
      {
        ...block0,
        transactions: [
          {
            ...tx0,
            outputs: [{ address: 'utxo_alice', amount: 9999 }],
          },
        ],
      },
      block1,
    ];
    const tamperedReport = await validateChain(tamperedChain);
    assert.equal(tamperedReport.valid, false);
    assert.equal(tamperedReport.results[0].valid, false);
    assert.match(tamperedReport.results[0].detail, /không khớp với dữ liệu/);

    // Giả lập tạo Block #1 hợp lệ về hash nội bộ nhưng previousHash không nối vào Block #0
    const brokenLinkBlock1 = await createBlock({
      index: 1,
      previousHash: 'a'.repeat(64),
      transactions: [],
    });
    const brokenLinkChain = [block0, brokenLinkBlock1];
    const brokenReport = await validateChain(brokenLinkChain);
    assert.equal(brokenReport.valid, false);
    assert.equal(brokenReport.results[0].valid, true);
    assert.equal(brokenReport.results[1].valid, false);
    assert.match(brokenReport.results[1].detail, /previousHash không khớp/);
  });
});
