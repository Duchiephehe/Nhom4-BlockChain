import { useState } from 'react';
import {
  Database,
  Blocks,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Download,
} from 'lucide-react';
import CryptoLabPanel from './CryptoLabPanel';

export default function ExplorerPanel({
  utxoPool,
  blocks,
  wallets,
  chainReport,
  onVerifyChain,
  onTestTamperBlock,
}) {
  const [activeTab, setActiveTab] = useState('pool');
  const [walletFilter, setWalletFilter] = useState('all');

  const getWalletName = (address) => {
    const found = wallets.find((w) => w.address === address);
    return found ? `${found.label} (${address.slice(0, 10)}...)` : address;
  };

  const utxoList = Object.values(utxoPool).filter(
    (u) => walletFilter === 'all' || u.address === walletFilter
  );

  const handleExportChain = () => {
    const json = JSON.stringify({ blocks, utxoPool }, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nhom4_blockchain.json';
    a.click();
    URL.revokeObjectURL(url);
  };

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
            UTXO Pool ({Object.keys(utxoPool).length} UTXO)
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
          <>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
                marginBottom: '12px',
              }}
            >
              <span style={{ fontSize: '0.84rem', color: '#475569' }}>
                Hiển thị <strong>{utxoList.length}</strong> UTXO chưa chi tiêu
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Lọc theo ví:</label>
                <select
                  className="select"
                  style={{ width: 'auto', padding: '6px 10px', fontSize: '0.82rem' }}
                  value={walletFilter}
                  onChange={(e) => setWalletFilter(e.target.value)}
                >
                  <option value="all">Tất cả ví</option>
                  {wallets.map((w) => (
                    <option key={w.id} value={w.address}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mã UTXO</th>
                    <th>Chủ sở hữu</th>
                    <th>Số lượng</th>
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
                        <span className="badge badge-green">Chưa chi tiêu</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '8px',
                marginBottom: '14px',
              }}
            >
              <button type="button" className="btn btn-primary" onClick={onVerifyChain}>
                <ShieldCheck size={15} />
                Kiểm tra toàn vẹn chuỗi
              </button>
              <button
                type="button"
                className="btn btn-warning-outline"
                onClick={onTestTamperBlock}
              >
                <AlertTriangle size={15} />
                Thử sửa Block #0
              </button>
              <button type="button" className="btn btn-outline" onClick={handleExportChain}>
                <Download size={15} />
                Xuất Blockchain JSON
              </button>
            </div>

            {chainReport && (
              <div
                className={`validation-box ${chainReport.valid ? 'valid' : 'invalid'}`}
                style={{ marginTop: 0, marginBottom: '14px' }}
              >
                <div className="validation-header">
                  {chainReport.valid ? (
                    <>
                      <CheckCircle2 size={18} color="#16a34a" />
                      <span style={{ color: '#15803d' }}>
                        Chuỗi Blockchain TOÀN VẸN — Tất cả Block và liên kết Hash đều hợp lệ!
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle size={18} color="#dc2626" />
                      <span style={{ color: '#b91c1c' }}>
                        {chainReport.isTamperTest
                          ? 'Mô phỏng sửa Block #0: Phát hiện chuỗi BỊ PHÁ VỠ tính bất biến!'
                          : 'Chuỗi Blockchain KHÔNG HỢP LỆ!'}
                      </span>
                    </>
                  )}
                </div>

                <div className="validation-steps">
                  {chainReport.results.map((r) => (
                    <div key={r.index} className="val-step">
                      {r.valid ? (
                        <CheckCircle2
                          size={15}
                          color="#16a34a"
                          style={{ flexShrink: 0, marginTop: 2 }}
                        />
                      ) : (
                        <XCircle
                          size={15}
                          color="#dc2626"
                          style={{ flexShrink: 0, marginTop: 2 }}
                        />
                      )}
                      <div>
                        <strong>Block #{r.index}:</strong> {r.detail}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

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
                          <span className="badge badge-amber">Khởi tạo Token</span>
                        ) : (
                          <span className="badge badge-green">Đã xác thực</span>
                        )}
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '12px',
                          alignItems: 'center',
                        }}
                      >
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
                            .map(
                              (out, idx) =>
                                `[#${idx}] ${out.amount} Token → ${getWalletName(out.address)}`
                            )
                            .join(' | ')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
