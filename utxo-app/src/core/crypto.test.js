import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalStringify,
  stringToBytes,
  bytesToString,
  stringToHex,
  hexToString,
  bufferToHex,
  hexToBuffer,
  hexToBase64,
  base64ToHex,
  sha256,
  calculateMerkleRoot,
  createWallet,
  addressFromPublicKey,
  exportWalletJson,
  importWalletJson,
  signData,
  verifySignature,
} from './crypto.js';

test('canonicalStringify sắp xếp key nhất quán và giữ thứ tự mảng', () => {
  const objA = { b: 2, a: 1, nested: { y: true, x: [3, 1, 2] } };
  const objB = { nested: { x: [3, 1, 2], y: true }, a: 1, b: 2 };

  assert.equal(canonicalStringify(objA), canonicalStringify(objB));
  assert.equal(
    canonicalStringify(objA),
    '{"a":1,"b":2,"nested":{"x":[3,1,2],"y":true}}'
  );
});

test('chuyển đổi qua lại string <-> bytes <-> hex <-> base64 hỗ trợ UTF-8 tiếng Việt', () => {
  const text = 'Ví A (Alice) - Chuyển 50 Token';
  const bytes = stringToBytes(text);
  assert.ok(bytes instanceof Uint8Array);
  assert.equal(bytesToString(bytes), text);

  const hex = stringToHex(text);
  assert.equal(hexToString(hex), text);
  assert.equal(bufferToHex(hexToBuffer(hex)), hex);

  const b64 = hexToBase64(hex);
  assert.equal(base64ToHex(b64), hex);

  assert.throws(() => stringToBytes(123));
  assert.throws(() => hexToBuffer('xyz'));
  assert.throws(() => hexToBuffer(null));
});

test('sha256 tạo mã băm 64 ký tự hex và có hiệu ứng tuyết lở', async () => {
  const h1 = await sha256('Nhom4-BlockChain');
  const h2 = await sha256('Nhom4-BlockChain');
  const h3 = await sha256('Nhom4-BlockChaim');

  assert.equal(h1.length, 64);
  assert.match(h1, /^[0-9a-f]{64}$/);
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);

  await assert.rejects(() => sha256(null));
});

test('calculateMerkleRoot xử lý đúng mảng rỗng, 1 phần tử, chẵn và lẻ', async () => {
  const emptyRoot = await calculateMerkleRoot([]);
  assert.equal(emptyRoot, await sha256(''));

  const tx1 = await sha256('tx1');
  const tx2 = await sha256('tx2');
  const tx3 = await sha256('tx3');

  assert.equal(await calculateMerkleRoot([tx1]), tx1);
  assert.equal(await calculateMerkleRoot([tx1, tx2]), await sha256(tx1 + tx2));

  const left = await sha256(tx1 + tx2);
  const right = await sha256(tx3 + tx3);
  assert.equal(
    await calculateMerkleRoot([tx1, tx2, tx3]),
    await sha256(left + right)
  );
});

test('createWallet, addressFromPublicKey và export/import JSON hoạt động đồng nhất', async () => {
  const wallet = await createWallet('Ví Test');
  assert.ok(wallet.address.startsWith('utxo_'));
  assert.equal(wallet.address.length, 29);
  assert.equal(await addressFromPublicKey(wallet.publicKeyHex), wallet.address);

  const json = exportWalletJson(wallet);
  const imported = await importWalletJson(json);
  assert.equal(imported.address, wallet.address);
  assert.equal(imported.publicKeyHex, wallet.publicKeyHex);
  assert.deepEqual(imported.privateKeyJwk, wallet.privateKeyJwk);

  const tampered = JSON.stringify({ ...JSON.parse(json), address: 'utxo_000000' });
  await assert.rejects(() => importWalletJson(tampered));
});

test('signData và verifySignature xác minh đúng và từ chối dữ liệu giả mạo', async () => {
  const alice = await createWallet('Alice');
  const bob = await createWallet('Bob');
  const payload = canonicalStringify({ from: alice.address, to: bob.address, amount: 50 });

  const signature = await signData(payload, alice.privateKeyJwk);
  assert.match(signature, /^[0-9a-f]+$/);

  assert.equal(await verifySignature(payload, signature, alice.publicKeyHex), true);
  assert.equal(await verifySignature(`${payload} `, signature, alice.publicKeyHex), false);
  assert.equal(await verifySignature(payload, signature, bob.publicKeyHex), false);
  assert.equal(await verifySignature(payload, '', alice.publicKeyHex), false);
  assert.equal(await verifySignature(null, signature, alice.publicKeyHex), false);

  await assert.rejects(() => signData(123, alice.privateKeyJwk));
  await assert.rejects(() => signData(payload, null));
});
