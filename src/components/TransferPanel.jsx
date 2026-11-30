import { useState, useMemo } from 'react';
import {
  Send,
  ArrowRight,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  KeyRound,
  Info,
} from 'lucide-react';
import { getWalletUTXOs, getWalletBalance, selectCoins } from '../core/utxoPool';

export default function TransferPanel({
  wallets,
  utxoPool,
  lastTx,
  validationReport,
  onSendTransaction,
  onTestDoubleSpend,
  onTestTamperSignature,
}) {
  const [senderId, setSenderId] = useState(wallets[0]?.id || '');
  const [receiverId, setReceiverId] = useState(wallets[1]?.id || '');
  const [amount, setAmount] = useState('70');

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
    return selectCoins(senderUtxos, numericAmount);
  }, [sender, senderUtxos, numericAmount]);

  const isSameWallet = sender && receiver && sender.id === receiver.id;
  const canSubmit =
    sender &&
    receiver &&
    !isSameWallet &&
    Number.isFinite(numericAmount) &&
    numericAmount > 0 &&
    coinSelection !== null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSendTransaction({
      sender,
      receiver,
      amount: numericAmount,
      selection: coinSelection,
    });
  };

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <Send size={18} color="#2563eb" />
          Tạo, Ký & Xác thực Giao dịch (Transaction)
        </h2>
        <span className="badge badge-amber">Mô hình UTXO</span>
      </div>

      <div className="card-body">
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label>Ví gửi (Sender)</label>
              <select
                className="select"
                value={sender?.id || ''}
                onChange={(e) => setSenderId(e.target.value)}
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label} ({getWalletBalance(utxoPool, w.address)} Token)
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Ví nhận (Receiver)</label>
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
            <label>
              Số lượng Token muốn chuyển (Số dư khả dụng của {sender?.label}:{' '}
              <strong>{senderBalance} Token</strong>)
            </label>
            <input
              className="input"
              type="number"
              min="1"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Nhập số token..."
            />
          </div>

          {isSameWallet && (
            <div style={{ color: '#dc2626', fontSize: '0.82rem', marginBottom: '10px' }}>
              Vui lòng chọn Ví nhận khác với Ví gửi.
            </div>
          )}

          {/* Xem trước cơ chế Input -> Output của UTXO */}
          <div className="preview-box">
            <div className="preview-title">
              <Info size={15} />
              Xem trước cấu trúc Input (TxIn) & Output (TxOut)
            </div>

            {!Number.isFinite(numericAmount) || numericAmount <= 0 ? (
              <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                Nhập số lượng token hợp lệ (&gt; 0) để xem thuật toán chọn UTXO.
              </div>
            ) : !coinSelection ? (
              <div style={{ fontSize: '0.8rem', color: '#dc2626', fontWeight: 600 }}>
                Không đủ UTXO! Tổng số dư ({senderBalance}) nhỏ hơn số muốn chuyển ({numericAmount}).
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
          </div>
        </form>

        {/* Kết quả Validate Transaction (6 quy tắc) */}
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
