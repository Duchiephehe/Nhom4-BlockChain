import { useState } from 'react';
import { Database } from 'lucide-react';

export default function UtxoPoolPanel({ utxoPool, wallets }) {
  const [walletFilter, setWalletFilter] = useState('all');

  const getWalletName = (address) => {
    const found = wallets.find((w) => w.address === address);
    return found ? `${found.label} (${address.slice(0, 10)}...)` : address;
  };

  const allUtxos = Object.values(utxoPool);
  const utxoList = allUtxos.filter(
    (u) => walletFilter === 'all' || u.address === walletFilter
  );
  const filteredTotal = utxoList.reduce((sum, u) => sum + u.amount, 0);

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <Database size={18} color="#2563eb" />
          UTXO Pool — Tập hợp các đầu ra chưa chi tiêu
        </h2>
        <span className="badge badge-green">{allUtxos.length} UTXO đang hoạt động</span>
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
          <span style={{ fontSize: '0.86rem', color: '#475569' }}>
            Đang hiển thị <strong>{utxoList.length}</strong> UTXO • Tổng giá trị:{' '}
            <strong>{filteredTotal} Token</strong>
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Lọc theo ví:</label>
            <select
              className="select"
              style={{ width: 'auto', padding: '6px 12px', fontSize: '0.84rem' }}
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
              {utxoList.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: '#94a3b8', padding: '24px' }}>
                    Ví này hiện không có UTXO nào chưa chi tiêu.
                  </td>
                </tr>
              ) : (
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
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
