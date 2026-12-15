import { useEffect, useRef, useState } from 'react';
import {
  Blocks,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Download,
  Upload,
  RotateCcw,
} from 'lucide-react';
import { serializeAppState } from '../utils/storage';
import { validateChain } from '../core/blockchain';

export default function BlockchainPanel({
  blocks,
  utxoPool: _utxoPool,
  wallets,
  chainReport,
  onVerifyChain,
  onTestTamperBlock,
  onImportState,
  onResetBlockchain,
  appState,
}) {
  const [expandedBlocks, setExpandedBlocks] = useState({});
  const [importError, setImportError] = useState('');
  const [chainValid, setChainValid] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    validateChain(blocks).then((report) => {
      if (!cancelled) setChainValid(report.valid);
    });
    return () => {
      cancelled = true;
    };
  }, [blocks]);

  const getWalletName = (address) => {
    const found = wallets.find((w) => w.address === address);
    return found ? `${found.label} (${address.slice(0, 10)}...)` : address;
  };

  const handleExportChain = () => {
    const json = serializeAppState(appState);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nhom4_blockchain.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportError('');
    try {
      await onImportState(await file.text());
    } catch (error) {
      setImportError(error.message || 'Không thể nhập file Blockchain JSON.');
    } finally {
      event.target.value = '';
    }
  };

  const toggleBlock = (index) => {
    setExpandedBlocks((previous) => ({ ...previous, [index]: !previous[index] }));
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
          className={`validation-box ${
            chainValid === null ? '' : chainValid ? 'valid' : 'invalid'
          }`}
          role="status"
          style={{ marginTop: 0, marginBottom: '14px' }}
        >
          <div className="validation-header" style={{ marginBottom: 0 }}>
            {chainValid === null ? (
              <span>Đang kiểm tra tính toàn vẹn chuỗi...</span>
            ) : chainValid ? (
              <>
                <CheckCircle2 size={18} color="#16a34a" />
                <span style={{ color: '#15803d' }}>Chuỗi hợp lệ - Toàn vẹn</span>
              </>
            ) : (
              <>
                <XCircle size={18} color="#dc2626" />
                <span style={{ color: '#b91c1c' }}>
                  Cảnh báo: Dữ liệu chuỗi bị thay đổi hoặc liên kết không hợp lệ!
                </span>
              </>
            )}
          </div>
        </div>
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
            Export JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={handleImportFile}
          />
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} />
            Import JSON
          </button>
          <button
            type="button"
            className="btn btn-danger-outline"
            onClick={() => {
              if (window.confirm('Reset Blockchain và khôi phục dữ liệu ban đầu?')) {
                onResetBlockchain();
              }
            }}
          >
            <RotateCcw size={15} />
            Reset Blockchain
          </button>
        </div>

        {importError && (
          <div className="validation-box invalid" role="alert" style={{ marginTop: 0 }}>
            {importError}
          </div>
        )}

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
                  <button
                    type="button"
                    className="badge badge-blue"
                    style={{ marginRight: 8, border: 0, cursor: 'pointer' }}
                    aria-expanded={Boolean(expandedBlocks[block.index])}
                    onClick={() => toggleBlock(block.index)}
                  >
                    Block #{block.index} {expandedBlocks[block.index] ? '−' : '+'}
                  </button>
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

              {expandedBlocks[block.index] && (
                <div className="mono" style={{ marginBottom: 10, overflowWrap: 'anywhere' }}>
                  <div><strong>Index:</strong> {block.index}</div>
                  <div><strong>Timestamp:</strong> {block.timestamp}</div>
                  <div><strong>Previous Hash:</strong> {block.previousHash}</div>
                  <div><strong>Hash:</strong> {block.hash}</div>
                </div>
              )}

              {(expandedBlocks[block.index] ? block.transactions : []).map((tx) => (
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
