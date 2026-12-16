# Nhom4-BlockChain — Ứng dụng Chuyển Token Mô hình UTXO

> **Bài tập lớn môn học:** Chuỗi khối và Công nghệ Sổ cái Phân tán  
> **Đề tài:** Xây dựng ứng dụng chuyển Token giữa hai ví theo mô hình UTXO  

## Thành viên nhóm & Phân công công việc

| Vai trò | Họ và tên | MSSV | Nhiệm vụ Thực hành | Nhiệm vụ Viết báo cáo |
| :--- | :--- | :---: | :--- | :--- |
| **Nhóm trưởng (Thành viên 4)** | **Nguyễn Tùng Dương** | `2351170588` | Thuật toán Coin Selection, Xử lý Double Spending, Cập nhật & duy trì UTXO Pool, Kiểm thử với các script test | Mô tả luồng UTXO, Kiểm tra & Kiểm thử (Chương 3), Kết luận (Chương 4) |
| **Thành viên 1** | Vương Tiến Dũng | `2351170586` | Xây dựng cấu trúc lõi (Block, Blockchain, Lưu trữ dữ liệu), Xây dựng UI | Đặt vấn đề (Chương 1), Lý thuyết Blockchain (Chương 2), Cấu trúc dữ liệu (Chương 3) |
| **Thành viên 2** | Trương Tuấn Hải | `2351170590` | Tạo ví, Ký, Xác minh, Thuật toán Hash, Convert định dạng | Mật mã học (Chương 2), Mô tả triển khai Ví & mã hóa (Chương 3), Format báo cáo |
| **Thành viên 3** | Bùi Đức Hiệp | `2351170592` | Định nghĩa Transaction (`TxIn`, `TxOut`, `Validate Transaction`), Xây dựng UI | Mô hình UTXO (Chương 2), Mô tả luồng Transaction (Chương 3) |

---

## 1. Giới thiệu
Ứng dụng mô phỏng hoạt động cốt lõi của một mạng lưới Blockchain sử dụng mô hình kế toán **UTXO (Unspent Transaction Output)** tương tự Bitcoin, giúp trực quan hóa toàn bộ vòng đời của một giao dịch: từ lúc tạo ví, chọn UTXO đầu vào, tạo đầu ra kèm tiền thối (*Change*), ký số, xác thực giao dịch cho đến khi cập nhật **UTXO Pool** và đóng gói vào **Block**.

### Các tính năng chính
* **Quản lý Ví & Mật mã học:** Tạo ví mới với cặp khóa **ECDSA (P-256)** và địa chỉ ví băm **SHA-256** (sử dụng Web Crypto API).
* **Tạo & Xem trước Giao dịch (`TxIn` / `TxOut`):** Tự động chọn UTXO đầu vào (*Coin Selection* với 3 chiến lược: nhỏ trước, lớn trước, tối ưu) hoặc chọn thủ công, tính toán đầu ra cho người nhận và UTXO tiền thối trả về ví gửi.
* **Xác thực Giao dịch 7 bước (`validateTransaction`):** Kiểm tra cấu trúc, giá trị dương, không trùng Input, tồn tại trong UTXO Pool, chữ ký số hợp lệ, bảo toàn giá trị ($\sum \text{Input} \ge \sum \text{Output}$) và toàn vẹn mã giao dịch (`txId`).
* **Kiểm thử Bảo mật trực tiếp trên UI:**
  * **Thử Double-Spending:** Phát lại giao dịch cũ để kiểm chứng hệ thống từ chối khi UTXO đã bị xóa khỏi Pool.
  * **Thử trùng Input (`TxIn`):** Tạo giao dịch đưa cùng một UTXO vào hai lần để kiểm chứng cơ chế chặn trùng lặp đầu vào.
  * **Thử giả mạo chữ ký:** Sửa đổi giá trị sau khi ký để kiểm chứng cơ chế xác minh chữ ký số ECDSA.
* **Theo dõi UTXO Pool & Chuỗi Block:** Xem UTXO chưa chi tiêu, lịch sử UTXO đã chi tiêu, đối soát tính nhất quán giữa UTXO Pool và chuỗi Block, kiểm tra toàn vẹn chuỗi và Export/Import dữ liệu JSON.

---

## 2. Cấu trúc thư mục & Phân công module

```text
Nhom4-BlockChain/
├── utxo-app/                    # Mã nguồn ứng dụng React (Vite)
│   └── src/
│       ├── core/
│       │   ├── blockchain.js    # Cấu trúc Block, liên kết Hash (Thành viên 1)
│       │   ├── crypto.js        # SHA-256, ECDSA, Convert định dạng (Thành viên 2)
│       │   ├── transaction.js   # TxIn, TxOut, Validate 7 bước (Thành viên 3)
│       │   └── utxoPool.js      # UTXO Pool, Coin Selection & Đối soát (Thành viên 4)
│       ├── components/
│       │   ├── WalletPanel.jsx      # Quản lý Ví, Export/Import JSON & UTXO
│       │   ├── TransferPanel.jsx    # Tạo, ký, validate & test bảo mật Transaction
│       │   ├── UtxoPoolPanel.jsx    # Màn hình UTXO Pool (chưa tiêu/đã tiêu) & Đối soát
│       │   ├── BlockchainPanel.jsx  # Màn hình Chuỗi Block, Export/Import & kiểm tra toàn vẹn
│       │   └── CryptoLabPanel.jsx   # Màn hình thử SHA-256, Hex/Base64 & Verify chữ ký
│       ├── utils/
│       │   └── storage.js           # Lưu trữ localStorage & kiểm tra JSON (Thành viên 1)
│       └── App.jsx
├── docs/
│   └── Báo cáo BlockChain.docx  # Báo cáo bài tập lớn Nhóm 4
├── .gitignore
└── README.md
```

---

## 3. Hướng dẫn cài đặt và chạy

### Yêu cầu môi trường
* **Node.js** (phiên bản 18 trở lên) và **npm**

### Các bước chạy dự án
Mở terminal tại thư mục gốc của repository và chạy lần lượt:
1. Di chuyển vào thư mục ứng dụng:
   ```bash
   cd utxo-app
   ```
2. Cài đặt các thư viện phụ thuộc (chỉ cần chạy lần đầu):
   ```bash
   npm install
   ```
3. Chạy ứng dụng:
   ```bash
   npm run dev
   ```
4. Mở trình duyệt tại địa chỉ hiển thị trên terminal (mặc định: `http://localhost:5173`).

### Kiểm tra Test, Build & Lint (trong `utxo-app/`)
```bash
cd utxo-app
npm test
npm run lint
npm run build
```
