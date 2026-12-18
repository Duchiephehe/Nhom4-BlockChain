import { useState, useMemo } from 'react';
import {
  Send,
  ArrowRight,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  KeyRound,
  Info,
  Code2,
  Copy,
  Check,
} from 'lucide-react';
import {
  getWalletUTXOs,
  getWalletBalance,
  roundTokenAmount,
  selectCoins,
} from '../core/utxoPool';
import { buildManualSelection } from '../core/transaction';

export default function TransferPanel({
  wallets,
  utxoPool,
  lastTx,
  validationReport,
  onSendTransaction,
  onTestDoubleSpend,
  onTestDuplicateInput,
  onTestTamperSignature,
}) {
  const [senderId, setSenderId] = useState(wallets[0]?.id || '');
  const [receiverId, setReceiverId] = useState(wallets[1]?.id || '');
  const [amount, setAmount] = useState('70');
  const [selectionMode, setSelectionMode] = useState('auto');
  const [coinStrategy, setCoinStrategy] = useState('smallest');
  const [manualKeys, setManualKeys] = useState([]);
  const [showRawJson, setShowRawJson] = useState(false);
  const [copied, setCopied] = useState(false);

  const sender = wallets.find((w) => w.id === senderId) || wallets[0];
  const receiver = wallets.find((w) => w.id === receiverId) || wallets[1] || wallets[0];

  const numericAmount = Number(amount);
  const senderUtxos = useMemo(
    () => (sender ? getWalletUTXOs(utxoPool, sender.address) : []),
    [utxoPool, sender]
  );
  const senderBalance = sender ? getWalletBalance(utxoPool, sender.address) : 0;

  const coinSelection = useMemo(() => {
    if (!sender || !Number.isFinite(numericAmount) || numericAmount <= 0) return null;
    if (selectionMode === 'manual') {
      const picked = senderUtxos.filter((u) => manualKeys.includes(u.key));
      return buildManualSelection(picked, numericAmount);
    }
    return selectCoins(senderUtxos, numericAmount, coinStrategy);
  }, [sender, senderUtxos, numericAmount, selectionMode, manualKeys, coinStrategy]);

  const handleSenderChange = (newId) => {
    setSenderId(newId);
    setManualKeys([]);
  };

  const toggleManualUtxo = (key) => {
    setManualKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const isSameWallet = sender && receiver && sender.id === receiver.id;
  const canSubmit =
    sender &&
    receiver &&
    !isSameWallet &&
    Number.isFinite(numericAmount) &&
    numericAmount > 0 &&
    coinSelection !== null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    await onSendTransaction({
      sender,
      receiver,
      amount: numericAmount,
      selection: coinSelection,
    });
    setManualKeys([]);
  };

  const handleCopyJson = () => {
    if (!lastTx) return;
    navigator.clipboard.writeText(JSON.stringify(lastTx, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const flowStatus = useMemo(() => {
    if (!validationReport) {
      return canSubmit
        ? ['active', 'pending', 'pending', 'pending']
        : ['pending', 'pending', 'pending', 'pending'];
    }
    if (validationReport.valid) {
      return ['done', 'done', 'done', 'done'];
    }
    return ['done', 'done', 'failed', 'pending'];
  }, [validationReport, canSubmit]);

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <Send size={18} color="#2563eb" />
          Tạo, Ký & Xác thực Giao dịch
        </h2>
        <span className="badge badge-amber">Mô hình UTXO</span>
      </div>

      <div className="card-body">
        <div className="tx-flow-bar">
          <div className={`flow-step ${flowStatus[0]}`}>1. Tạo TxIn / TxOut</div>
          <div className={`flow-step ${flowStatus[1]}`}>2. Ký số ECDSA</div>
          <div className={`flow-step ${flowStatus[2]}`}>3. Validate 7 bước</div>
          <div className={`flow-step ${flowStatus[3]}`}>4. Cập nhật Pool & Block</div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label>Ví gửi</label>
              <select
                className="select"
                value={sender?.id || ''}
                onChange={(e) => handleSenderChange(e.target.value)}
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label} ({getWalletBalance(utxoPool, w.address)} Token)
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Ví nhận</label>
              <select
                className="select"
                value={receiver?.id || ''}
                onChange={(e) => setReceiverId(e.target.value)}
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label} ({getWalletBalance(utxoPool, w.address)} Token)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <label>
                Số lượng Token muốn chuyển (Số dư {sender?.label}:{' '}
                <strong>{senderBalance} Token</strong>)
              </label>

              <div className="mode-switch">
                <button
                  type="button"
                  className={`mode-btn ${selectionMode === 'auto' ? 'active' : ''}`}
                  onClick={() => setSelectionMode('auto')}
                >
                  Chọn UTXO Tự động
                </button>
                <button
                  type="button"
                  className={`mode-btn ${selectionMode === 'manual' ? 'active' : ''}`}
                  onClick={() => setSelectionMode('manual')}
                >
                  Chọn UTXO Thủ công
                </button>
              </div>
            </div>

            <input
              className="input"
              type="number"
              min="1"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Nhập số token..."
            />

            {selectionMode === 'auto' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginTop: '4px',
                  fontSize: '0.8rem',
                }}
              >
                <span style={{ color: '#64748b', fontWeight: 600 }}>Chiến lược Coin Selection:</span>
                <select
                  className="select"
                  style={{ width: 'auto', padding: '4px 10px', fontSize: '0.8rem' }}
                  value={coinStrategy}
                  onChange={(e) => setCoinStrategy(e.target.value)}
                >
                  <option value="smallest">Ưu tiên UTXO nhỏ trước</option>
                  <option value="largest">Ưu tiên UTXO lớn trước</option>
                  <option value="optimal">Tối ưu (Ít tiền thối &amp; ít input nhất)</option>
                </select>
              </div>
            )}
          </div>

          {selectionMode === 'manual' && (
            <div style={{ marginBottom: '12px' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '6px' }}>
                Tích chọn các UTXO của {sender?.label} để đưa vào TxIn:
              </div>
              {senderUtxos.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                  Ví này không có UTXO nào.
                </div>
              ) : (
                <div className="manual-utxo-list">
                  {senderUtxos.map((u) => {
                    const checked = manualKeys.includes(u.key);
                    return (
                      <label
                        key={u.key}
                        className={`manual-utxo-item ${checked ? 'checked' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleManualUtxo(u.key)}
                        />
                        <span>{u.amount} Token</span>
                        <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.75 }}>
                          ({u.txId.slice(0, 6)}..:{u.outputIndex})
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {isSameWallet && (
            <div style={{ color: '#dc2626', fontSize: '0.82rem', marginBottom: '10px' }}>
              Vui lòng chọn Ví nhận khác với Ví gửi.
            </div>
          )}

          <div className="preview-box">
            <div className="preview-title">
              <Info size={15} />
              Xem trước đầu vào & đầu ra
            </div>

            {!Number.isFinite(numericAmount) || numericAmount <= 0 ? (
              <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                Nhập số lượng token hợp lệ (&gt; 0) để xem cấu trúc TxIn / TxOut.
              </div>
            ) : !coinSelection ? (
              <div style={{ fontSize: '0.8rem', color: '#dc2626', fontWeight: 600 }}>
                {selectionMode === 'manual'
                  ? `Các UTXO bạn chọn chưa đủ ${numericAmount} Token (hiện chọn ${roundTokenAmount(
                      senderUtxos
                        .filter((u) => manualKeys.includes(u.key))
                        .reduce((s, u) => s + u.amount, 0)
                    )} Token).`
                  : `Không đủ UTXO! Tổng số dư (${senderBalance}) nhỏ hơn số muốn chuyển (${numericAmount}).`}
              </div>
            ) : (
              <div className="io-grid">
                <div className="io-col">
                  <div className="io-col-title">
                    Đầu vào - TxIn ({coinSelection.selected.length})
                  </div>
                  {coinSelection.selected.map((u) => (
                    <div key={u.key} className="io-row">
                      <span className="mono">
                        {u.txId.slice(0, 6)}..:{u.outputIndex}
                      </span>
                      <strong>{u.amount} Token</strong>
                    </div>
                  ))}
                  <div className="io-row" style={{ marginTop: '4px', color: '#1e40af' }}>
                    <span>Tổng Input:</span>
                    <strong>{coinSelection.totalSelected} Token</strong>
                  </div>
                </div>

                <ArrowRight size={20} color="#2563eb" style={{ justifySelf: 'center' }} />

                <div className="io-col">
                  <div className="io-col-title">
                    Đầu ra - TxOut ({coinSelection.change > 0 ? 2 : 1})
                  </div>
                  <div className="io-row">
                    <span>Đến {receiver?.label}:</span>
                    <strong style={{ color: '#16a34a' }}>{numericAmount} Token</strong>
                  </div>
                  {coinSelection.change > 0 && (
                    <div className="io-row">
                      <span>Tiền thối về {sender?.label}:</span>
                      <strong style={{ color: '#d97706' }}>{coinSelection.change} Token</strong>
                    </div>
                  )}
                  <div className="io-row" style={{ marginTop: '4px', color: '#1e40af' }}>
                    <span>Tổng Output:</span>
                    <strong>{coinSelection.totalSelected} Token</strong>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button type="submit" className="btn btn-primary" disabled={!canSubmit}>
              <Send size={15} />
              Ký số & Gửi Giao dịch
            </button>

            <button
              type="button"
              className="btn btn-danger-outline"
              disabled={!lastTx}
              onClick={onTestDoubleSpend}
              title="Gửi lại đúng giao dịch vừa thực hiện để kiểm tra cơ chế chặn Double-spending"
            >
              <ShieldAlert size={15} />
              Thử Double-Spending
            </button>

            <button
              type="button"
              className="btn btn-danger-outline"
              disabled={!canSubmit || !onTestDuplicateInput}
              onClick={() =>
                onTestDuplicateInput({
                  sender,
                  receiver,
                  amount: numericAmount,
                  selection: coinSelection,
                })
              }
              title="Tạo giao dịch dùng trùng 1 UTXO hai lần trong TxIn để kiểm tra bước 3"
            >
              <ShieldAlert size={15} />
              Thử trùng Input (TxIn)
            </button>

            <button
              type="button"
              className="btn btn-warning-outline"
              disabled={!canSubmit}
              onClick={() =>
                onTestTamperSignature({
                  sender,
                  receiver,
                  amount: numericAmount,
                  selection: coinSelection,
                })
              }
              title="Ký giao dịch xong rồi sửa số tiền để kiểm tra xác minh chữ ký số"
            >
              <KeyRound size={15} />
              Thử giả mạo chữ ký
            </button>

            {lastTx && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShowRawJson((prev) => !prev)}
              >
                <Code2 size={15} />
                {showRawJson ? 'Ẩn Raw JSON' : 'Xem Raw JSON Tx'}
              </button>
            )}
          </div>
        </form>

        {showRawJson && lastTx && (
          <div style={{ marginTop: '12px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.8rem',
                fontWeight: 600,
              }}
            >
              <span>Cấu trúc dữ liệu JSON của Transaction gần nhất:</span>
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                onClick={handleCopyJson}
              >
                {copied ? <Check size={13} color="#16a34a" /> : <Copy size={13} />}
                {copied ? 'Đã copy' : 'Copy JSON'}
              </button>
            </div>
            <pre className="raw-json-box">{JSON.stringify(lastTx, null, 2)}</pre>
          </div>
        )}

        {validationReport && (
          <div className={`validation-box ${validationReport.valid ? 'valid' : 'invalid'}`}>
            <div className="validation-header">
              {validationReport.valid ? (
                <>
                  <CheckCircle2 size={18} color="#16a34a" />
                  <span style={{ color: '#15803d' }}>
                    Giao dịch HỢP LỆ — Đã ghi vào Block & Cập nhật UTXO Pool
                  </span>
                </>
              ) : (
                <>
                  <XCircle size={18} color="#dc2626" />
                  <span style={{ color: '#b91c1c' }}>
                    Giao dịch BỊ TỪ CHỐI — {validationReport.title || 'Không hợp lệ'}
                  </span>
                </>
              )}
            </div>

            <div className="validation-steps">
              {validationReport.steps.map((st, idx) => (
                <div key={idx} className="val-step">
                  {st.passed ? (
                    <CheckCircle2 size={15} color="#16a34a" style={{ flexShrink: 0, marginTop: 2 }} />
                  ) : (
                    <XCircle size={15} color="#dc2626" style={{ flexShrink: 0, marginTop: 2 }} />
                  )}
                  <div>
                    <strong>{st.rule}:</strong> {st.detail}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
