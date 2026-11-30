import { useEffect, useState, useCallback } from 'react';
import { Layers, RotateCcw } from 'lucide-react';
import { createWallet } from './core/crypto';
import {
  buildTransaction,
  calculateTxId,
  createTxIn,
  createTxOut,
  signTransaction,
  validateTransaction,
} from './core/transaction';
import { applyTransactionToPool } from './core/utxoPool';
import { createBlock } from './core/blockchain';
import WalletPanel from './components/WalletPanel';
import TransferPanel from './components/TransferPanel';
import ExplorerPanel from './components/ExplorerPanel';

export default function App() {
  const [wallets, setWallets] = useState([]);
  const [utxoPool, setUtxoPool] = useState({});
  const [blocks, setBlocks] = useState([]);
  const [lastTx, setLastTx] = useState(null);
  const [validationReport, setValidationReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const createInitialState = useCallback(async () => {
    const alice = await createWallet('Ví A (Alice)');
    const bob = await createWallet('Ví B (Bob)');

    // Khởi tạo giao dịch Genesis giống ví dụ trong báo cáo:
    // Alice có 2 UTXO (50 và 40 Token = 90 Token), Bob có 1 UTXO (30 Token)
    const genesisTx = buildTransaction({
      inputs: [],
      outputs: [
        createTxOut({ address: alice.address, amount: 50 }),
        createTxOut({ address: alice.address, amount: 40 }),
        createTxOut({ address: bob.address, amount: 30 }),
      ],
      isCoinbase: true,
    });
    genesisTx.txId = await calculateTxId(genesisTx);

    const initialPool = applyTransactionToPool({}, genesisTx);
    const genesisBlock = await createBlock({
      index: 0,
      previousHash: '0'.repeat(64),
      transactions: [genesisTx],
    });

    return {
      wallets: [alice, bob],
      utxoPool: initialPool,
      blocks: [genesisBlock],
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    createInitialState().then((data) => {
      if (cancelled) return;
      setWallets(data.wallets);
      setUtxoPool(data.utxoPool);
      setBlocks(data.blocks);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [createInitialState]);

  const handleResetDemo = async () => {
    setLoading(true);
    setValidationReport(null);
    setLastTx(null);
    const data = await createInitialState();
    setWallets(data.wallets);
    setUtxoPool(data.utxoPool);
    setBlocks(data.blocks);
    setLoading(false);
  };

  const handleCreateWallet = async (label) => {
    const newWallet = await createWallet(label);
    setWallets((prev) => [...prev, newWallet]);
  };

  const handleSendTransaction = async ({ sender, receiver, amount, selection }) => {
    const inputs = selection.selected.map((utxo) =>
      createTxIn({
        txId: utxo.txId,
        outputIndex: utxo.outputIndex,
        publicKey: sender.publicKeyHex,
      })
    );

    const outputs = [createTxOut({ address: receiver.address, amount })];
    if (selection.change > 0) {
      outputs.push(createTxOut({ address: sender.address, amount: selection.change }));
    }

    const rawTx = buildTransaction({ inputs, outputs });
    const signedTx = await signTransaction(rawTx, sender.privateKeyJwk);

    const result = await validateTransaction(signedTx, utxoPool);
    setValidationReport(result);

    if (result.valid) {
      const nextPool = applyTransactionToPool(utxoPool, signedTx);
      const lastBlock = blocks[blocks.length - 1];
      const newBlock = await createBlock({
        index: blocks.length,
        previousHash: lastBlock.hash,
        transactions: [signedTx],
      });

      setUtxoPool(nextPool);
      setBlocks((prev) => [...prev, newBlock]);
      setLastTx(signedTx);
    }
  };

  const handleTestDoubleSpend = async () => {
    if (!lastTx) return;
    const result = await validateTransaction(lastTx, utxoPool);
    setValidationReport({
      ...result,
      title: 'Phát hiện tấn công Double-Spending (Chi tiêu hai lần)!',
    });
  };

  const handleTestTamperSignature = async ({ sender, receiver, amount, selection }) => {
    const inputs = selection.selected.map((utxo) =>
      createTxIn({
        txId: utxo.txId,
        outputIndex: utxo.outputIndex,
        publicKey: sender.publicKeyHex,
      })
    );

    const outputs = [createTxOut({ address: receiver.address, amount })];
    if (selection.change > 0) {
      outputs.push(createTxOut({ address: sender.address, amount: selection.change }));
    }

    const rawTx = buildTransaction({ inputs, outputs });
    const signedTx = await signTransaction(rawTx, sender.privateKeyJwk);

    // Giả lập kẻ gian sửa số tiền nhận sau khi đã ký
    const tamperedTx = {
      ...signedTx,
      outputs: signedTx.outputs.map((out, idx) =>
        idx === 0 ? { ...out, amount: out.amount + 1000 } : out
      ),
    };

    const result = await validateTransaction(tamperedTx, utxoPool);
    setValidationReport({
      ...result,
      title: 'Phát hiện giả mạo / sửa đổi dữ liệu sau khi ký!',
    });
  };

  const totalTokens = Object.values(utxoPool).reduce((sum, u) => sum + u.amount, 0);

  if (loading) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', fontWeight: 600 }}>
        Đang khởi tạo mạng lưới Blockchain UTXO...
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-icon">
              <Layers size={22} />
            </div>
            <div>
              <h1>Nhom4-BlockChain • Ứng dụng Chuyển Token Mô hình UTXO</h1>
              <p>Mô phỏng Tạo ví (ECDSA) • Giao dịch TxIn/TxOut • Validate 6 bước • UTXO Pool</p>
            </div>
          </div>

          <div className="header-stats">
            <div className="stat-pill">
              Số Block: <strong>{blocks.length}</strong>
            </div>
            <div className="stat-pill">
              UTXO Pool: <strong>{Object.keys(utxoPool).length}</strong>
            </div>
            <div className="stat-pill">
              Tổng cung lưu hành: <strong>{totalTokens} Token</strong>
            </div>
            <button type="button" className="btn btn-dark" onClick={handleResetDemo}>
              <RotateCcw size={15} />
              Reset Demo
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        <div className="top-grid">
          <WalletPanel
            wallets={wallets}
            utxoPool={utxoPool}
            onCreateWallet={handleCreateWallet}
          />
          <TransferPanel
            wallets={wallets}
            utxoPool={utxoPool}
            lastTx={lastTx}
            validationReport={validationReport}
            onSendTransaction={handleSendTransaction}
            onTestDoubleSpend={handleTestDoubleSpend}
            onTestTamperSignature={handleTestTamperSignature}
          />
        </div>

        <ExplorerPanel utxoPool={utxoPool} blocks={blocks} wallets={wallets} />
      </main>
    </div>
  );
}
