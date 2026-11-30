import { sha256 } from './crypto.js';

export async function calculateBlockHash({ index, previousHash, timestamp, transactions }) {
  const payload = JSON.stringify({
    index,
    previousHash,
    timestamp,
    transactions,
  });
  return sha256(payload);
}

export async function createBlock({ index, previousHash, transactions }) {
  const timestamp = Date.now();
  const hash = await calculateBlockHash({
    index,
    previousHash,
    timestamp,
    transactions,
  });

  return {
    index,
    timestamp,
    previousHash,
    hash,
    transactions,
  };
}

export async function validateChain(blocks) {
  const results = [];
  let isChainValid = true;

  for (let i = 0; i < blocks.length; i++) {
    const current = blocks[i];
    const expectedHash = await calculateBlockHash({
      index: current.index,
      previousHash: current.previousHash,
      timestamp: current.timestamp,
      transactions: current.transactions,
    });

    const hashMatches = current.hash === expectedHash;
    const linkMatches =
      i === 0
        ? current.previousHash === '0'.repeat(64)
        : current.previousHash === blocks[i - 1].hash;

    const valid = hashMatches && linkMatches;
    if (!valid) isChainValid = false;

    let detail = 'Hash và liên kết previousHash hợp lệ.';
    if (!hashMatches) {
      detail = 'Hash của Block không khớp với dữ liệu bên trong (đã bị sửa đổi)!';
    } else if (!linkMatches) {
      detail = 'previousHash không khớp với Hash của Block đứng trước!';
    }

    results.push({
      index: current.index,
      valid,
      detail,
    });
  }

  return {
    valid: isChainValid,
    results,
  };
}
