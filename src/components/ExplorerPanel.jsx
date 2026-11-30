import { useState } from 'react';
import { Database, Blocks, ArrowRight, ShieldCheck } from 'lucide-react';
import CryptoLabPanel from './CryptoLabPanel';

export default function ExplorerPanel({ utxoPool, blocks, wallets }) {
  const [activeTab, setActiveTab] = useState('pool');

  const getWalletName = (address) => {
    const found = wallets.find((w) => w.address === address);
    return found ? `${found.label} (${address.slice(0, 10)}...)` : address;
  };

  const utxoList = Object.values(utxoPool);

  return (
    <section className="card">
      <div className="card-header">
        <div className="tabs">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'pool' ? 'active' : ''}`}
            onClick={() => setActiveTab('pool')}
          >
            <Database size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
            UTXO Pool ({utxoList.length} UTXO)
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'blocks' ? 'active' : ''}`}
            onClick={() => setActiveTab('blocks')}
          >
            <Blocks size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
            Chuỗi Block & Lịch sử Giao dịch ({blocks.length} Block)
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'crypto' ? 'active' : ''}`}
            onClick={() => setActiveTab('crypto')}
          >
            <ShieldCheck size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
            Phòng thí nghiệm Mật mã (Hash & Chữ ký)
          </button>
        </div>
      </div>

      <div className="card-body">
        {activeTab === 'crypto' ? (
          <CryptoLabPanel wallets={wallets} />
        ) : activeTab === 'pool' ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>UTXO Key (TxId : OutputIndex)</th>
                  <th>Chủ sở hữu (Address)</th>
                  <th>Giá trị (Token)</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {utxoList.map((u) => (
                  <tr key={`${u.txId}:${u.outputIndex}`}>
                    <td className="mono">
                      {u.txId.slice(0, 16)}... : <strong>#{u.outputIndex}</strong>
                    </td>
                    <td>{getWalletName(u.address)}</td>
                    <td>
                      <strong>{u.amount} Token</strong>
                    </td>
                    <td>
                      <span className="badge badge-green">Chưa chi tiêu (Unspent)</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="block-list">
            {[...blocks].reverse().map((block) => (
              <div key={block.hash} className="block-card">
                <div className="block-meta">
                  <div>
                    <span className="badge badge-blue" style={{ marginRight: 8 }}>
                      Block #{block.index}
                    </span>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      {new Date(block.timestamp).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <div className="mono" style={{ color: '#475569' }}>
                    Hash: <strong>{block.hash.slice(0, 20)}...</strong> | Prev:{' '}
                    {block.previousHash === '0'.repeat(64)
                      ? 'GENESIS (0000...)'
                      : `${block.previousHash.slice(0, 14)}...`}
                  </div>
                </div>

                {block.transactions.map((tx) => (
                  <div key={tx.txId} className="tx-box">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '6px',
                        marginBottom: '6px',
                      }}
                    >
                      <span className="mono">
                        <strong>TxId:</strong> {tx.txId.slice(0, 28)}...
                      </span>
                      {tx.isCoinbase ? (
                        <span className="badge badge-amber">Coinbase (Khởi tạo Token)</span>
                      ) : (
                        <span className="badge badge-green">Đã xác thực</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                      <div>
                        <strong>Inputs ({tx.inputs.length}):</strong>{' '}
                        {tx.isCoinbase
                          ? 'Hệ thống phát hành'
                          : tx.inputs
                              .map((inp) => `${inp.txId.slice(0, 6)}..:#${inp.outputIndex}`)
                              .join(', ')}
                      </div>
                      <ArrowRight size={14} color="#64748b" />
                      <div>
                        <strong>Outputs ({tx.outputs.length}):</strong>{' '}
                        {tx.outputs
                          .map((out, idx) => `[#${idx}] ${out.amount} Token → ${getWalletName(out.address)}`)
                          .join(' | ')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
