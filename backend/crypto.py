from Crypto.Cipher import AES, Blowfish
from Crypto.Util.Padding import pad, unpad
from Crypto.Random import get_random_bytes
import hashlib

class HybridCrypto:
    def __init__(self, secret_key: bytes):
        # Tạo khóa 32 bytes (256-bit) cho AES và Blowfish thông qua SHA-256
        self.master_key = hashlib.sha256(secret_key).digest()
        
    def encrypt(self, data: bytes) -> bytes:
        # Lớp 1: Mã hóa Blowfish
        # Blowfish cho phép khóa tối đa 56 bytes, ta dùng 32 bytes của master_key
        iv_bf = get_random_bytes(8)
        cipher_bf = Blowfish.new(self.master_key, Blowfish.MODE_CBC, iv_bf)
        bf_ciphertext = cipher_bf.encrypt(pad(data, Blowfish.block_size))
        
        # Lớp 2: Mã hóa AES
        iv_aes = get_random_bytes(16)
        cipher_aes = AES.new(self.master_key, AES.MODE_CBC, iv_aes)
        aes_ciphertext = cipher_aes.encrypt(pad(bf_ciphertext, AES.block_size))
        
        # Gộp các Vector Khởi tạo (IV) vào đầu chuỗi mật mã để dùng cho giải mã
        # Cấu trúc: [16 byte IV_AES] + [8 byte IV_BF] + [AES Ciphertext]
        return iv_aes + iv_bf + aes_ciphertext

    def decrypt(self, encrypted_data: bytes) -> bytes:
        try:
            # Tách các IV ra khỏi chuỗi
            iv_aes = encrypted_data[:16]
            iv_bf = encrypted_data[16:24]
            ciphertext = encrypted_data[24:]
            
            # Giải mã Lớp 2: AES
            cipher_aes = AES.new(self.master_key, AES.MODE_CBC, iv_aes)
            bf_ciphertext = unpad(cipher_aes.decrypt(ciphertext), AES.block_size)
            
            # Giải mã Lớp 1: Blowfish
            cipher_bf = Blowfish.new(self.master_key, Blowfish.MODE_CBC, iv_bf)
            original_data = unpad(cipher_bf.decrypt(bf_ciphertext), Blowfish.block_size)
            
            return original_data
        except Exception as e:
            raise ValueError("Giải mã thất bại! Dữ liệu bị hỏng hoặc Khóa không khớp.") from e