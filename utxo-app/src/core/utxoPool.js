import { getUtxoKey } from './transaction.js';

const MAX_OPTIMAL_SEARCH_UTXOS = 20;
const MAX_OPTIMAL_SEARCH_STEPS = 20000;

/**
 * Chuẩn hóa số lượng token để tránh sai số dấu phẩy động (vd: 0.1 + 0.2).
 */
export function roundTokenAmount(value) {
  if (!Number.isFinite(value)) return 0;
  const rounded = Number(value.toFixed(8));
  return rounded === 0 ? 0 : rounded;
}

/**
 * Lấy danh sách các UTXO chưa chi tiêu thuộc về một địa chỉ ví.
 */
export function getWalletUTXOs(utxoPool, address) {
  if (!utxoPool || !address) return [];
  return Object.entries(utxoPool)
    .filter(([, utxo]) => utxo && utxo.address === address)
    .map(([key, utxo]) => ({
      key,
      ...utxo,
    }));
}

/**
 * Tính tổng số dư của ví từ các UTXO thuộc địa chỉ đó.
 */
export function getWalletBalance(utxoPool, address) {
  return getWalletUTXOs(utxoPool, address).reduce(
    (sum, u) => roundTokenAmount(sum + u.amount),
    0
  );
}

function selectGreedyCoins(utxos, target, descending = false) {
  const sorted = [...utxos].sort((a, b) =>
    descending ? b.amount - a.amount : a.amount - b.amount
  );
  const selected = [];
  let totalSelected = 0;

  for (const utxo of sorted) {
    selected.push(utxo);
    totalSelected = roundTokenAmount(totalSelected + utxo.amount);
    if (totalSelected >= target) {
      return {
        selected,
        totalSelected,
        change: roundTokenAmount(totalSelected - target),
      };
    }
  }

  return null;
}

function isBetterSelection(candidate, currentBest) {
  if (!candidate) return false;
  if (!currentBest) return true;
  if (candidate.change !== currentBest.change) {
    return candidate.change < currentBest.change;
  }
  return candidate.selected.length < currentBest.selected.length;
}

function selectOptimalCoins(utxos, target) {
  const totalAvailable = utxos.reduce((sum, u) => roundTokenAmount(sum + u.amount), 0);
  if (totalAvailable < target) return null;

  const exactSingle = utxos.find((u) => roundTokenAmount(u.amount) === target);
  if (exactSingle) {
    const amount = roundTokenAmount(exactSingle.amount);
    return { selected: [exactSingle], totalSelected: amount, change: 0 };
  }

  const sorted = [...utxos].sort((a, b) => b.amount - a.amount);

  if (sorted.length > MAX_OPTIMAL_SEARCH_UTXOS) {
    const smallestSingleAbove = [...sorted]
      .reverse()
      .find((u) => roundTokenAmount(u.amount) >= target);
    const singleCandidate = smallestSingleAbove
      ? {
          selected: [smallestSingleAbove],
          totalSelected: roundTokenAmount(smallestSingleAbove.amount),
          change: roundTokenAmount(smallestSingleAbove.amount - target),
        }
      : null;

    const candidates = [
      singleCandidate,
      selectGreedyCoins(sorted, target, false),
      selectGreedyCoins(sorted, target, true),
    ];
    return candidates.reduce(
      (best, cur) => (isBetterSelection(cur, best) ? cur : best),
      null
    );
  }

  const suffixSum = new Array(sorted.length + 1).fill(0);
  for (let i = sorted.length - 1; i >= 0; i--) {
    suffixSum[i] = roundTokenAmount(suffixSum[i + 1] + sorted[i].amount);
  }

  let best = null;
  let steps = 0;
  const picked = [];

  const search = (index, currentSum) => {
    if (steps >= MAX_OPTIMAL_SEARCH_STEPS) return;
    steps++;

    if (currentSum >= target) {
      const candidate = {
        selected: [...picked],
        totalSelected: currentSum,
        change: roundTokenAmount(currentSum - target),
      };
      if (isBetterSelection(candidate, best)) {
        best = candidate;
      }
      return;
    }

    if (index >= sorted.length) return;
    if (roundTokenAmount(currentSum + suffixSum[index]) < target) return;
    if (best && best.change === 0 && picked.length + 1 >= best.selected.length) return;
    if (best && currentSum >= best.totalSelected) return;

    picked.push(sorted[index]);
    search(index + 1, roundTokenAmount(currentSum + sorted[index].amount));
    picked.pop();

    search(index + 1, currentSum);
  };

  search(0, 0);
  return best || selectGreedyCoins(sorted, target, false);
}

/**
 * Thuật toán chọn UTXO đầu vào (Coin Selection).
 * Hỗ trợ 3 chiến lược: 'smallest' (mặc định), 'largest', và 'optimal' (ít tiền thối & ít input nhất).
 * Trả về { selected, totalSelected, change } hoặc null nếu đầu vào không hợp lệ / không đủ số dư.
 */
export function selectCoins(walletUtxos, targetAmount, strategy = 'smallest') {
  if (!Array.isArray(walletUtxos) || walletUtxos.length === 0) return null;
  if (!Number.isFinite(targetAmount) || targetAmount <= 0) return null;

  const target = roundTokenAmount(targetAmount);
  if (target <= 0) return null;

  const validUtxos = walletUtxos.filter(
    (u) => u && Number.isFinite(u.amount) && roundTokenAmount(u.amount) > 0
  );
  if (validUtxos.length === 0) return null;

  if (strategy === 'largest') {
    return selectGreedyCoins(validUtxos, target, true);
  }
  if (strategy === 'optimal') {
    return selectOptimalCoins(validUtxos, target);
  }
  return selectGreedyCoins(validUtxos, target, false);
}

/**
 * Cập nhật UTXO Pool sau khi 1 giao dịch hợp lệ được xác nhận.
 * Ném lỗi nếu giao dịch cố chi tiêu UTXO không tồn tại, trùng lặp hoặc đã bị tiêu trước đó.
 */
export function applyTransactionToPool(currentPool, tx) {
  if (!tx || !tx.txId || !Array.isArray(tx.outputs)) {
    throw new Error('Giao dịch không hợp lệ để cập nhật UTXO Pool.');
  }

  const nextPool = { ...(currentPool || {}) };

  if (!tx.isCoinbase) {
    if (!Array.isArray(tx.inputs)) {
      throw new Error('Giao dịch thường phải có danh sách inputs.');
    }
    for (const inp of tx.inputs) {
      const key = getUtxoKey(inp.txId, inp.outputIndex);
      if (!nextPool[key]) {
        throw new Error(
          `Không thể chi tiêu UTXO (${key}): không tồn tại hoặc đã bị chi tiêu trước đó!`
        );
      }
      delete nextPool[key];
    }
  }

  tx.outputs.forEach((out, index) => {
    const key = getUtxoKey(tx.txId, index);
    nextPool[key] = {
      txId: tx.txId,
      outputIndex: index,
      address: out.address,
      amount: roundTokenAmount(out.amount),
    };
  });

  return nextPool;
}

/**
 * Tái dựng toàn bộ UTXO Pool từ lịch sử các Block (từ Genesis đến hiện tại).
 */
export function rebuildUtxoPoolFromBlocks(blocks) {
  if (!Array.isArray(blocks)) return {};
  let pool = {};
  for (const block of blocks) {
    for (const tx of block?.transactions || []) {
      pool = applyTransactionToPool(pool, tx);
    }
  }
  return pool;
}

/**
 * Trích xuất danh sách các UTXO đã chi tiêu (Spent UTXOs) từ lịch sử chuỗi Block.
 */
export function getSpentUTXOs(blocks) {
  if (!Array.isArray(blocks)) return [];

  const createdOutputs = new Map();
  const spentList = [];

  for (const block of blocks) {
    for (const tx of block?.transactions || []) {
      if (!tx) continue;

      if (!tx.isCoinbase && Array.isArray(tx.inputs)) {
        for (const inp of tx.inputs) {
          const key = getUtxoKey(inp.txId, inp.outputIndex);
          const origin = createdOutputs.get(key);
          spentList.push({
            key,
            txId: inp.txId,
            outputIndex: inp.outputIndex,
            address: origin?.address || '',
            amount: origin?.amount ?? 0,
            spentByTxId: tx.txId,
            spentInBlockIndex: block.index,
            spentAt: tx.timestamp,
          });
        }
      }

      if (Array.isArray(tx.outputs)) {
        tx.outputs.forEach((out, index) => {
          const key = getUtxoKey(tx.txId, index);
          createdOutputs.set(key, {
            txId: tx.txId,
            outputIndex: index,
            address: out.address,
            amount: roundTokenAmount(out.amount),
          });
        });
      }
    }
  }

  return spentList;
}

/**
 * Đối soát tính nhất quán giữa UTXO Pool hiện tại và lịch sử chuỗi Block.
 */
export function verifyUtxoPoolConsistency(currentPool, blocks) {
  const actualPool = currentPool || {};
  const actualKeys = Object.keys(actualPool);

  let expectedPool;
  try {
    expectedPool = rebuildUtxoPoolFromBlocks(blocks);
  } catch (err) {
    return {
      consistent: false,
      expectedCount: 0,
      actualCount: actualKeys.length,
      missingKeys: [],
      extraKeys: [],
      mismatchedKeys: [],
      error: err.message || 'Lỗi khi tái dựng UTXO Pool từ lịch sử Block.',
    };
  }

  const expectedKeys = Object.keys(expectedPool);
  const missingKeys = expectedKeys.filter((k) => !actualPool[k]);
  const extraKeys = actualKeys.filter((k) => !expectedPool[k]);
  const mismatchedKeys = expectedKeys.filter((k) => {
    const act = actualPool[k];
    const exp = expectedPool[k];
    if (!act) return false;
    return (
      act.address !== exp.address ||
      roundTokenAmount(act.amount) !== roundTokenAmount(exp.amount)
    );
  });

  return {
    consistent:
      missingKeys.length === 0 &&
      extraKeys.length === 0 &&
      mismatchedKeys.length === 0,
    expectedCount: expectedKeys.length,
    actualCount: actualKeys.length,
    missingKeys,
    extraKeys,
    mismatchedKeys,
    error: null,
  };
}
