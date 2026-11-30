/**
 * Module Mật mã học (Phần giao diện với Thành viên 2)
 * Sử dụng Web Crypto API chuẩn trình duyệt:
 * - SHA-256 cho hàm băm
 * - ECDSA (P-256) cho cặp khóa Private/Public Key và Chữ ký số
 */

const encoder = new TextEncoder();

function bufferToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBuffer(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes.buffer;
}

/**
 * Băm chuỗi dữ liệu bằng SHA-256 -> trả về chuỗi hex 64 ký tự
 */
export async function sha256(message) {
  const data = encoder.encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return bufferToHex(hashBuffer);
}

/**
 * Tạo một Ví mới gồm cặp khóa ECDSA (P-256) và địa chỉ ví rút gọn từ Public Key
 */
export async function createWallet(label = 'Ví mới') {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );

  const publicKeyRaw = await crypto.subtle.exportKey('raw', keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);

  const publicKeyHex = bufferToHex(publicKeyRaw);
  const pubHash = await sha256(publicKeyHex);
  const address = `utxo_${pubHash.slice(0, 24)}`;

  return {
    id: crypto.randomUUID(),
    label,
    address,
    publicKeyHex,
    privateKeyJwk,
  };
}

/**
 * Suy ra địa chỉ ví từ Public Key Hex (dùng khi xác minh chủ sở hữu UTXO)
 */
export async function addressFromPublicKey(publicKeyHex) {
  if (!publicKeyHex) return '';
  const pubHash = await sha256(publicKeyHex);
  return `utxo_${pubHash.slice(0, 24)}`;
}

/**
 * Ký số dữ liệu bằng Private Key (JWK)
 */
export async function signData(dataString, privateKeyJwk) {
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    privateKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const signatureBuffer = await crypto.subtle.sign(
    { name: 'ECDSA', hash: { name: 'SHA-256' } },
    privateKey,
    encoder.encode(dataString)
  );

  return bufferToHex(signatureBuffer);
}

/**
 * Xác minh chữ ký số bằng Public Key Hex
 */
export async function verifySignature(dataString, signatureHex, publicKeyHex) {
  try {
    if (!signatureHex || !publicKeyHex) return false;
    const publicKey = await crypto.subtle.importKey(
      'raw',
      hexToBuffer(publicKeyHex),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );

    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: { name: 'SHA-256' } },
      publicKey,
      hexToBuffer(signatureHex),
      encoder.encode(dataString)
    );
  } catch {
    return false;
  }
}
