import { getUtxoKey } from './transaction.js';

/**
 * Module UTXO Pool & Coin Selection (Phần giao diện với Thành viên 4)
 * - Lưu trữ tập hợp tất cả các UTXO chưa chi tiêu
 * - Chọn UTXO đầu vào (Coin Selection)
 * - Cập nhật UTXO Pool khi giao dịch được xác nhận
 */

/**
 * Lấy danh sách các UTXO thuộc về một địa chỉ ví
 */
export function getWalletUTXOs(utxoPool, address) {
  return Object.entries(utxoPool)
    .filter(([, utxo]) => utxo.address === address)
    .map(([key, utxo]) => ({
      key,
      ...utxo,
    }));
}

/**
 * Tính số dư của ví = Tổng giá trị các UTXO thuộc ví đó
 */
export function getWalletBalance(utxoPool, address) {
  return getWalletUTXOs(utxoPool, address).reduce((sum, u) => sum + u.amount, 0);
}

/**
 * Thuật toán chọn UTXO (Coin Selection - Greedy: ưu tiên UTXO nhỏ trước hoặc lớn trước)
 * Trả về { selected, totalSelected, change } hoặc null nếu không đủ số dư
 */
export function selectCoins(walletUtxos, targetAmount) {
  const sorted = [...walletUtxos].sort((a, b) => a.amount - b.amount);
  const selected = [];
  let totalSelected = 0;

  for (const utxo of sorted) {
    selected.push(utxo);
    totalSelected += utxo.amount;
    if (totalSelected >= targetAmount) {
      return {
        selected,
        totalSelected,
        change: totalSelected - targetAmount,
      };
    }
  }

  return null;
}

/**
 * Cập nhật UTXO Pool sau khi 1 giao dịch hợp lệ:
 * - Xóa các UTXO đã dùng làm TxIn
 * - Thêm các TxOut mới vào Pool
 */
export function applyTransactionToPool(currentPool, tx) {
  const nextPool = { ...currentPool };

  if (!tx.isCoinbase) {
    for (const inp of tx.inputs) {
      const key = getUtxoKey(inp.txId, inp.outputIndex);
      delete nextPool[key];
    }
  }

  tx.outputs.forEach((out, index) => {
    const key = getUtxoKey(tx.txId, index);
    nextPool[key] = {
      txId: tx.txId,
      outputIndex: index,
      address: out.address,
      amount: out.amount,
    };
  });

  return nextPool;
}
