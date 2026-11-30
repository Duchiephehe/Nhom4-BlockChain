import { getUtxoKey } from './transaction.js';

export function getWalletUTXOs(utxoPool, address) {
  return Object.entries(utxoPool)
    .filter(([, utxo]) => utxo.address === address)
    .map(([key, utxo]) => ({
      key,
      ...utxo,
    }));
}

export function getWalletBalance(utxoPool, address) {
  return getWalletUTXOs(utxoPool, address).reduce((sum, u) => sum + u.amount, 0);
}

export function selectCoins(walletUtxos, targetAmount, strategy = 'smallest') {
  const sorted = [...walletUtxos].sort((a, b) =>
    strategy === 'largest' ? b.amount - a.amount : a.amount - b.amount
  );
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
