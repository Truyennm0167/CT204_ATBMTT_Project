import hashlib

from Crypto.Cipher import AES, Blowfish
from Crypto.Random import get_random_bytes
from Crypto.Util.Padding import pad, unpad


class HybridCrypto:
    """
    Mã hóa lai hai lớp: Blowfish (CBC) → AES (CBC).

    Độ dài khóa AES thay đổi dựa trên độ dài secret_key đầu vào:
      - secret_key ≤ 16 bytes → AES-128 (16-byte key)
      - secret_key ≤ 24 bytes → AES-192 (24-byte key)
      - secret_key >  24 bytes → AES-256 (32-byte key)

    Khi kết hợp với image_key.py (16/24/32 bytes theo kích thước ảnh),
    độ dài khóa mã hóa sẽ tự động thay đổi theo từng ảnh.

    Cấu trúc ciphertext:
      [1 byte: key_indicator] + [16 byte: IV_AES] + [8 byte: IV_BF] + [AES ciphertext]
    """

    # Ánh xạ độ dài khóa AES → key_indicator (lưu trong ciphertext)
    _KEY_INDICATOR = {16: 0, 24: 1, 32: 2}

    def __init__(self, secret_key: bytes):
        key_len = len(secret_key)

        # ── Xác định kích thước khóa AES theo độ dài đầu vào ───────────────
        if key_len <= 16:
            aes_key_size = 16   # AES-128
        elif key_len <= 24:
            aes_key_size = 24   # AES-192
        else:
            aes_key_size = 32   # AES-256

        # ── Sinh khóa AES (kích thước biến đổi) bằng PBKDF2 ────────────────
        self.aes_key = hashlib.pbkdf2_hmac(
            "sha256", secret_key, b"aes_layer_salt", iterations=1000, dklen=aes_key_size
        )

        # ── Sinh khóa Blowfish bằng PBKDF2 (4–56 bytes) ─────────────────────
        # Độ dài Blowfish key cũng tỷ lệ theo input key (giới hạn 4–56 bytes)
        bf_key_size = max(4, min(key_len, 56))
        self.bf_key = hashlib.pbkdf2_hmac(
            "sha256", secret_key, b"bf_layer_salt", iterations=1000, dklen=bf_key_size
        )

    def encrypt(self, data: bytes) -> bytes:
        """Mã hóa: Blowfish CBC → AES CBC. Trả về ciphertext kèm IVs và key_indicator."""
        # ── Lớp 1: Mã hóa Blowfish (CBC) ─────────────────────────────────
        iv_bf = get_random_bytes(8)
        cipher_bf = Blowfish.new(self.bf_key, Blowfish.MODE_CBC, iv_bf)
        bf_ciphertext = cipher_bf.encrypt(pad(data, Blowfish.block_size))

        # ── Lớp 2: Mã hóa AES (CBC) ──────────────────────────────────────
        iv_aes = get_random_bytes(16)
        cipher_aes = AES.new(self.aes_key, AES.MODE_CBC, iv_aes)
        aes_ciphertext = cipher_aes.encrypt(pad(bf_ciphertext, AES.block_size))

        # ── Đóng gói: [key_indicator(1)] + [IV_AES(16)] + [IV_BF(8)] + [ciphertext] ─
        key_indicator = bytes([self._KEY_INDICATOR[len(self.aes_key)]])
        return key_indicator + iv_aes + iv_bf + aes_ciphertext

    def decrypt(self, encrypted_data: bytes) -> bytes:
        """Giải mã: AES CBC → Blowfish CBC. Kỳ vọng format từ encrypt()."""
        try:
            if len(encrypted_data) < 25:
                raise ValueError("Dữ liệu mã hóa quá ngắn.")

            # ── Tách các thành phần ──────────────────────────────────────
            # Byte 0: key_indicator (bỏ qua — key đã biết từ self.aes_key)
            iv_aes     = encrypted_data[1:17]
            iv_bf      = encrypted_data[17:25]
            ciphertext = encrypted_data[25:]

            # ── Giải mã Lớp 2: AES ──────────────────────────────────────
            cipher_aes = AES.new(self.aes_key, AES.MODE_CBC, iv_aes)
            bf_ciphertext = unpad(cipher_aes.decrypt(ciphertext), AES.block_size)

            # ── Giải mã Lớp 1: Blowfish ──────────────────────────────────
            cipher_bf = Blowfish.new(self.bf_key, Blowfish.MODE_CBC, iv_bf)
            original_data = unpad(cipher_bf.decrypt(bf_ciphertext), Blowfish.block_size)

            return original_data

        except Exception as e:
            raise ValueError(
                "Giải mã thất bại! Dữ liệu bị hỏng hoặc Khóa không khớp."
            ) from e