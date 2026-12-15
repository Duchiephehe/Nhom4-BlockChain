import { useState, useEffect } from 'react';
import { Hash, ShieldCheck, CheckCircle2, XCircle, ArrowLeftRight } from 'lucide-react';
import {
  sha256,
  hexToBase64,
  base64ToHex,
  signData,
  verifySignature,
} from '../core/crypto';

export default function CryptoLabPanel({ wallets }) {
  const [hashInput, setHashInput] = useState('Nhom4-BlockChain UTXO');
  const [hashHex, setHashHex] = useState('');
  const [hashBase64, setHashBase64] = useState('');

  const [convertInput, setConvertInput] = useState('');
  const [convertDirection, setConvertDirection] = useState('hex2b64');
  const [convertOutput, setConvertOutput] = useState('');

  const [selectedWalletId, setSelectedWalletId] = useState(wallets[0]?.id || '');
  const [signText, setSignText] = useState('Chuyển 70 Token cho Ví B');
  const [pubKeyInput, setPubKeyInput] = useState(wallets[0]?.publicKeyHex || '');
  const [sigInput, setSigInput] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    sha256(hashInput).then((hex) => {
      if (cancelled) return;
      setHashHex(hex);
      setHashBase64(hexToBase64(hex));
    });
    return () => {
      cancelled = true;
    };
  }, [hashInput]);

  const handleConvert = () => {
    if (!convertInput.trim()) {
      setConvertOutput('');
      return;
    }
    const res =
      convertDirection === 'hex2b64'
        ? hexToBase64(convertInput)
        : base64ToHex(convertInput);
    setConvertOutput(res || 'Đầu vào không đúng định dạng!');
  };

  const handleWalletSelect = (id) => {
    setSelectedWalletId(id);
    const w = wallets.find((item) => item.id === id);
    if (w) {
      setPubKeyInput(w.publicKeyHex);
      setVerifyResult(null);
    }
  };

  const handleSignSample = async () => {
    const w = wallets.find((item) => item.id === selectedWalletId) || wallets[0];
    if (!w) return;
    const signature = await signData(signText, w.privateKeyJwk);
    setPubKeyInput(w.publicKeyHex);
    setSigInput(signature);
    setVerifyResult(null);
  };

  const handleVerify = async () => {
    const ok = await verifySignature(signText, sigInput.trim(), pubKeyInput.trim());
    setVerifyResult(ok);
  };

  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <ShieldCheck size={18} color="#2563eb" />
          Phòng thí nghiệm Mật mã — Hàm băm & Chữ ký số
        </h2>
        <span className="badge badge-blue">SHA-256 & ECDSA</span>
      </div>
      <div className="card-body">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
      <div className="block-card">
        <div className="card-title" style={{ marginBottom: '10px' }}>
          <Hash size={17} color="#2563eb" />
          1. Thử nghiệm Hàm băm SHA-256 & Convert định dạng
        </div>

        <div className="form-group">
          <label>Nhập dữ liệu đầu vào (thử đổi 1 ký tự để thấy hiệu ứng tuyết lở):</label>
          <input
            className="input"
            type="text"
            value={hashInput}
            onChange={(e) => setHashInput(e.target.value)}
            placeholder="Nhập chuỗi bất kỳ..."
          />
        </div>

        <div className="key-box" style={{ marginTop: 0, marginBottom: '14px' }}>
          <div>
            <strong style={{ color: '#38bdf8' }}>SHA-256 (Hex - 64 ký tự):</strong>
            <div>{hashHex}</div>
          </div>
          <div style={{ marginTop: '8px' }}>
            <strong style={{ color: '#34d399' }}>SHA-256 (Base64):</strong>
            <div>{hashBase64}</div>
          </div>
        </div>

        <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ArrowLeftRight size={14} color="#2563eb" />
            Công cụ Convert định dạng (Hex ↔ Base64)
          </div>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
            <select
              className="select"
              value={convertDirection}
              onChange={(e) => setConvertDirection(e.target.value)}
            >
              <option value="hex2b64">Hex → Base64</option>
              <option value="b642hex">Base64 → Hex</option>
            </select>
            <button type="button" className="btn btn-primary" onClick={handleConvert}>
              Convert
            </button>
          </div>
          <input
            className="input mono"
            type="text"
            value={convertInput}
            onChange={(e) => setConvertInput(e.target.value)}
            placeholder="Dán chuỗi Hex hoặc Base64 cần chuyển đổi..."
          />
          {convertOutput && (
            <div className="key-box" style={{ marginTop: '8px' }}>
              <strong style={{ color: '#fbbf24' }}>Kết quả:</strong> {convertOutput}
            </div>
          )}
        </div>
      </div>

      <div className="block-card">
        <div className="card-title" style={{ marginBottom: '10px' }}>
          <ShieldCheck size={17} color="#16a34a" />
          2. Ký & Xác minh Chữ ký số độc lập (ECDSA P-256)
        </div>

        <div className="form-group">
          <label>Chọn ví để ký thử bằng Private Key:</label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <select
              className="select"
              value={selectedWalletId}
              onChange={(e) => handleWalletSelect(e.target.value)}
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-primary"
              style={{ whiteSpace: 'nowrap' }}
              onClick={handleSignSample}
            >
              Ký dữ liệu
            </button>
          </div>
        </div>

        <div className="form-group">
          <label>Dữ liệu gốc:</label>
          <input
            className="input"
            type="text"
            value={signText}
            onChange={(e) => {
              setSignText(e.target.value);
              setVerifyResult(null);
            }}
          />
        </div>

        <div className="form-group">
          <label>Public Key (Hex):</label>
          <input
            className="input mono"
            type="text"
            value={pubKeyInput}
            onChange={(e) => {
              setPubKeyInput(e.target.value);
              setVerifyResult(null);
            }}
          />
        </div>

        <div className="form-group">
          <label>Chữ ký số (Signature Hex):</label>
          <input
            className="input mono"
            type="text"
            value={sigInput}
            onChange={(e) => {
              setSigInput(e.target.value);
              setVerifyResult(null);
            }}
            placeholder="Bấm 'Ký dữ liệu' hoặc dán chữ ký Hex..."
          />
        </div>

        <button type="button" className="btn btn-outline" onClick={handleVerify}>
          <ShieldCheck size={15} />
          Xác minh Chữ ký
        </button>

        {verifyResult !== null && (
          <div
            className={`validation-box ${verifyResult ? 'valid' : 'invalid'}`}
            style={{ marginTop: '10px' }}
          >
            <div className="validation-header" style={{ marginBottom: 0 }}>
              {verifyResult ? (
                <>
                  <CheckCircle2 size={18} color="#16a34a" />
                  <span style={{ color: '#15803d' }}>
                    HỢP LỆ — Chữ ký khớp với dữ liệu và Public Key!
                  </span>
                </>
              ) : (
                <>
                  <XCircle size={18} color="#dc2626" />
                  <span style={{ color: '#b91c1c' }}>
                    KHÔNG HỢP LỆ — Dữ liệu, Public Key hoặc Chữ ký đã bị sai!
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
      </div>
    </section>
  );
}
