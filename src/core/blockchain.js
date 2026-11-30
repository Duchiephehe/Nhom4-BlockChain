import { sha256 } from './crypto.js';

/**
 * Module Block & Blockchain (Phần giao diện với Thành viên 1)
 * - Tạo Block liên kết bằng previousHash
 * - Khởi tạo Genesis Block
 */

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
