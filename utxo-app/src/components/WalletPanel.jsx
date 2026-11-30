import { useState, useRef } from 'react';
import { Wallet, Key, Plus, Coins, Copy, Check, Download, Upload } from 'lucide-react';
import { getWalletUTXOs, getWalletBalance } from '../core/utxoPool';
import { exportWalletJson, hexToBase64, importWalletJson } from '../core/crypto';

export default function WalletPanel({ wallets, utxoPool, onCreateWallet, onImportWallet }) {
  const [newLabel, setNewLabel] = useState('');
  const [expandedKeys, setExpandedKeys] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef(null);

  const toggleKeys = (id) => {
    setExpandedKeys((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCreate = (e) => {
    e.preventDefault();
    const label = newLabel.trim() || `Ví ${wallets.length + 1}`;
    onCreateWallet(label);
    setNewLabel('');
  };

  const handleCopyAddress = (wallet) => {
    navigator.clipboard.writeText(wallet.address);
    setCopiedId(wallet.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleExport = (wallet) => {
    const json = exportWalletJson(wallet);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${wallet.address.slice(0, 12)}_wallet.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    try {
      const text = await file.text();
      const imported = await importWalletJson(text);
      const exists = wallets.some((w) => w.address === imported.address);
      if (exists) {
        setImportError(`Ví (${imported.address.slice(0, 12)}...) đã tồn tại trong danh sách.`);
      } else {
        onImportWallet(imported);
      }
    } catch (err) {
      setImportError(err.message || 'Không thể đọc file ví JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <Wallet size={18} color="#2563eb" />
          Danh sách Ví & UTXO đang sở hữu
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
          <button
            type="button"
            className="btn btn-outline"
            style={{ padding: '5px 10px', fontSize: '0.78rem' }}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} />
            Import Ví
          </button>
          <span className="badge badge-blue">{wallets.length} Ví</span>
        </div>
      </div>

      <div className="card-body">
        <form onSubmit={handleCreate} style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
          <input
            className="input"
            type="text"
            placeholder="Tên ví mới (vd: Ví C - Charlie)..."
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }}>
            <Plus size={16} />
            Tạo Ví
          </button>
        </form>

        {importError && (
          <div style={{ color: '#dc2626', fontSize: '0.8rem', marginBottom: '10px' }}>
            {importError}
          </div>
        )}

        <div className="wallet-list">
          {wallets.map((w) => {
            const utxos = getWalletUTXOs(utxoPool, w.address);
            const balance = getWalletBalance(utxoPool, w.address);
            const showKeys = Boolean(expandedKeys[w.id]);

            return (
              <div key={w.id} className="wallet-item">
                <div className="wallet-top">
                  <div>
                    <div className="wallet-name">{w.label}</div>
                    <div className="wallet-addr mono">{w.address}</div>
                  </div>
                  <div className="wallet-balance">
                    <div className="balance-value">{balance} Token</div>
                    <div className="balance-label">{utxos.length} UTXO chưa tiêu</div>
                  </div>
                </div>

                <div className="utxo-chips">
                  {utxos.length === 0 ? (
                    <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                      Chưa có UTXO nào (Số dư = 0)
                    </span>
                  ) : (
                    utxos.map((u) => (
                      <span
                        key={u.key}
                        className="utxo-chip"
                        title={`TxId: ${u.txId} | Output #${u.outputIndex}`}
                      >
                        <Coins size={13} />
                        {u.amount} Token
                        <span className="utxo-chip-id">
                          ({u.txId.slice(0, 6)}..:{u.outputIndex})
                        </span>
                      </span>
                    ))
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                    onClick={() => toggleKeys(w.id)}
                  >
                    <Key size={13} />
                    {showKeys ? 'Ẩn khóa mật mã' : 'Xem Khóa & Định dạng'}
                  </button>

                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                    onClick={() => handleCopyAddress(w)}
                  >
                    {copiedId === w.id ? <Check size={13} color="#16a34a" /> : <Copy size={13} />}
                    {copiedId === w.id ? 'Đã copy' : 'Copy Địa chỉ'}
                  </button>

                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                    onClick={() => handleExport(w)}
                  >
                    <Download size={13} />
                    Export JSON
                  </button>
                </div>

                {showKeys && (
                  <div className="key-box">
                    <div>
                      <strong style={{ color: '#38bdf8' }}>Public Key (Hex):</strong>{' '}
                      {w.publicKeyHex}
                    </div>
                    <div style={{ marginTop: '6px' }}>
                      <strong style={{ color: '#34d399' }}>Public Key (Base64):</strong>{' '}
                      {hexToBase64(w.publicKeyHex)}
                    </div>
                    <div style={{ marginTop: '6px' }}>
                      <strong style={{ color: '#fbbf24' }}>Private Key (JWK - d):</strong>{' '}
                      {w.privateKeyJwk?.d}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
