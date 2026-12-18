import { useState, useMemo } from 'react';
import { Database, ShieldCheck, CheckCircle2, XCircle } from 'lucide-react';
import {
  getSpentUTXOs,
  roundTokenAmount,
  verifyUtxoPoolConsistency,
} from '../core/utxoPool';

export default function UtxoPoolPanel({ utxoPool, blocks = [], wallets }) {
  const [walletFilter, setWalletFilter] = useState('all');
  const [viewMode, setViewMode] = useState('unspent');
  const [auditSnapshot, setAuditSnapshot] = useState(null);

  const getWalletName = (address) => {
    const found = wallets.find((w) => w.address === address);
    return found ? `${found.label} (${address.slice(0, 10)}...)` : address;
  };

  const activeWalletFilter =
    walletFilter === 'all' || wallets.some((w) => w.address === walletFilter)
      ? walletFilter
      : 'all';

  const allUtxos = Object.values(utxoPool);
  const allSpent = useMemo(() => [...getSpentUTXOs(blocks)].reverse(), [blocks]);

  const utxoList = allUtxos.filter(
    (u) => activeWalletFilter === 'all' || u.address === activeWalletFilter
  );
  const spentList = allSpent.filter(
    (u) => activeWalletFilter === 'all' || u.address === activeWalletFilter
  );

  const activeItems = viewMode === 'unspent' ? utxoList : spentList;
  const filteredTotal = activeItems.reduce(
    (sum, u) => roundTokenAmount(sum + u.amount),
    0
  );

  const activeAudit =
    auditSnapshot &&
    auditSnapshot.pool === utxoPool &&
    auditSnapshot.blocks === blocks
      ? auditSnapshot.report
      : null;

  const handleAuditPool = () => {
    const report = verifyUtxoPoolConsistency(utxoPool, blocks);
    setAuditSnapshot({ pool: utxoPool, blocks, report });
  };

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <Database size={18} color="#2563eb" />
          UTXO Pool — Quản lý đầu ra chưa tiêu &amp; đã tiêu
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span className="badge badge-green">{allUtxos.length} UTXO đang hoạt động</span>
          <span className="badge badge-amber">{allSpent.length} Đã chi tiêu</span>
        </div>
      </div>

      <div className="card-body">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            marginBottom: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div className="mode-switch">
              <button
                type="button"
                className={`mode-btn ${viewMode === 'unspent' ? 'active' : ''}`}
                onClick={() => setViewMode('unspent')}
              >
                Chưa chi tiêu ({utxoList.length})
              </button>
              <button
                type="button"
                className={`mode-btn ${viewMode === 'spent' ? 'active' : ''}`}
                onClick={() => setViewMode('spent')}
              >
                Đã chi tiêu ({spentList.length})
              </button>
            </div>

            <span style={{ fontSize: '0.84rem', color: '#475569' }}>
              Tổng giá trị: <strong>{filteredTotal} Token</strong>
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Lọc theo ví:</label>
            <select
              className="select"
              style={{ width: 'auto', padding: '6px 12px', fontSize: '0.84rem' }}
              value={activeWalletFilter}
              onChange={(e) => setWalletFilter(e.target.value)}
            >
              <option value="all">Tất cả ví</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.address}>
                  {w.label}
                </option>
              ))}
            </select>

            <button type="button" className="btn btn-outline" onClick={handleAuditPool}>
              <ShieldCheck size={15} color="#2563eb" />
              Đối soát Pool từ Chuỗi Block
            </button>
          </div>
        </div>

        {activeAudit && (
          <div
            className={`validation-box ${activeAudit.consistent ? 'valid' : 'invalid'}`}
            style={{ marginTop: 0, marginBottom: '14px' }}
          >
            <div className="validation-header" style={{ marginBottom: activeAudit.consistent ? 0 : '8px' }}>
              {activeAudit.consistent ? (
                <>
                  <CheckCircle2 size={18} color="#16a34a" />
                  <span style={{ color: '#15803d' }}>
                    UTXO Pool NHẤT QUÁN — Khớp hoàn toàn {activeAudit.actualCount}/{activeAudit.expectedCount} UTXO từ {blocks.length} Block!
                  </span>
                </>
              ) : (
                <>
                  <XCircle size={18} color="#dc2626" />
                  <span style={{ color: '#b91c1c' }}>
                    Phát hiện sai lệch UTXO Pool so với lịch sử Chuỗi Block!
                  </span>
                </>
              )}
            </div>

            {!activeAudit.consistent && (
              <div className="validation-steps">
                {activeAudit.error && (
                  <div className="val-step">
                    <strong>Lỗi tái dựng:</strong> {activeAudit.error}
                  </div>
                )}
                {activeAudit.missingKeys.length > 0 && (
                  <div className="val-step">
                    <strong>Thiếu UTXO:</strong> {activeAudit.missingKeys.join(', ')}
                  </div>
                )}
                {activeAudit.extraKeys.length > 0 && (
                  <div className="val-step">
                    <strong>Dư UTXO:</strong> {activeAudit.extraKeys.join(', ')}
                  </div>
                )}
                {activeAudit.mismatchedKeys.length > 0 && (
                  <div className="val-step">
                    <strong>Sai giá trị/chủ sở hữu:</strong> {activeAudit.mismatchedKeys.join(', ')}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã UTXO</th>
                <th>Chủ sở hữu{viewMode === 'spent' ? ' cũ' : ''}</th>
                <th>Số lượng</th>
                <th>{viewMode === 'unspent' ? 'Trạng thái' : 'Đã chi tiêu tại'}</th>
              </tr>
            </thead>
            <tbody>
              {activeItems.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: '#94a3b8', padding: '24px' }}>
                    {viewMode === 'unspent'
                      ? 'Ví này hiện không có UTXO nào chưa chi tiêu.'
                      : 'Chưa có UTXO nào bị chi tiêu trong phạm vi đã chọn.'}
                  </td>
                </tr>
              ) : viewMode === 'unspent' ? (
                utxoList.map((u) => (
                  <tr key={`${u.txId}:${u.outputIndex}`}>
                    <td className="mono">
                      {u.txId.slice(0, 20)}... : <strong>#{u.outputIndex}</strong>
                    </td>
                    <td>{getWalletName(u.address)}</td>
                    <td>
                      <strong>{u.amount} Token</strong>
                    </td>
                    <td>
                      <span className="badge badge-green">Chưa chi tiêu</span>
                    </td>
                  </tr>
                ))
              ) : (
                spentList.map((u, idx) => (
                  <tr key={`${u.key}-${u.spentByTxId}-${idx}`}>
                    <td className="mono">
                      {u.txId.slice(0, 20)}... : <strong>#{u.outputIndex}</strong>
                    </td>
                    <td>{getWalletName(u.address)}</td>
                    <td>
                      <strong>{u.amount} Token</strong>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          className="badge"
                          style={{ background: '#fef2f2', color: '#dc2626' }}
                        >
                          Đã chi tiêu
                        </span>
                        <span className="mono" style={{ fontSize: '0.75rem', color: '#475569' }}>
                          Block #{u.spentInBlockIndex} • Tx: {u.spentByTxId.slice(0, 12)}...
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
