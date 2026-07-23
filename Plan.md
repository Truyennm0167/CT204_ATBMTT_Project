# **KẾ HOẠCH TRIỂN KHAI ĐỒ ÁN: AN TOÀN BẢO MẬT THÔNG TIN**

**Tên đề tài:** Cài đặt và cải tiến hệ thống Giấu tin đa tầng (MLS) kết hợp Mã hóa lai (AES & Blowfish)

**Tài liệu cơ sở:** *Image Steganography Using LSB and Hybrid Encryption Algorithms (2023)*

**Thời gian dự kiến:** 10 \- 12 tuần (Một học kỳ)

## **MÔI TRƯỜNG CÔNG NGHỆ (TECHNOLOGY STACK)**

- **Ngôn ngữ lập trình:** Python 3.x, TypeScript
- **Thư viện chuyên dụng:** PyCryptodome, OpenCV, NumPy
- **Nền tảng ứng dụng:** FastAPI (Backend RESTful API) + React + Vite (Frontend Web SPA)
- **UI Framework:** Tailwind CSS
- **Kiến trúc ứng dụng:** Mô hình Client-Server (Frontend React ↔ Backend FastAPI)

### Các chức năng chính của Web App

1. **Tab Embed (Giấu tin):** Tải ảnh Cover, nhập Mật thư, nhập Khóa bảo mật (tùy chọn) → Chọn chế độ (Gốc/Cải tiến) → Tải ảnh Stego thu được.
2. **Tab Extract (Trích xuất):** Tải ảnh Stego, nhập Khóa (tùy chọn) → Giải mã và hiển thị mật thư gốc.
3. **Tab Analytics (Phân tích):** So sánh biểu đồ Histogram RGB của ảnh Cover và Stego; Tính toán MSE, PSNR giữa hai ảnh; Hiển thị tỷ lệ nén (CR) từ kết quả giấu tin.

## **I. MỤC TIÊU ĐỒ ÁN (OBJECTIVES)**

1. **Nghiên cứu & Nắm vững lý thuyết:** Hiểu rõ cách thức hoạt động của AES, Blowfish và kỹ thuật giấu tin LSB.  
2. **Thực hành Cài đặt:** Tái hiện lại được thuật toán được mô tả trong bài báo khoa học.  
3. **Phát triển Cải tiến (Điểm cộng lớn):**  
   * Áp dụng thuật toán nén (Huffman) trước khi mã hóa để tối ưu không gian giấu tin.  
    * Trực quan hóa phần mềm dưới dạng Web App (React \+ FastAPI).  
4. **Đánh giá:** So sánh chất lượng ảnh (PSNR, MSE) và phân tích biểu đồ Histogram để chứng minh tính bảo mật.

## **II. PHÂN CÔNG VAI TRÒ (TEAM ROLES) \- *Dành cho nhóm 2 người***

* **Thành viên 1 (Team Leader & Core Dev):** Chịu trách nhiệm toàn bộ phần thuật toán lõi (Backend). Phụ trách module Mật mã học (thiết kế luồng AES, Blowfish, nén Huffman) và module Steganography (xử lý ảnh, trích xuất khóa từ ảnh, thuật toán nhúng/giải mã LSB). Đảm bảo ghép nối luồng dữ liệu hệ thống chạy ổn định.  
* **Thành viên 2 (Frontend Dev & QA/Documentation):** Chịu trách nhiệm phần giao diện, kiểm thử và tài liệu. Phụ trách xây dựng Web App (React + Vite + Tailwind CSS), vẽ biểu đồ trực quan (Canvas API), xử lý UX/UI. Đồng thời chạy các bài test đo lường (tính toán MSE/PSNR, thử nghiệm dữ liệu ảnh), viết báo cáo tổng kết (Word) và làm Slide thuyết trình (PowerPoint).

## **III. LỘ TRÌNH THỰC HIỆN CHI TIẾT (TIMELINE)**

### **GIAI ĐOẠN 1: Khởi tạo & Nghiên cứu nền tảng (Tuần 1 \- 2\)**

* **Mục tiêu:** Hiểu rõ yêu cầu, chốt hướng đi và nắm vững lý thuyết.  
* **Công việc cụ thể:**  
  * Tìm kiếm, thống nhất và chốt bài báo khoa học làm cơ sở (Đã hoàn thành).  
  * Phân tích bài báo: Đọc hiểu quy trình LSB, AES, Blowfish trong bài báo.  
  * Nghiên cứu thuật toán nén Huffman.  
  * Thiết lập môi trường code chung (Tạo Github Repo, cài đặt Python, các thư viện: OpenCV, NumPy, PyCryptodome, FastAPI, Uvicorn).

### **GIAI ĐOẠN 2: Thiết kế Kiến trúc Hệ thống (Tuần 3\)**

* **Mục tiêu:** Định hình luồng dữ liệu và thiết kế giao diện.  
* **Công việc cụ thể:**  
  * Vẽ sơ đồ khối luồng mã hóa/nhúng tin: Bản rõ \-\> Nén Huffman \-\> Blowfish \-\> AES \-\> LSB \-\> Ảnh Stego.  
  * Vẽ sơ đồ khối luồng trích xuất/giải mã.  
  * Thiết kế thuật toán lấy khóa (Key Generation) từ Mask Value của ảnh.  
  * Thiết kế Mockup (bản nháp) giao diện Web App (Figma hoặc vẽ tay).

### **GIAI ĐOẠN 3: Lập trình Cốt lõi \- Core Coding (Tuần 4 \- 6\)**

* **Mục tiêu:** Code hoàn chỉnh, kiểm thử và tối ưu hóa các thuật toán nền tảng (chạy độc lập trên Terminal/Console chưa cần UI). Giai đoạn này đóng vai trò quyết định sự thành bại của đồ án, đòi hỏi hai thành viên phải phối hợp chặt chẽ trong việc định dạng luồng dữ liệu (I/O) giữa các module.  
* **Công việc cụ thể:**  
  * **Module Nén (Huffman Compression):** Code hàm nén và giải nén Huffman để tối ưu dung lượng thông điệp trước khi nhúng. Cần xây dựng cây Huffman (Huffman Tree) dựa trên tần suất xuất hiện của các ký tự trong văn bản gốc. Thiết lập từ điển ánh xạ (Dictionary mapping) để chuyển đổi đoạn Text thành chuỗi bit nhị phân tối ưu nhất. Lưu ý xử lý logic đính kèm từ điển hoặc quy tắc phân giải cùng với dữ liệu nén để đảm bảo quá trình giải mã (lossless) sau này thực hiện thành công.  
  * **Module Mã hóa Lai (Hybrid Encryption \- Blowfish & AES):** Cài đặt hai lớp bảo mật cốt lõi. Ở lớp thứ nhất (Blowfish), thiết lập cơ chế S-Box động biến thiên dựa trên khóa bí mật để xáo trộn dữ liệu nén ban đầu. Ở lớp thứ hai (AES), tiếp nhận đầu ra của Blowfish và đi qua các bước SubBytes, ShiftRows, MixColumns, AddRoundKey để tạo chuỗi ciphertext cuối cùng. *Lưu ý quan trọng:* Cần kiểm soát chặt chẽ và thống nhất kiểu dữ liệu truyền vào/xuất ra (ví dụ: bytearray hoặc chuỗi nhị phân raw) giữa hai thuật toán để tránh mất mát dữ liệu hoặc lỗi giải mã ngược.  
  * **Module Xử lý ảnh & Trích xuất Khóa:** Chuẩn bị cover image và sinh khóa động. Sử dụng thư viện (như OpenCV, PIL hoặc NumPy) để đọc ảnh đầu vào và chuyển đổi thành ma trận điểm ảnh. Cài đặt thuật toán để trích xuất các thuộc tính đặc trưng của chính bức ảnh đó (ví dụ: mask value, kích thước ảnh, độ nhiễu màu) làm nền tảng sinh ra Khóa bí mật (Secret Key). Điều này đảm bảo mỗi một bức ảnh sẽ sở hữu một hệ thống khóa mã hóa hoàn toàn độc nhất, tăng cường an toàn chống lại tấn công Brute-force.  
  * **Module Steganography (LSB Cải tiến):** Thực hiện giấu chuỗi bit mật mã vào điểm ảnh. Viết hàm phân chia bức ảnh thành các block nhỏ để phân tán dữ liệu. Thay vì giấu tuần tự, tiến hành cài đặt một hàm sinh số giả ngẫu nhiên (Pseudo-Random Number Generator) hoặc Bản đồ Logistic (Logistic Map) kết hợp cùng Khóa bí mật để chọn ra các pixel ngẫu nhiên rải rác trên toàn bộ ảnh. Tại các pixel đã được chọn, thực hiện thao tác bitwise để thay thế các bit ít quan trọng nhất (LSB) của các kênh màu (R, G, B) bằng các bit của chuỗi mật mã. Xây dựng đồng thời hàm trích xuất ngược lại để quét và thu gom các bit này khi nhận được ảnh Stego.  
  * **Kiểm thử tích hợp & Ghép nối toàn bộ hệ thống:** Xây dựng một luồng Pipeline thực thi xuyên suốt trên console: Text gốc \-\> Nén Huffman \-\> Mã hóa Blowfish \-\> Mã hóa AES \-\> Nhúng LSB \-\> Xuất ảnh Stego và một luồng đảo ngược tương tự cho quá trình rút trích tin nhắn. Chạy thử nghiệm cẩn thận với nhiều kịch bản biên (edge cases) như: đoạn văn bản cực ngắn, đoạn văn bản dài vượt dung lượng pixel của ảnh, để xác minh các thông báo lỗi và đảm bảo chu trình chạy vòng tròn (Text \-\> Ảnh \-\> Text) không làm sai lệch bất kỳ ký tự nào.

### **GIAI ĐOẠN 4: Phát triển Web App & Trực quan hóa (Tuần 7 \- 8\)**

* **Mục tiêu:** Chuyển đổi mã nguồn thuật toán khô khan đang chạy trên console thành một ứng dụng web trực quan, có tính tương tác cao và thân thiện với người dùng cuối. Việc xây dựng một giao diện chỉn chu không chỉ giúp kiểm thử hệ thống dễ dàng hơn mà còn chứng minh tính ứng dụng thực tế của đồ án, giúp người dùng (hoặc hội đồng chấm thi) trực tiếp trải nghiệm quá trình mã hóa/giải mã phức tạp một cách đơn giản, mượt mà mà không cần thao tác với dòng lệnh.  
* **Công việc cụ thể:**  
  * **Dựng khung kiến trúc giao diện (UI Framework):** Sử dụng React kết hợp TypeScript và Tailwind CSS xây dựng giao diện Web App. Kiến trúc ứng dụng theo mô hình Client-Server: Frontend (React + Vite) giao tiếp với Backend API (FastAPI) qua RESTful API. Giao diện chia thành 3 tab chức năng: "Giấu tin" (Embed), "Trích tin" (Extract), và "Phân tích" (Analytics).
  * **Xử lý tính năng Upload/Download ảnh mượt mà:** Tích hợp khu vực kéo-thả (Drag-and-Drop zone) tiện lợi để tải ảnh gốc (Cover Image) hoặc ảnh đã mang mã độc/tin mật (Stego Image) lên hệ thống. Đảm bảo ứng dụng có ràng buộc kiểm tra định dạng, chỉ hỗ trợ các chuẩn ảnh không nén suy hao (lossless như PNG, BMP, TIFF) nhằm tránh việc nén JPEG phá hủy cấu trúc LSB. Cung cấp nút "Tải xuống" (Download) nổi bật để người dùng lưu ảnh Stego về máy với tên file được hệ thống tự động sinh ra kèm thời gian để dễ quản lý.  
  * **Tích hợp API và kết nối với Module Core (Backend):** Ghép nối các hàm AES, Blowfish, Huffman và LSB từ Giai đoạn 3 vào các luồng sự kiện trên giao diện. Xử lý tốt việc quản lý trạng thái (session state) để lưu trữ khóa bí mật tạm thời hoặc dữ liệu ảnh đang xử lý. Bổ sung các hiệu ứng phản hồi UX như thanh tiến trình (Progress Bar) hoặc biểu tượng chờ (Spinner) thông báo "Đang xử lý mã hóa..." trong lúc hệ thống đang chạy các phép toán nặng, tránh việc giao diện web bị đơ. Đồng thời, thiết lập cơ chế bắt lỗi (Try-Catch) để hiển thị cảnh báo (Toast/Alert) bằng tiếng Việt khi người dùng nhập sai mật khẩu giải mã hoặc tin nhắn đầu vào vượt quá sức chứa của ảnh.  
  * **Đo lường và hiển thị các chỉ số chất lượng (MSE, PSNR):** Viết hàm tính toán tức thời hai chỉ số quan trọng này ngay sau khi quá trình nhúng tin kết thúc. Trình bày MSE (Sai số toàn phương trung bình) và PSNR (Tỷ số tín hiệu cực đại trên nhiễu) dưới dạng các Thẻ thông số (Metric Cards) đẹp mắt trên màn hình. Sử dụng màu sắc để điều hướng sự chú ý (ví dụ: chỉ số PSNR \> 40dB được in màu xanh lá để khẳng định chất lượng ảnh Stego đạt độ an toàn cao, khó bị phát hiện).  
  * **Trực quan hóa biểu đồ Histogram RGB tương tác:** Ứng dụng HTML Canvas API để vẽ biểu đồ phân phối tần suất của 3 kênh màu (Đỏ, Xanh lá, Xanh dương). Bố trí hai biểu đồ Histogram của ảnh Cover và ảnh Stego nằm cạnh nhau với màu sắc phân biệt rõ ràng. Khối lượng công việc này có ý nghĩa cực kỳ quan trọng: nó minh chứng trực quan trên giao diện rằng sự thay đổi pixel do LSB gây ra là vô cùng vi tế, phân phối màu sắc hầu như không bị dịch chuyển, từ đó bảo vệ hệ thống trước các đòn tấn công bằng mắt thường (Visual Attacks).

### **GIAI ĐOẠN 5: Kiểm thử & Đánh giá (Tuần 9\)**

* **Mục tiêu:** Chứng minh hệ thống hoạt động đúng như bài báo khoa học hoặc tốt hơn.  
* **Công việc cụ thể:**  
  * Thu thập các ảnh chuẩn dùng trong nghiên cứu (Lenna, Baboon, House...).  
  * Chạy test với nhiều độ dài thông điệp khác nhau (Văn bản ngắn, văn bản dài).  
  * Ghi nhận lại bảng số liệu (Kích thước tin, MSE, PSNR, Thời gian mã hóa).  
  * Test bảo mật: Thử thay đổi 1 pixel trên ảnh Stego xem hệ thống có báo lỗi (không giải mã được) hay không để chứng minh tính toàn vẹn (Integrity check).

### **GIAI ĐOẠN 6: Đóng gói, Viết Báo cáo & Thuyết trình (Tuần 10 \- 11\)**

* **Mục tiêu:** Hoàn thiện hồ sơ đồ án.  
* **Công việc cụ thể:**  
  * Viết báo cáo (Word) theo đúng format của trường đại học (Mở đầu, Cơ sở lý thuyết, Đề xuất cải tiến, Thực nghiệm, Kết luận).  
  * Thiết kế Slide PowerPoint (Sử dụng lại sườn nội dung Slide đã soạn).  
  * Quay 1 video demo phần mềm dài 3-5 phút phòng trường hợp khi bảo vệ web bị lỗi.  
  * Họp nhóm, diễn tập thuyết trình và chuẩn bị các câu hỏi phản biện (Q\&A) từ giảng viên.

## **IV. QUẢN LÝ RỦI RO (RISK MANAGEMENT)**

| Rủi ro tiềm ẩn | Mức độ | Giải pháp phòng ngừa |
| :---- | :---- | :---- |
| Tràn dữ liệu (Tin nhắn quá lớn so với ảnh) | Cao | Thêm thông báo báo lỗi ở giao diện nếu tính toán số lượng bit cần giấu vượt quá số pixel có thể thay thế của ảnh. |
| Ghép nối các thuật toán bị lỗi định dạng (Byte/String/Bit) | Cao | Thống nhất quy chuẩn dữ liệu giữa các bạn code. Đầu ra của hàm này phải khớp định dạng với đầu vào của hàm kia. |
| Giảng viên hỏi xoáy về toán học của AES/Blowfish | Trung bình | Chia nhau ôn kỹ phần lý thuyết cốt lõi (S-Box, Key Expansion) đã soạn thảo. |

**Chúc nhóm bạn hoàn thành xuất sắc đồ án\!**