import cv2
import hashlib
import numpy as np

def extract_key_from_image(image_path: str) -> bytes:
    """
    Trích xuất Khóa bí mật (Secret Key) độc nhất dựa trên thuộc tính của ảnh.
    Khóa này không thay đổi kể cả sau khi các bit LSB của ảnh bị thay thế.
    """
    img = cv2.imread(image_path)
    if img is None:
        raise FileNotFoundError(f"Không thể đọc được ảnh tại đường dẫn: {image_path}")
    
    height, width, channels = img.shape
    
    # Làm phẳng ảnh để dễ lấy pixel
    flat_img = img.flatten()
    
    # Lấy 100 giá trị pixel đầu tiên làm mẫu (Sample)
    sample_size = min(100, len(flat_img))
    
    # Masking: Lấy 4 bit cao (MSB) của pixel (11110000 trong nhị phân là 0xF0)
    # LSB Steganography chỉ sửa các bit cuối, nên MSB giữ nguyên tuyệt đối!
    msb_samples = flat_img[:sample_size] & 0xF0
    
    # Tổng hợp thuộc tính để băm (Hash)
    hasher = hashlib.sha256()
    hasher.update(f"{width}x{height}x{channels}".encode('utf-8'))
    hasher.update(msb_samples.tobytes())
    
    # Trả về 32 byte (256-bit) an toàn làm Secret Key
    return hasher.digest()