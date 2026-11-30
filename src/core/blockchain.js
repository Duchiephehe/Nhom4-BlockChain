import { sha256 } from './crypto.js';

export async function createBlock({ index, previousHash, transactions }) {
  const timestamp = Date.now();
  const payload = JSON.stringify({
    index,
    previousHash,
    timestamp,
    transactions,
  });
  const hash = await sha256(payload);

  return {
    index,
    timestamp,
    previousHash,
    hash,
    transactions,
  };
}
