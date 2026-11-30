# Quy ước chung khi code (UI/UX & Cấu trúc dự án)

---

## 1. Quy tắc UI / UX

* **Dùng lại CSS có sẵn trong `src/index.css`:**
  Trong `src/index.css` đã có sẵn các class như `.card`, `.card-header`, `.card-body`, `.btn`, `.btn-primary`, `.btn-outline`, `.btn-danger-outline`, `.btn-warning-outline`, `.badge`, `.input`, `.select`, `.key-box`, `.block-card`. Mọi người cứ gọi mấy class này ra dùng, **đừng cài thêm** Tailwind, Bootstrap hay thư viện UI khác kẻo lệch giao diện.

* **Quy ước màu sắc cho dễ nhìn:**
  * **Xanh dương (`#2563eb`):** Các nút bấm chính, số dư ví, thông tin Block.
  * **Xanh lá (`#16a34a`):** UTXO đang còn (chưa tiêu), giao dịch hợp lệ, xác minh chữ ký đúng.
  * **Vàng cam (`#d97706`):** Tiền thối (*Change*), giao dịch khởi tạo ban đầu, các nút thử nghiệm cảnh báo.
  * **Đỏ (`#dc2626`):** Giao dịch lỗi, phát hiện *Double-spending*, chữ ký không hợp lệ.

* **Ngôn ngữ hiển thị trên màn hình:**
  * Tên nút bấm, thông báo lỗi hay hướng dẫn đều viết bằng **tiếng Việt có dấu** cho dễ hiểu khi demo.
  * Mấy từ chuyên ngành thì giữ nguyên tiếng Anh (`UTXO`, `TxIn`, `TxOut`, `UTXO Pool`, `Double-spending`, `Public Key`, `Private Key`, `Hash`) để khớp với báo cáo Word.

---

## 2. Cách chia code & Định dạng dữ liệu chung

* **Tách riêng phần xử lý và giao diện:**
  * Code thuật toán (Hash, Ký số, Validate giao dịch, cập nhật UTXO Pool, tạo Block...) viết hết trong `src/core/*.js`.
  * Mấy file giao diện trong `src/components/*.jsx` chỉ việc gọi hàm từ `core/` rồi hiển thị lên màn hình thôi, đừng nhét logic xử lý vào trong `.jsx`.
  * Lúc commit lên nhớ dọn sạch comment thừa cho gọn.

* **Giữ nguyên tên các trường dữ liệu này để ghép code không bị lệch:**

```json
// Ví (Wallet)
{
  "id": "uuid",
  "label": "Ví A (Alice)",
  "address": "utxo_...",
  "publicKeyHex": "...",
  "privateKeyJwk": { ... }
}

// Giao dịch (Transaction)
{
  "txId": "sha256-hex",
  "inputs": [
    { "txId": "...", "outputIndex": 0, "publicKey": "...", "signature": "..." }
  ],
  "outputs": [
    { "address": "utxo_...", "amount": 70 }
  ],
  "timestamp": 1700000000000,
  "isCoinbase": false
}

// UTXO Pool - lưu theo key `${txId}:${outputIndex}`
{
  "txId_0:0": {
    "txId": "...",
    "outputIndex": 0,
    "address": "utxo_...",
    "amount": 50
  }
}

// Block
{
  "index": 0,
  "timestamp": 1700000000000,
  "previousHash": "0000...",
  "hash": "...",
  "transactions": [ ... ]
}
```

---

## 3. Lưu ý khi dùng Git

1. Trước khi bắt đầu code nhớ kéo code mới nhất về:
   ```bash
   git pull origin main
   ```
2. Ai làm phần nào thì sửa đúng file của phần đó; nếu cần sửa chung vào `src/App.jsx` hay `src/index.css` thì nhắn báo nhau một câu trước.
3. Trước khi commit, chạy thử 2 lệnh này trong `utxo-app/` để chắc chắn không có lỗi hay cảnh báo nào:
   ```bash
   cd utxo-app
   npm run build
   npm run lint
   ```
