const encoder = new TextEncoder();
const decoder = new TextDecoder();

function sortObjectKeys(value) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(sortObjectKeys);
  }
  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    sorted[key] = sortObjectKeys(value[key]);
  }
  return sorted;
}

export function canonicalStringify(value) {
  return JSON.stringify(sortObjectKeys(value));
}

export function bufferToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function stringToBytes(str) {
  if (typeof str !== 'string') {
    throw new Error('Dữ liệu đầu vào phải là chuỗi (string).');
  }
  return encoder.encode(str);
}

export function bytesToString(bytes) {
  if (bytes instanceof Uint8Array) {
    return decoder.decode(bytes);
  }
  if (bytes instanceof ArrayBuffer) {
    return decoder.decode(new Uint8Array(bytes));
  }
  throw new Error('Dữ liệu đầu vào phải là Uint8Array hoặc ArrayBuffer.');
}

export function stringToHex(str) {
  return bufferToHex(stringToBytes(str).buffer);
}

export function hexToString(hex) {
  return bytesToString(hexToBuffer(hex));
}

export function hexToBuffer(hex) {
  if (typeof hex !== 'string') {
    throw new Error('Chuỗi Hex không hợp lệ.');
  }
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
  const data = stringToBytes(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return bufferToHex(hashBuffer);
}


export async function calculateMerkleRoot(txIds) {
  if (!Array.isArray(txIds)) {
    throw new Error('Danh sách txId phải là một mảng.');
  }
  if (txIds.length === 0) {
    return sha256('');
  }
  for (const id of txIds) {
    if (typeof id !== 'string' || !id.trim()) {
      throw new Error('Mỗi txId trong Merkle Tree phải là chuỗi hợp lệ.');
    }
  }

  let level = [...txIds];
  while (level.length > 1) {
    if (level.length % 2 === 1) {
      level.push(level[level.length - 1]);
    }
    const nextLevel = [];
    for (let i = 0; i < level.length; i += 2) {
      nextLevel.push(await sha256(level[i] + level[i + 1]));
    }
    level = nextLevel;
  }

  return level[0];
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
  if (typeof dataString !== 'string') {
    throw new Error('Dữ liệu cần ký phải là chuỗi (string).');
  }
  if (!privateKeyJwk || typeof privateKeyJwk !== 'object') {
    throw new Error('Private Key (JWK) không hợp lệ.');
  }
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
    stringToBytes(dataString)
  );

  return bufferToHex(signatureBuffer);
}

export async function verifySignature(dataString, signatureHex, publicKeyHex) {
  try {
    if (
      typeof dataString !== 'string' ||
      typeof signatureHex !== 'string' ||
      typeof publicKeyHex !== 'string' ||
      !signatureHex.trim() ||
      !publicKeyHex.trim()
    ) {
      return false;
    }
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
      stringToBytes(dataString)
    );
  } catch {
    return false;
  }
}
