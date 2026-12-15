export const STORAGE_KEY = 'nhom4_utxo_state_v1';

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function deserializeAppState(value) {
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;

  if (
    !isRecord(parsed) ||
    !Array.isArray(parsed.wallets) ||
    parsed.wallets.length === 0 ||
    !isRecord(parsed.utxoPool) ||
    !Array.isArray(parsed.blocks) ||
    parsed.blocks.length === 0
  ) {
    throw new Error('Dữ liệu Blockchain JSON không đúng cấu trúc ứng dụng.');
  }

  const walletsValid = parsed.wallets.every(
    (wallet) =>
      isRecord(wallet) &&
      typeof wallet.id === 'string' &&
      typeof wallet.label === 'string' &&
      typeof wallet.address === 'string' &&
      typeof wallet.publicKeyHex === 'string' &&
      isRecord(wallet.privateKeyJwk)
  );
  const blocksValid = parsed.blocks.every(
    (block) =>
      isRecord(block) &&
      Number.isInteger(block.index) &&
      Number.isFinite(block.timestamp) &&
      typeof block.previousHash === 'string' &&
      typeof block.hash === 'string' &&
      Array.isArray(block.transactions) &&
      block.transactions.every(
        (transaction) =>
          isRecord(transaction) &&
          typeof transaction.txId === 'string' &&
          Array.isArray(transaction.inputs) &&
          Array.isArray(transaction.outputs)
      )
  );
  const poolValid = Object.values(parsed.utxoPool).every(
    (utxo) =>
      isRecord(utxo) &&
      typeof utxo.txId === 'string' &&
      Number.isInteger(utxo.outputIndex) &&
      typeof utxo.address === 'string' &&
      Number.isFinite(utxo.amount)
  );

  if (!walletsValid || !blocksValid || !poolValid) {
    throw new Error('Dữ liệu Blockchain JSON chứa Block, Wallet hoặc UTXO không hợp lệ.');
  }

  return {
    wallets: parsed.wallets,
    utxoPool: parsed.utxoPool,
    blocks: parsed.blocks,
    lastTx: parsed.lastTx || null,
  };
}

export function serializeAppState(state) {
  return JSON.stringify(deserializeAppState(state), null, 2);
}

export function loadStoredState() {
  const serialized = localStorage.getItem(STORAGE_KEY);
  return serialized ? deserializeAppState(serialized) : null;
}

export function saveStoredState(state) {
  localStorage.setItem(STORAGE_KEY, serializeAppState(state));
}

export function resetStorage() {
  localStorage.removeItem(STORAGE_KEY);
}
