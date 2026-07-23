import os
import cv2
import numpy as np
import math
from huffman import HuffmanCoder
from crypto import HybridCrypto
from image_key import extract_key_from_image
from steganography import LSBSteganography

def calculate_psnr(img1_path, img2_path):
    """Hàm tính toán chỉ số chất lượng ảnh MSE và PSNR"""
    img1 = cv2.imread(img1_path)
    img2 = cv2.imread(img2_path)
    
    mse = np.mean((img1.astype(np.float64) - img2.astype(np.float64)) ** 2)
    if mse == 0:
        return 0, float('inf') # Ảnh giống hệt nhau
    
    max_pixel = 255.0
    psnr = 20 * math.log10(max_pixel / math.sqrt(mse))
    return mse, psnr

def main():
    # --- THIẾT LẬP MÔI TRƯỜNG ---
    cover_image_path = "./data/cover_image/cover.jpg" # Cần chuẩn bị 1 ảnh bất kỳ đặt tên cover.jpg
    stego_image_path = "./data/stego_image/stego_output.png"
    
    if not os.path.exists(cover_image_path):
        print(f"[!] Lỗi: Hãy chuẩn bị một bức ảnh '{cover_image_path}' cùng thư mục để chạy test.")
        return

    # Văn bản cần giấu (Edge Case test có chứa kí tự tiếng Việt)
    secret_text = "Báo cáo Đồ án: Hệ thống Giấu tin Đa tầng MLS bảo mật chống tấn công Brute-Force cực kỳ hiệu quả! Đây là một ví dụ về văn bản tiếng Việt có dấu, bao gồm các ký tự đặc biệt: ă, â, ê, ô, ơ, ư, đ, và các dấu câu như !, ?, ., ,. Hệ thống này sử dụng kết hợp các kỹ thuật: Nén Huffman, Mã hóa Lai (Blowfish + AES), và Giấu tin LSB Cải tiến dựa trên Bản đồ Logistic. Đây là một minh chứng cho việc bảo vệ thông tin nhạy cảm trong môi trường số hiện nay. Dữ liệu được giấu trong ảnh mà không làm thay đổi đáng kể chất lượng hình ảnh, đảm bảo tính bảo mật và vô hình với mắt thường. Hệ thống cũng được thiết kế để chống lại các cuộc tấn công Brute-Force, nhờ vào việc sử dụng khóa bí mật được trích xuất từ thuộc tính của ảnh gốc, đảm bảo rằng chỉ những người có quyền truy cập mới có thể giải mã thông tin. Đây là một bước tiến quan trọng trong lĩnh vực bảo mật thông tin và giấu tin số. Đây là một ví dụ về cách mà các kỹ thuật mã hóa và giấu tin có thể được kết hợp để tạo ra một hệ thống bảo mật mạnh mẽ, đồng thời vẫn giữ được tính tiện dụng và hiệu quả trong việc truyền tải thông tin nhạy cảm."
    
    print("="*50)
    print(" BƯỚC 1: NHÚNG TIN MẬT VÀO ẢNH (SENDER)")
    print("="*50)
    
    # 1. Khởi tạo Khóa từ ảnh gốc
    print("[+] Đang trích xuất Khóa bí mật từ ảnh gốc...")
    secret_key = extract_key_from_image(cover_image_path)
    
    # 2. Nén Huffman
    print("[+] Đang nén văn bản bằng thuật toán Huffman...")
    coder = HuffmanCoder()
    compressed_data = coder.compress(secret_text)
    
    # 3. Mã hóa Lai (Blowfish + AES)
    print("[+] Đang mã hóa lai (Blowfish -> AES)...")
    crypto_module = HybridCrypto(secret_key)
    encrypted_data = crypto_module.encrypt(compressed_data)
    
    # 4. Giấu tin bằng Bản đồ Logistic
    print("[+] Đang nhúng mật mã vào ảnh bằng LSB Cải tiến...")
    stego_module = LSBSteganography(secret_key)
    stego_module.embed(cover_image_path, encrypted_data, stego_image_path)
    
    print(f"[v] Đã lưu ảnh Stego tại: {stego_image_path}")

    print("\n" + "="*50)
    print(" BƯỚC 2: RÚT TRÍCH VÀ GIẢI MÃ TIN (RECEIVER)")
    print("="*50)
    
    try:
        # Lấy lại khóa nhưng từ ảnh Stego (Chứng minh tính bất biến của khóa)
        print("[+] Đang trích xuất Khóa từ ảnh Stego...")
        extracted_key = extract_key_from_image(stego_image_path)
        
        # Trích xuất dữ liệu
        print("[+] Đang quét ảnh LSB để lấy chuỗi mật mã...")
        extract_module = LSBSteganography(extracted_key)
        extracted_encrypted_data = extract_module.extract(stego_image_path)
        
        # Giải mã lai
        print("[+] Đang giải mã AES -> Blowfish...")
        decrypt_module = HybridCrypto(extracted_key)
        decrypted_compressed_data = decrypt_module.decrypt(extracted_encrypted_data)
        
        # Giải nén Huffman
        print("[+] Đang giải nén văn bản...")
        decoder = HuffmanCoder()
        final_text = decoder.decompress(decrypted_compressed_data)
        
        print("\n>>> KẾT QUẢ GIẢI MÃ THÀNH CÔNG:")
        print(f"    '{final_text}'")
        
    except Exception as e:
        print(f"[x] QUÁ TRÌNH GIẢI MÃ THẤT BẠI: {e}")

    print("\n" + "="*50)
    print(" BƯỚC 3: KIỂM THỬ CHẤT LƯỢNG (EVALUATION)")
    print("="*50)
    
    mse, psnr = calculate_psnr(cover_image_path, stego_image_path)
    print(f"[-] Sai số bình phương trung bình (MSE) : {mse:.6f}")
    print(f"[-] Chỉ số chất lượng PSNR            : {psnr:.2f} dB")
    if psnr > 40:
        print("    => Kết luận: Hệ thống đạt tiêu chuẩn giấu tin an toàn, vô hình với mắt người!")

if __name__ == "__main__":
    main()