const encoder = new TextEncoder();

export function bufferToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hexToBuffer(hex) {
  const clean = hex.replace(/^0x/i, '').trim();
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) {
    throw new Error('Chuỗi Hex không hợp lệ.');
  }
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) {
    bytes[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  }
  return bytes.buffer;
}

export function hexToBase64(hex) {
  try {
    const bytes = new Uint8Array(hexToBuffer(hex));
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  } catch {
    return '';
  }
}

export function base64ToHex(base64) {
  try {
    const binary = atob(base64.trim());
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bufferToHex(bytes.buffer);
  } catch {
    return '';
  }
}

export function formatAddressShort(address, head = 10, tail = 6) {
  if (!address || address.length <= head + tail) return address || '';
  return `${address.slice(0, head)}...${address.slice(-tail)}`;
}

export async function sha256(message) {
  const data = encoder.encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return bufferToHex(hashBuffer);
}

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

export async function addressFromPublicKey(publicKeyHex) {
  if (!publicKeyHex) return '';
  const pubHash = await sha256(publicKeyHex);
  return `utxo_${pubHash.slice(0, 24)}`;
}

export function exportWalletJson(wallet) {
  return JSON.stringify(
    {
      label: wallet.label,
      address: wallet.address,
      publicKeyHex: wallet.publicKeyHex,
      publicKeyBase64: hexToBase64(wallet.publicKeyHex),
      privateKeyJwk: wallet.privateKeyJwk,
    },
    null,
    2
  );
}

export async function importWalletJson(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || !parsed.publicKeyHex || !parsed.privateKeyJwk) {
    throw new Error('File ví JSON thiếu publicKeyHex hoặc privateKeyJwk.');
  }
  const derivedAddress = await addressFromPublicKey(parsed.publicKeyHex);
  if (parsed.address && parsed.address !== derivedAddress) {
    throw new Error('Địa chỉ ví không khớp với Public Key.');
  }
  return {
    id: crypto.randomUUID(),
    label: parsed.label || 'Ví đã nhập',
    address: derivedAddress,
    publicKeyHex: parsed.publicKeyHex,
    privateKeyJwk: parsed.privateKeyJwk,
  };
}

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
