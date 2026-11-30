import { useState } from 'react';
import { Wallet, Key, Plus, Coins } from 'lucide-react';
import { getWalletUTXOs, getWalletBalance } from '../core/utxoPool';

export default function WalletPanel({ wallets, utxoPool, onCreateWallet }) {
  const [newLabel, setNewLabel] = useState('');
  const [expandedKeys, setExpandedKeys] = useState({});

  const toggleKeys = (id) => {
    setExpandedKeys((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCreate = (e) => {
    e.preventDefault();
    const label = newLabel.trim() || `Ví ${wallets.length + 1}`;
    onCreateWallet(label);
    setNewLabel('');
  };

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <Wallet size={18} color="#2563eb" />
          Danh sách Ví & UTXO đang sở hữu
        </h2>
        <span className="badge badge-blue">{wallets.length} Ví</span>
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
                      <span key={u.key} className="utxo-chip" title={`TxId: ${u.txId} | Output #${u.outputIndex}`}>
                        <Coins size={13} />
                        {u.amount} Token
                        <span className="utxo-chip-id">
                          ({u.txId.slice(0, 6)}..:{u.outputIndex})
                        </span>
                      </span>
                    ))
                  )}
                </div>

                <div style={{ marginTop: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                    onClick={() => toggleKeys(w.id)}
                  >
                    <Key size={13} />
                    {showKeys ? 'Ẩn khóa mật mã' : 'Xem Public / Private Key'}
                  </button>
                </div>

                {showKeys && (
                  <div className="key-box">
                    <div>
                      <strong style={{ color: '#38bdf8' }}>Public Key (Hex):</strong> {w.publicKeyHex}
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
