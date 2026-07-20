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

@app.post("/api/embed", summary="Nhúng tin mật vào ảnh (Encryption & Steganography)")
async def embed_message(
    image: UploadFile = File(..., description="Ảnh bìa (Cover Image) định dạng PNG/JPG"),
    secret_text: str = Form(..., description="Nội dung văn bản cần giấu")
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

        # 2. Chạy luồng Pipeline cốt lõi
        secret_key = extract_key_from_image(cover_path)
        
        coder = HuffmanCoder()
        compressed_data = coder.compress(secret_text)
        
        crypto_module = HybridCrypto(secret_key)
        encrypted_data = crypto_module.encrypt(compressed_data)
        
        stego_module = LSBSteganography(secret_key)
        stego_module.embed(cover_path, encrypted_data, stego_path)
        
        # 3. Tính toán chất lượng
        mse, psnr = calculate_psnr(cover_path, stego_path)
        
        # 4. Đọc ảnh Stego và chuyển thành Base64 để Frontend dễ hiển thị
        with open(stego_path, "rb") as f:
            stego_base64 = base64.b64encode(f.read()).decode('utf-8')
            
        # 5. Dọn dẹp file tạm
        os.remove(cover_path)
        os.remove(stego_path)
        
        return JSONResponse(content={
            "status": "success",
            "message": "Giấu tin thành công!",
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
    stego_image: UploadFile = File(..., description="Ảnh Stego định dạng PNG")
):
    """
    API nhận ảnh Stego, quét LSB, giải mã và giải nén để lấy lại văn bản gốc.
    """
    try:
        # 1. Lưu ảnh upload vào file tạm
        with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as temp_stego:
            temp_stego.write(await stego_image.read())
            stego_path = temp_stego.name

        # 2. Chạy luồng Pipeline giải mã
        extracted_key = extract_key_from_image(stego_path)
        
        extract_module = LSBSteganography(extracted_key)
        extracted_encrypted_data = extract_module.extract(stego_path)
        
        decrypt_module = HybridCrypto(extracted_key)
        decrypted_compressed_data = decrypt_module.decrypt(extracted_encrypted_data)
        
        decoder = HuffmanCoder()
        final_text = decoder.decompress(decrypted_compressed_data)
        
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