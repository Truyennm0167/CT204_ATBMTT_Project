import cv2
import hashlib
import numpy as np


def extract_key_from_image(image_path: str) -> bytes:
    """
    Trích xuất Khóa bí mật (Secret Key) từ ảnh với độ dài thay đổi theo kích thước ảnh.

    Độ dài khóa phụ thuộc vào kích thước ảnh (Mask Value):
      - Ảnh nhỏ  (< 256×256 px) → 16 bytes → AES-128
      - Ảnh vừa  (< 512×512 px) → 24 bytes → AES-192
      - Ảnh lớn  (≥ 512×512 px) → 32 bytes → AES-256

    Khóa dựa trên MSB (4 bit cao) của pixel nên không thay đổi sau LSB embedding.
    """
    img = cv2.imread(image_path)
    if img is None:
        raise FileNotFoundError(f"Không thể đọc được ảnh tại đường dẫn: {image_path}")

    height, width, channels = img.shape
    total_pixels = width * height

    # ── Tính Mask Value từ kích thước ảnh ─────────────────────────────────
    # Mask Value xác định độ dài khóa — thay đổi theo từng ảnh
    mask_value = (width * height * channels) % 256

    # ── Xác định độ dài khóa dựa trên kích thước ảnh ──────────────────────
    if total_pixels < 65_536:       # < 256×256
        key_length = 16             # AES-128
    elif total_pixels < 262_144:    # < 512×512
        key_length = 24             # AES-192
    else:                           # ≥ 512×512
        key_length = 32             # AES-256

    # ── Lấy mẫu pixel và che dấu bằng MSB mask (0xF0 = 11110000) ──────────
    # LSB Steganography chỉ sửa bit 0 — các bit 7..4 giữ nguyên tuyệt đối
    flat_img = img.flatten()
    sample_size = min(100, len(flat_img))
    msb_samples = flat_img[:sample_size] & 0xF0

    # ── Tổng hợp nguyên liệu khóa ─────────────────────────────────────────
    key_material = f"{width}x{height}x{channels}".encode("utf-8") + msb_samples.tobytes()

    # Salt từ mask_value để đảm bảo tính độc lập giữa các ảnh
    salt = bytes([mask_value] * 16)

    # ── Sinh khóa có độ dài thay đổi bằng PBKDF2-HMAC-SHA256 ──────────────
    derived_key = hashlib.pbkdf2_hmac(
        "sha256",
        key_material,
        salt,
        iterations=1000,
        dklen=key_length,
    )

    return derived_key


def get_key_info(image_path: str) -> dict:
    """Trả về thông tin khóa và mask value để gỡ lỗi / hiển thị."""
    img = cv2.imread(image_path)
    if img is None:
        raise FileNotFoundError(f"Không thể đọc được ảnh tại đường dẫn: {image_path}")

    height, width, channels = img.shape
    total_pixels = width * height
    mask_value = (width * height * channels) % 256

    if total_pixels < 65_536:
        key_length, aes_mode = 16, "AES-128"
    elif total_pixels < 262_144:
        key_length, aes_mode = 24, "AES-192"
    else:
        key_length, aes_mode = 32, "AES-256"

    return {
        "width": width,
        "height": height,
        "channels": channels,
        "total_pixels": total_pixels,
        "mask_value": mask_value,
        "key_length_bytes": key_length,
        "aes_mode": aes_mode,
    }