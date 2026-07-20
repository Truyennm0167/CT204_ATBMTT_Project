import cv2
import numpy as np

class LSBSteganography:
    def __init__(self, secret_key: bytes):
        # Lấy 4 byte đầu của khóa để làm hạt giống (seed) cho bộ sinh số ngẫu nhiên
        seed_int = int.from_bytes(secret_key[:4], byteorder='big')
        # Đưa hạt giống về khoảng (0, 1) cho hàm Logistic Map
        self.initial_x = (seed_int % 10000) / 10000.0
        if self.initial_x == 0:
            self.initial_x = 0.5

    def _generate_logistic_map_indices(self, length: int, available_size: int) -> np.ndarray:
        """Sinh chuỗi tọa độ ngẫu nhiên phân tán bằng Bản đồ Logistic"""
        r = 3.99 # Hệ số hỗn loạn
        x = self.initial_x
        seq = np.zeros(available_size)
        
        # Chạy logistic map
        for i in range(available_size):
            x = r * x * (1 - x)
            seq[i] = x
            
        # Sắp xếp để lấy vị trí index trộn lẫn (không trùng lặp)
        indices = np.argsort(seq)
        
        # Chỉ lấy đúng số lượng index cần thiết để giấu dữ liệu
        return indices[:length]

    def embed(self, image_path: str, payload: bytes, output_path: str):
        img = cv2.imread(image_path)
        if img is None:
            raise FileNotFoundError("Không tìm thấy ảnh bìa (Cover Image)")
            
        flat_img = img.flatten()
        
        # Chuyển payload (bytes) thành chuỗi bit
        bit_string = ''.join([f"{byte:08b}" for byte in payload])
        data_len = len(bit_string)
        
        # Chừa 32 pixel đầu tiên để cất giấu "Độ dài tin nhắn" (Size Header)
        # Giấu tuần tự 32 bit này ở đầu ảnh để khi giải mã biết đường dừng lại
        if data_len + 32 > len(flat_img):
            raise ValueError("Kích thước tin nhắn quá lớn so với sức chứa của ảnh!")
            
        # 1. Nhúng Header (Độ dài dữ liệu) vào 32 pixel đầu tiên
        len_bits = f"{data_len:032b}"
        for i in range(32):
            # Xóa LSB cũ (bit AND 0xFE) và gán bit mới
            flat_img[i] = (flat_img[i] & 0xFE) | int(len_bits[i])
            
        # 2. Nhúng Payload vào các pixel phân tán ngẫu nhiên
        available_pixels = len(flat_img) - 32
        random_indices = self._generate_logistic_map_indices(data_len, available_pixels)
        
        for bit_idx, pixel_idx in enumerate(random_indices):
            actual_idx = pixel_idx + 32 # Bỏ qua 32 pixel header
            flat_img[actual_idx] = (flat_img[actual_idx] & 0xFE) | int(bit_string[bit_idx])
            
        # Tạo ảnh Stego và lưu dưới định dạng lossless PNG
        stego_img = flat_img.reshape(img.shape)
        cv2.imwrite(output_path, stego_img)

    def extract(self, image_path: str) -> bytes:
        img = cv2.imread(image_path)
        if img is None:
            raise FileNotFoundError("Không tìm thấy ảnh Stego")
            
        flat_img = img.flatten()
        
        # 1. Trích xuất Header (Độ dài dữ liệu)
        len_bits = ""
        for i in range(32):
            len_bits += str(flat_img[i] & 1)
        data_len = int(len_bits, 2)
        
        if data_len <= 0 or data_len > len(flat_img) - 32:
            raise ValueError("Header độ dài không hợp lệ. Ảnh có thể không chứa dữ liệu hoặc đã bị hỏng.")

        # 2. Trích xuất Payload dựa trên tọa độ Logistic Map
        available_pixels = len(flat_img) - 32
        random_indices = self._generate_logistic_map_indices(data_len, available_pixels)
        
        extracted_bits = ""
        for pixel_idx in random_indices:
            actual_idx = pixel_idx + 32
            extracted_bits += str(flat_img[actual_idx] & 1)
            
        # Gom các bit lại thành bytearray
        extracted_bytes = bytearray()
        for i in range(0, len(extracted_bits), 8):
            byte_val = int(extracted_bits[i:i+8], 2)
            extracted_bytes.append(byte_val)
            
        return bytes(extracted_bytes)