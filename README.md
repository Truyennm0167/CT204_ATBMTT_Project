# ĐỒ ÁN AN TOÀN VÀ BẢO MẬT THÔNG TIN (CT204)
## Hệ Thống Giấu Tin Đa Tầng (Multi-Layer Steganography - MLS) Kết Hợp Mã Hóa Lai (AES & Blowfish) & Nén Huffman

> **Đề tài:** Cài đặt và cải tiến hệ thống Giấu tin đa tầng (MLS) kết hợp Mã hóa lai (AES & Blowfish) trên nền tảng Web App.  
> **Tài liệu tham khảo cơ sở:** *Image Steganography Using LSB and Hybrid Encryption Algorithms (2023)*

---

## 📌 Giới Thiệu Tổng Quan

Hệ thống **MLS Steganography** cung cấp giải pháp giấu tin mật (văn bản) vào trong hình ảnh (Cover Image) với độ an toàn cao và hạn chế tối đa sự biến đổi chất lượng ảnh. Đồ án kết hợp 3 kỹ thuật cốt lõi:

1. **Nén dữ liệu (Huffman Coding):** Giảm kích thước thông điệp mật trước khi mã hóa để tối ưu hóa dung lượng giấu tin.
2. **Mã hóa lai hai lớp (Hybrid Encryption - Blowfish + AES):** 
   - **Lớp 1 (Blowfish CBC):** Xáo trộn dữ liệu với S-Box và khóa biến đổi (4–56 bytes).
   - **Lớp 2 (AES CBC):** Mã hóa tiếp tục với độ dài khóa động (128-bit / 192-bit / 256-bit) dựa trên kích thước ảnh hoặc passphrase người dùng.
3. **Giấu tin LSB phân vùng (LSB Steganography with 50/25/25 Partitioning):**
   - Phân chia ảnh thành các vùng: **Header (32 px)**, **Secret Zone (25%)**, **Decoy Zone (25%)** và **Free Zone (50%)**.
   - Phân tán thông điệp mật (Multi-segment scatter) bằng hàm hỗn loạn **Logistic Map** để chống lại các đòn tấn công phân tích thống kê (Statistical Attacks) và kiểm tra thị giác (Visual Attacks).

---

## 🔥 Tính Năng Nổi Bật

- 🛡️ **Mã hóa đa tầng siêu bảo mật:** Kết hợp mã hóa Blowfish CBC và AES CBC.
- 🔑 **Khóa động trích xuất từ ảnh:** Tự động sinh khóa bí mật dựa trên thông số ảnh (Matrix MSB bits & Mask Value), khóa thay đổi linh hoạt theo từng bức ảnh.
- 📦 **Tối ưu dung lượng nén Huffman:** Tự động kiểm tra và áp dụng nén Huffman khi có lợi về kích thước payload.
- 🧩 **Phân vùng dung lượng 50/25/25 & Mồi nhử (Decoy):** Giấu tin trên 25% dung lượng pixel, 25% chứa dữ liệu mồi nhử ngẫu nhiên sinh theo khóa seed, 50% giữ nguyên chất lượng ảnh gốc.
- 🔀 **Phân tán đa đoạn (Multi-segment Scatter):** Sử dụng sơ đồ hỗn loạn Logistic Map ($r = 3.99$) để rải rác bit mật vào các vị trí ngẫu nhiên giả.
- 📊 **Phân tích chất lượng ảnh thời gian thực:**
  - Tính toán **MSE** (Mean Squared Error) và **PSNR** (Peak Signal-to-Noise Ratio).
  - Trực quan hóa **RGB Histogram** và **Image Weight / Entropy**.
- 🛑 **Cơ chế PSNR Guard:** Ngăn chặn giải mã nếu phát hiện ảnh Stego bị nén suy hao (JPEG) hoặc chỉnh sửa làm tụt PSNR ($PSNR < 35\text{ dB}$).
- 💻 **Giao diện Web App hiện đại:** Dễ sử dụng, hiển thị thông số chi tiết và biểu đồ so sánh trực quan.

---

## 🛠️ Công Nghệ Sử Dụng (Tech Stack)

### Backend
- **Ngôn ngữ:** Python 3.10+
- **Framework:** FastAPI (RESTful API), Uvicorn
- **Mật mã & Mã hóa:** PyCryptodome (`Crypto.Cipher.AES`, `Crypto.Cipher.Blowfish`, `PBKDF2-HMAC-SHA256`)
- **Xử lý ảnh:** OpenCV (`cv2`), NumPy

### Frontend
- **Framework:** React 19, TypeScript, Vite
- **UI & Styling:** Tailwind CSS, PostCSS, Lucide Icons
- **Trực quan hóa:** HTML Canvas API (Histogram, Metrics Chart)

---

## 🏗️ Kiến Trúc Hệ Thống & Quy Trình

### 1. Quy Trình Nhúng Tin (Embed Pipeline)

```mermaid
flowchart TD
    A[Cover Image + Plaintext + Optional Key] --> B{Kiểm tra Key}
    B -- Để trống --> C[Sinh Khóa từ Ảnh - extract_key_from_image]
    B -- Có Key --> D[Chuyển đổi Key thành Bytes]
    A --> E[Nén Huffman - Option Improved]
    E --> F[Ghép Flag Byte + Data]
    C --> G[Hybrid Encryption: Blowfish CBC -> AES CBC]
    D --> G
    F --> G
    G --> H[LSB Steganography: 50/25/25 Partitioning]
    H --> I[Gieo dữ liệu Mồi nhử Decoy Zone 25%]
    H --> J[Nhúng Multi-segment Secret Zone 25% via Logistic Map]
    I & J --> K[Ảnh Stego PNG]
    K --> L[Phân tích MSE / PSNR / RGB Histogram / Weight]
```

### 2. Quy Trình Trích Xuất (Extract Pipeline)

```mermaid
flowchart TD
    A[Stego Image + Optional Cover Image + Optional Key] --> B{Có ảnh Cover?}
    B -- Có --> C[Tính PSNR Guard: Nếu PSNR < 35dB -> Từ chối giải mã]
    B -- Không --> D[Bỏ qua PSNR Check]
    C -- Đạt PSNR --> E[Trích xuất Khóa]
    D --> E
    E --> F[Đọc Header 32 px -> Lấy độ dài Ciphertext]
    F --> G[Rút trích các bit mật từ Secret Zone bằng Logistic Map]
    G --> H[Hybrid Decryption: AES CBC -> Blowfish CBC]
    H --> I{Kiểm tra Flag Nén}
    I -- Flag = 1 --> J[Giải nén Huffman]
    I -- Flag = 0 --> K[Decode UTF-8]
    J & K --> L[Thông điệp giải mã gốc]
```

---

## 📂 Cấu Trúc Thư Mục Dự Án

```
CT204_ATBMTT_Project/
├── backend/                  # RESTful API Backend (Python FastAPI)
│   ├── app.py                # FastAPI server endpoints & business flow
│   ├── crypto.py             # Class HybridCrypto (Blowfish + AES dynamic key)
│   ├── huffman.py            # Class HuffmanCoder (Nén & Giải nén Huffman)
│   ├── image_key.py          # Module sinh khóa động từ thuộc tính ảnh (MSB & Mask Value)
│   ├── steganography.py      # Class LSBSteganography (Phân vùng 50/25/25 & Logistic Map)
│   └── requirements.txt      # Danh sách thư viện Python
├── frontend/                 # Web SPA Frontend (React + TypeScript + Vite)
│   ├── src/
│   │   ├── components/       # Các component UI (EmbedTab, ExtractTab, AnalyticsTab...)
│   │   ├── App.tsx           # Layout & Tab state management
│   │   └── main.tsx          # Entrypoint React
│   ├── package.json          # Cấu hình Node.js dependencies
│   ├── vite.config.ts        # Cấu hình Vite dev server
│   └── tailwind.config.js    # Cấu hình Tailwind CSS
├── temp/                     # Tài liệu & kịch bản kiểm thử
└── README.md                 # Tài liệu hướng dẫn dự án
```

---

## 🚀 Hướng Dẫn Cài Đặt Và Chạy Ứng Dụng

### 1. Yêu Cầu Tiền Đề (Prerequisites)
- **Python:** phiên bản `>= 3.10`
- **Node.js:** phiên bản `>= 18.0` (kèm `npm`)

---

### 2. Cài Đặt & Chạy Backend (FastAPI)

1. Mở terminal và di chuyển vào thư mục `backend`:
   ```bash
   cd backend
   ```

2. Tạo và kích hoạt môi trường ảo (Virtual Environment):
   - **Windows:**
     ```powershell
     python -m venv venv
     .\venv\Scripts\activate
     ```
   - **Linux / macOS:**
     ```bash
     python3 -m venv venv
     source venv/bin/activate
     ```

3. Cài đặt các thư viện phụ thuộc:
   ```bash
   pip install fastapi uvicorn pycryptodome opencv-python numpy
   ```

4. Khởi chạy Uvicorn development server:
   ```bash
   python -m uvicorn app:app --reload --port 8000
   ```
   - API Server sẽ hoạt động tại: `http://localhost:8000`
   - Tài liệu API Swagger UI: `http://localhost:8000/docs`

---

### 3. Cài Đặt & Chạy Frontend (React + Vite)

1. Mở một cửa sổ terminal mới và di chuyển vào thư mục `frontend`:
   ```bash
   cd frontend
   ```

2. Cài đặt các Node modules:
   ```bash
   npm install
   ```

3. Khởi chạy ứng dụng Web ở chế độ Dev:
   ```bash
   npm run dev
   ```
   - Giao diện Web sẽ hoạt động tại: `http://localhost:5173`

---

## 📡 Chi Tiết RESTful API Endpoints

### 1. Embed Message: `POST /api/embed`
- **Mục đích:** Nhúng thông điệp mật vào ảnh bìa.
- **Form Data:**
  - `image` *(File, PNG/JPG)*: Ảnh bìa.
  - `secret_text` *(String)*: Thông điệp văn bản cần giấu.
  - `mode` *(String)*: `"improved"` (Nén Huffman + MLS) hoặc `"original"` (Không nén + MLS).
  - `secret_key` *(String, tùy chọn)*: Khóa người dùng nhập (nếu để trống hệ thống tự trích xuất khóa từ ảnh).
- **Response Format:**
  - Base64 Stego Image (`stego_image_base64`)
  - Kết quả chỉ số MSE & PSNR (`metrics`)
  - Phân tích Histogram & Image Weight của ảnh Cover và Stego (`image_analysis`)
  - Thông tin khóa & tỷ lệ dung lượng đã nhúng (`key_info`, `steganography`)

### 2. Extract Message: `POST /api/extract`
- **Mục đích:** Trích xuất và giải mã thông điệp từ ảnh Stego.
- **Form Data:**
  - `stego_image` *(File, PNG)*: Ảnh Stego chứa tin mật.
  - `cover_image` *(File, PNG/JPG, tùy chọn)*: Ảnh gốc để kiểm tra PSNR Guard.
  - `secret_key` *(String, tùy chọn)*: Khóa giải mã.
  - `psnr_threshold` *(Float, mặc định `35.0`)*: Ngưỡng PSNR tối thiểu cho phép giải mã.
- **Response Format:**
  - `secret_text`: Thông điệp gốc đã trích xuất.
  - `psnr_check`: Kết quả kiểm tra tính toàn vẹn của ảnh.

---

## 📈 Kết Quả Đánh Giá & Đo Lường

1. **Chất lượng hình ảnh (Visual Quality):**
   - Chỉ số **PSNR** trung bình đạt từ **$48\text{ dB}$ đến $55\text{ dB}$** (ngưỡng tiêu chuẩn chất lượng cao là $> 40\text{ dB}$), đảm bảo mắt thường không thể phân biệt sự khác nhau giữa ảnh Cover và ảnh Stego.
   - Sai số toàn phương trung bình **MSE** xấp xỉ $0.1 - 0.5$.

2. **Khả năng kháng đòn tấn công Histogram (Histogram Attack Resistance):**
   - Nhờ việc bảo lưu 50% Free Zone kết hợp chèn 25% Decoy Zone (mồi nhử) và phân tán Multi-segment, biểu đồ tần suất RGB của ảnh Stego gần như trùng khớp hoàn toàn với ảnh gốc.

---

## 👥 Đội Ngũ Thực Hiện

- **Môn học:** An toàn và Bảo mật thông tin (CT204) - Đại học Cần Thơ (CTU)
- **Đề tài:** Cài đặt và cải tiến hệ thống Giấu tin đa tầng (MLS) kết hợp Mã hóa lai (AES & Blowfish)
- **Thành viên 1:** Nguyễn Minh Truyền - Backend
- **Thành viên 2:** Quách Tuấn Khang - Frontend
