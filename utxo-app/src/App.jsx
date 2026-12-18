import { useEffect, useState, useCallback } from 'react';
import { Layers, RotateCcw, ArrowLeftRight, Database, Blocks, ShieldCheck } from 'lucide-react';
import { createWallet } from './core/crypto';
import {
  buildTransaction,
  calculateTxId,
  createTxIn,
  createTxOut,
  signTransaction,
  validateTransaction,
} from './core/transaction';
import { applyTransactionToPool, verifyUtxoPoolConsistency } from './core/utxoPool';
import { createBlock, validateChain } from './core/blockchain';
import WalletPanel from './components/WalletPanel';
import TransferPanel from './components/TransferPanel';
import UtxoPoolPanel from './components/UtxoPoolPanel';
import BlockchainPanel from './components/BlockchainPanel';
import CryptoLabPanel from './components/CryptoLabPanel';
import {
  deserializeAppState,
  loadStoredState,
  resetStorage,
  saveStoredState,
} from './utils/storage';

export default function App() {
  const [activePage, setActivePage] = useState('transfer');
  const [wallets, setWallets] = useState([]);
  const [utxoPool, setUtxoPool] = useState({});
  const [blocks, setBlocks] = useState([]);
  const [lastTx, setLastTx] = useState(null);
  const [validationReport, setValidationReport] = useState(null);
  const [chainReport, setChainReport] = useState(null);
  const [storageError, setStorageError] = useState('');
  const [loading, setLoading] = useState(true);

  const createInitialState = useCallback(async () => {
    const alice = await createWallet('Ví A (Alice)');
    const bob = await createWallet('Ví B (Bob)');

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

    const loadState = async () => {
      try {
        const saved = loadStoredState();
        if (saved) {
          if (!cancelled) {
            setWallets(saved.wallets);
            setUtxoPool(saved.utxoPool);
            setBlocks(saved.blocks);
            setLastTx(saved.lastTx);
            setLoading(false);
          }
          return;
        }
      } catch (error) {
        resetStorage();
        if (!cancelled) {
          setStorageError(`Không thể khôi phục dữ liệu đã lưu: ${error.message}`);
        }
      }

      const data = await createInitialState();
      if (cancelled) return;
      setWallets(data.wallets);
      setUtxoPool(data.utxoPool);
      setBlocks(data.blocks);
      setLoading(false);
    };

    loadState();
    return () => {
      cancelled = true;
    };
  }, [createInitialState]);

  useEffect(() => {
    if (loading || wallets.length === 0 || blocks.length === 0) return;
    let errorTimer;
    try {
      saveStoredState({ wallets, utxoPool, blocks, lastTx });
    } catch (error) {
      const message = `Không thể lưu dữ liệu Blockchain: ${error.message}`;
      errorTimer = window.setTimeout(() => setStorageError(message), 0);
    }

    return () => window.clearTimeout(errorTimer);
  }, [loading, wallets, utxoPool, blocks, lastTx]);

  const handleResetDemo = async () => {
    setLoading(true);
    resetStorage();
    setValidationReport(null);
    setChainReport(null);
    setStorageError('');
    setLastTx(null);
    const data = await createInitialState();
    setWallets(data.wallets);
    setUtxoPool(data.utxoPool);
    setBlocks(data.blocks);
    setLoading(false);
  };

  const handleImportState = async (importedState) => {
    const importedData = deserializeAppState(importedState);
    const chainReport = await validateChain(importedData.blocks);
    if (!chainReport.valid) {
      throw new Error(
        'File JSON không hợp lệ: Dữ liệu Block hoặc Hash đã bị chỉnh sửa!'
      );
    }
    const poolCheck = verifyUtxoPoolConsistency(importedData.utxoPool, importedData.blocks);
    if (!poolCheck.consistent) {
      throw new Error(
        'File JSON không hợp lệ: Dữ liệu UTXO Pool không khớp với lịch sử các Block!'
      );
    }

    setWallets(importedData.wallets);
    setUtxoPool(importedData.utxoPool);
    setBlocks(importedData.blocks);
    setLastTx(importedData.lastTx);
    setValidationReport(null);
    setChainReport(null);
    setStorageError('');
  };

  const handleCreateWallet = async (label) => {
    const newWallet = await createWallet(label);
    setWallets((prev) => [...prev, newWallet]);
  };

  const handleImportWallet = (importedWallet) => {
    setWallets((prev) => [...prev, importedWallet]);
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
      setChainReport(null);
    }
  };

  const handleTestDoubleSpend = async () => {
    if (!lastTx) return;
    const result = await validateTransaction(lastTx, utxoPool);
    setValidationReport({
      ...result,
      title: 'Phát hiện tấn công Double-spending!',
    });
  };

  const handleTestDuplicateInput = async ({ sender, receiver, amount, selection }) => {
    if (!selection?.selected?.length) return;
    const targetUtxo = selection.selected[0];
    const dupInput = createTxIn({
      txId: targetUtxo.txId,
      outputIndex: targetUtxo.outputIndex,
      publicKey: sender.publicKeyHex,
    });

    const rawTx = buildTransaction({
      inputs: [dupInput, { ...dupInput }],
      outputs: [createTxOut({ address: receiver.address, amount })],
    });
    const signedTx = await signTransaction(rawTx, sender.privateKeyJwk);
    const result = await validateTransaction(signedTx, utxoPool);

    setValidationReport({
      ...result,
      title: 'Phát hiện Double-spending (Trùng lặp TxIn trong 1 giao dịch)!',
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

  const handleVerifyChain = async () => {
    const report = await validateChain(blocks);
    setChainReport({
      ...report,
      isTamperTest: false,
    });
  };

  const handleTestTamperBlock = async () => {
    const tamperedBlocks = blocks.map((block, idx) => {
      if (idx !== 0) return block;
      return {
        ...block,
        transactions: block.transactions.map((tx, txIdx) =>
          txIdx === 0
            ? {
                ...tx,
                outputs: tx.outputs.map((out, outIdx) =>
                  outIdx === 0 ? { ...out, amount: out.amount + 9999 } : out
                ),
              }
            : tx
        ),
      };
    });

    const report = await validateChain(tamperedBlocks);
    setBlocks(tamperedBlocks);
    setChainReport({
      ...report,
      isTamperTest: true,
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
              <p>Mô phỏng Tạo ví (ECDSA) • Giao dịch TxIn/TxOut • Validate 7 bước • UTXO Pool</p>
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

      <nav className="top-nav">
        <div className="top-nav-inner">
          <button
            type="button"
            className={`nav-btn ${activePage === 'transfer' ? 'active' : ''}`}
            onClick={() => setActivePage('transfer')}
          >
            <ArrowLeftRight size={16} />
            Ví & Chuyển Token
          </button>

          <button
            type="button"
            className={`nav-btn ${activePage === 'pool' ? 'active' : ''}`}
            onClick={() => setActivePage('pool')}
          >
            <Database size={16} />
            UTXO Pool
            <span className="nav-count">{Object.keys(utxoPool).length}</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activePage === 'blocks' ? 'active' : ''}`}
            onClick={() => setActivePage('blocks')}
          >
            <Blocks size={16} />
            Chuỗi Block
            <span className="nav-count">{blocks.length}</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activePage === 'crypto' ? 'active' : ''}`}
            onClick={() => setActivePage('crypto')}
          >
            <ShieldCheck size={16} />
            Mật mã & Hash
          </button>
        </div>
      </nav>

      <main className="main-container">
        {storageError && (
          <div className="validation-box invalid" role="alert">
            {storageError}
          </div>
        )}
        {activePage === 'transfer' && (
          <div className="top-grid">
            <WalletPanel
              wallets={wallets}
              utxoPool={utxoPool}
              onCreateWallet={handleCreateWallet}
              onImportWallet={handleImportWallet}
            />
            <TransferPanel
              wallets={wallets}
              utxoPool={utxoPool}
              lastTx={lastTx}
              validationReport={validationReport}
              onSendTransaction={handleSendTransaction}
              onTestDoubleSpend={handleTestDoubleSpend}
              onTestDuplicateInput={handleTestDuplicateInput}
              onTestTamperSignature={handleTestTamperSignature}
            />
          </div>
        )}

        {activePage === 'pool' && (
          <UtxoPoolPanel utxoPool={utxoPool} blocks={blocks} wallets={wallets} />
        )}

        {activePage === 'blocks' && (
          <BlockchainPanel
            blocks={blocks}
            utxoPool={utxoPool}
            wallets={wallets}
            chainReport={chainReport}
            onVerifyChain={handleVerifyChain}
            onTestTamperBlock={handleTestTamperBlock}
            onImportState={handleImportState}
            onResetBlockchain={handleResetDemo}
            appState={{ wallets, utxoPool, blocks, lastTx }}
          />
        )}

        {activePage === 'crypto' && <CryptoLabPanel wallets={wallets} />}
      </main>
    </div>
  );
}
