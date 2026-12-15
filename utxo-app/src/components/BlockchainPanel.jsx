import {
  Blocks,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Download,
} from 'lucide-react';

export default function BlockchainPanel({
  blocks,
  utxoPool,
  wallets,
  chainReport,
  onVerifyChain,
  onTestTamperBlock,
}) {
  const getWalletName = (address) => {
    const found = wallets.find((w) => w.address === address);
    return found ? `${found.label} (${address.slice(0, 10)}...)` : address;
  };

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
        <h2 className="card-title">
          <Blocks size={18} color="#2563eb" />
          Chuỗi Block & Lịch sử Giao dịch
        </h2>
        <span className="badge badge-blue">{blocks.length} Block</span>
      </div>

      <div className="card-body">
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
                      <strong>Đầu vào ({tx.inputs.length}):</strong>{' '}
                      {tx.isCoinbase
                        ? 'Hệ thống phát hành'
                        : tx.inputs
                            .map((inp) => `${inp.txId.slice(0, 6)}..:#${inp.outputIndex}`)
                            .join(', ')}
                    </div>
                    <ArrowRight size={14} color="#64748b" />
                    <div>
                      <strong>Đầu ra ({tx.outputs.length}):</strong>{' '}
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
      </div>
    </section>
  );
}
