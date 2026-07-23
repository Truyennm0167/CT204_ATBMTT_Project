import os
import cv2
import numpy as np
import math
import tempfile
import base64
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

# Import các module cốt lõi đã viết ở Giai đoạn 3
from huffman import HuffmanCoder
from crypto import HybridCrypto
from image_key import extract_key_from_image
from steganography import LSBSteganography

app = FastAPI(
    title="MLS Steganography API",
    description="API cho hệ thống Giấu tin đa tầng (Blowfish + AES + LSB + Huffman)",
    version="1.0.0"
)

# Cấu hình CORS để Frontend (React/Vue/Streamlit) ở port khác có thể gọi API được
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Trong thực tế nên để domain cụ thể ví dụ: ["http://localhost:3000"]
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def calculate_psnr(img1_path, img2_path):
    img1 = cv2.imread(img1_path)
    img2 = cv2.imread(img2_path)
    mse = np.mean((img1.astype(np.float64) - img2.astype(np.float64)) ** 2)
    if mse == 0:
        return 0, float('inf')
    max_pixel = 255.0
    psnr = 20 * math.log10(max_pixel / math.sqrt(mse))
    return mse, psnr


def _build_payload_with_compression_flag(secret_text: str) -> tuple[bytes, bool, int, int]:
    """Build payload bytes and decide whether Huffman should be used."""
    secret_bytes = secret_text.encode("utf-8")
    raw_size = len(secret_bytes)

    coder = HuffmanCoder()
    compressed_data = coder.compress(secret_text)
    compressed_size = len(compressed_data)

    if compressed_size < raw_size:
        return b"\x01" + compressed_data, True, raw_size, compressed_size

    return b"\x00" + secret_bytes, False, raw_size, compressed_size

@app.post("/api/embed", summary="Nhúng tin mật vào ảnh (Encryption & Steganography)")
async def embed_message(
    image: UploadFile = File(..., description="Ảnh bìa (Cover Image) định dạng PNG/JPG"),
    secret_text: str = Form(..., description="Nội dung văn bản cần giấu"),
    mode: str = Form("improved", description="Chế độ: 'improved' (có Huffman) hoặc 'original' (không Huffman)"),
    secret_key: str = Form(None, description="Khóa bảo mật (tùy chọn, để trống sẽ tự sinh từ ảnh)")
):
    """
    API nhận ảnh và văn bản, thực hiện nén, mã hóa lai và nhúng LSB.
    Trả về ảnh Stego (Base64) và các chỉ số đo lường (MSE, PSNR).
    """
    try:
        # 1. Lưu ảnh upload vào file tạm
        with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as temp_cover:
            temp_cover.write(await image.read())
            cover_path = temp_cover.name
            
        stego_path = cover_path.replace(".png", "_stego.png")

        # 2. Xác định khóa bảo mật
        if secret_key:
            key_bytes = secret_key.encode("utf-8")
            if len(key_bytes) < 4:
                raise ValueError("Khóa bảo mật phải có ít nhất 4 ký tự!")
        else:
            key_bytes = extract_key_from_image(cover_path)

        # 3. Xây dựng payload theo chế độ
        if mode == "original":
            secret_bytes = secret_text.encode("utf-8")
            payload_data = b"\x00" + secret_bytes
            used_huffman = False
            raw_size = len(secret_bytes)
            compressed_size = raw_size
        else:
            payload_data, used_huffman, raw_size, compressed_size = _build_payload_with_compression_flag(secret_text)

        crypto_module = HybridCrypto(key_bytes)
        encrypted_data = crypto_module.encrypt(payload_data)

        stego_module = LSBSteganography(key_bytes)
        stego_module.embed(cover_path, encrypted_data, stego_path)

        # 4. Tính toán chất lượng
        mse, psnr = calculate_psnr(cover_path, stego_path)

        # 5. Đọc ảnh Stego và chuyển thành Base64
        with open(stego_path, "rb") as f:
            stego_base64 = base64.b64encode(f.read()).decode('utf-8')

        # 6. Dọn dẹp file tạm
        os.remove(cover_path)
        os.remove(stego_path)

        return JSONResponse(content={
            "status": "success",
            "message": "Giấu tin thành công!",
            "mode": mode,
            "key_derived": not bool(secret_key),
            "compression": {
                "used_huffman": used_huffman,
                "raw_bytes": raw_size,
                "payload_bytes": compressed_size
            },
            "metrics": {
                "mse": round(mse, 6),
                "psnr": round(psnr, 2)
            },
            "stego_image_base64": f"data:image/png;base64,{stego_base64}"
        })
        
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi hệ thống: {str(e)}")

@app.post("/api/extract", summary="Rút trích và giải mã tin mật (Extraction & Decryption)")
async def extract_message(
    stego_image: UploadFile = File(..., description="Ảnh Stego định dạng PNG"),
    secret_key: str = Form(None, description="Khóa bảo mật (tùy chọn, để trống sẽ tự sinh từ ảnh)")
):
    """
    API nhận ảnh Stego, quét LSB, giải mã và giải nén để lấy lại văn bản gốc.
    """
    try:
        # 1. Lưu ảnh upload vào file tạm
        with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as temp_stego:
            temp_stego.write(await stego_image.read())
            stego_path = temp_stego.name

        # 2. Xác định khóa bảo mật
        if secret_key:
            key_bytes = secret_key.encode("utf-8")
            if len(key_bytes) < 4:
                raise ValueError("Khóa bảo mật phải có ít nhất 4 ký tự!")
        else:
            key_bytes = extract_key_from_image(stego_path)

        # 3. Chạy luồng Pipeline giải mã
        extract_module = LSBSteganography(key_bytes)
        extracted_encrypted_data = extract_module.extract(stego_path)

        decrypt_module = HybridCrypto(key_bytes)
        decrypted_payload = decrypt_module.decrypt(extracted_encrypted_data)

        if not decrypted_payload:
            raise ValueError("Dữ liệu giải mã trống.")

        compression_flag = decrypted_payload[0]
        message_data = decrypted_payload[1:]

        if compression_flag == 1:
            decoder = HuffmanCoder()
            final_text = decoder.decompress(message_data)
        else:
            final_text = message_data.decode("utf-8")
        
        # 3. Dọn dẹp file tạm
        os.remove(stego_path)
        
        return JSONResponse(content={
            "status": "success",
            "message": "Giải mã thành công!",
            "secret_text": final_text
        })
        
    except ValueError as ve:
        raise HTTPException(status_code=400, detail="Không tìm thấy dữ liệu mật hoặc ảnh đã bị chỉnh sửa.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi hệ thống: {str(e)}")