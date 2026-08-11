import math
import os
import tempfile
import time
from typing import Optional

import base64
import cv2
import numpy as np
from Crypto.Cipher import AES, Blowfish
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

# Import các module cốt lõi
from crypto import HybridCrypto
from huffman import HuffmanCoder
from image_key import extract_key_from_image, get_key_info
from steganography import LSBSteganography

app = FastAPI(
    title="MLS Steganography API",
    description=(
        "API cho hệ thống Giấu tin đa tầng "
        "(Blowfish + AES biến độ dài + LSB phân vùng 50/25/25 + Huffman)"
    ),
    version="2.0.0",
)

# Cấu hình CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Ngưỡng PSNR tối thiểu cho phép giải mã ────────────────────────────────
# LSB steganography chuẩn cho PSNR ≈ 48–55 dB.
# Nếu ảnh bị nén (JPEG) hoặc chỉnh sửa thêm, PSNR sẽ giảm xuống < 35 dB.
PSNR_MIN_THRESHOLD = 35.0


# ════════════════════════════════════════════════════════════════════════════
# Helper functions
# ════════════════════════════════════════════════════════════════════════════

def calculate_psnr(img1_path: str, img2_path: str) -> tuple[float, float]:
    """Tính MSE và PSNR giữa hai ảnh."""
    img1 = cv2.imread(img1_path)
    img2 = cv2.imread(img2_path)
    if img1 is None or img2 is None:
        raise FileNotFoundError("Không thể đọc ảnh để tính PSNR.")
    if img1.shape != img2.shape:
        raise ValueError("Kích thước ảnh không khớp khi tính PSNR.")
    mse = np.mean((img1.astype(np.float64) - img2.astype(np.float64)) ** 2)
    if mse == 0:
        return 0.0, float("inf")
    psnr = 20 * math.log10(255.0 / math.sqrt(mse))
    return float(mse), float(psnr)


def calculate_histogram(img_path: str) -> dict:
    """
    Tính histogram cho từng kênh màu (B, G, R).
    Trả về entropy và mean của mỗi kênh thay vì 256 giá trị đầy đủ
    để giữ response nhỏ gọn.
    """
    img = cv2.imread(img_path)
    if img is None:
        return {}

    result = {}
    channel_names = ["blue", "green", "red"]
    for i, name in enumerate(channel_names):
        hist = cv2.calcHist([img], [i], None, [256], [0, 256]).flatten()
        total = hist.sum()
        probs = hist / total if total > 0 else hist
        probs_nonzero = probs[probs > 0]
        entropy = float(-np.sum(probs_nonzero * np.log2(probs_nonzero)))
        result[name] = {
            "mean": round(float(np.average(np.arange(256), weights=probs)), 4),
            "entropy": round(entropy, 6),
            "peak_bin": int(np.argmax(hist)),
        }
    return result


def calculate_image_weight(img_path: str) -> dict:
    """
    Tính 'trọng số' ảnh: mean intensity, tổng pixel values và entropy tổng thể.
    Dùng để xác minh tính toàn vẹn và bảo mật của ảnh stego.
    """
    img = cv2.imread(img_path)
    if img is None:
        return {}

    flat = img.flatten().astype(np.float64)
    pixel_counts = np.bincount(img.flatten().astype(np.uint8), minlength=256)
    probs = pixel_counts / flat.size
    probs_nz = probs[probs > 0]
    entropy = float(-np.sum(probs_nz * np.log2(probs_nz)))

    return {
        "mean_intensity": round(float(np.mean(flat)), 4),
        "total_weight": round(float(np.sum(flat)), 2),
        "entropy": round(entropy, 6),
    }


def _build_payload_with_compression_flag(secret_text: str) -> tuple[bytes, bool, int, int]:
    """Nén bằng Huffman (nếu có lợi) và thêm flag byte."""
    secret_bytes = secret_text.encode("utf-8")
    raw_size = len(secret_bytes)

    coder = HuffmanCoder()
    compressed_data = coder.compress(secret_text)
    compressed_size = len(compressed_data)

    if compressed_size < raw_size:
        return b"\x01" + compressed_data, True, raw_size, compressed_size
    return b"\x00" + secret_bytes, False, raw_size, raw_size


def _pkcs7_padded_len(data_len: int, block_size: int) -> int:
    """Độ dài sau PKCS#7 (kể cả trường hợp data_len chia hết block)."""
    pad_len = block_size - (data_len % block_size)
    if pad_len == 0:
        pad_len = block_size
    return data_len + pad_len


def _encrypted_len_from_raw_message_bytes(raw_message_len: int) -> int:
    """
    Độ dài ciphertext cuối cùng từ số byte thông điệp gốc (UTF-8),
    theo pipeline thực tế:
      payload = [1 flag byte] + message
      Blowfish-CBC + PKCS#7
      AES-CBC      + PKCS#7
      final = [1 key_indicator] + [16 IV_AES] + [8 IV_BF] + AES ciphertext
    """
    payload_len = 1 + raw_message_len
    bf_len = _pkcs7_padded_len(payload_len, Blowfish.block_size)
    aes_len = _pkcs7_padded_len(bf_len, AES.block_size)
    return 1 + 16 + 8 + aes_len


def _max_embeddable_payload_bytes(secret_zone_pixels: int) -> int:
    """
    Số byte THÔNG ĐIỆP tối đa giấu được trong Secret Zone sau khi qua
    toàn bộ pipeline: flag byte (1) + mã hóa Blowfish CBC → AES CBC.

    Cấu trúc ciphertext từ HybridCrypto.encrypt():
      [1 key_indicator] + [16 IV_AES] + [8 IV_BF] + [AES ciphertext]

    Kích thước thật của payload mã hóa lớn hơn dữ liệu gốc do padding
    và IV, nên sức chứa byte thô = secret_zone_pixels // 8 là SAI (quá lạc quan).
    """
    max_bits = secret_zone_pixels
    lo, hi = 0, secret_zone_pixels // 8
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if _encrypted_len_from_raw_message_bytes(mid) * 8 <= max_bits:
            lo = mid
        else:
            hi = mid - 1
    return lo


def _compute_capacity(image: np.ndarray) -> dict:
    """
    Tính sức chứa giấu tin tối đa cho ảnh cover.

    Layout pixel (sau 32 byte header):
      - Secret Zone 25% → nơi giấu tin mật
      - Decoy  Zone 25% → nơi giấu decoy data
      - Free   Zone 50% → giữ nguyên

    Mỗi vị trí trong flat array chứa 1 bit LSB.
    max_payload_bytes là số byte thông điệp thực tế giấu được
    (đã trừ flag byte + overhead mã hóa Blowfish/AES).
    """
    flat_img     = image.flatten().astype(np.int32)
    total_pixels = len(flat_img)
    height, width, channels = image.shape
    available = max(0, total_pixels - 32)
    secret_zone_pixels = available // 4
    decoy_zone_pixels = available // 4
    max_payload_bytes = _max_embeddable_payload_bytes(secret_zone_pixels)
    return {
        "width": width,
        "height": height,
        "channels": channels,
        "total_pixels": total_pixels,
        "header_bytes": 32,
        "secret_zone_pixels": secret_zone_pixels,
        "decoy_zone_pixels": decoy_zone_pixels,
        "max_payload_bytes": max_payload_bytes,
    }


def _build_zone_overlay(
    height: int,
    width: int,
    channels: int,
    header_indices,
    secret_indices,
    decoy_indices,
    target_max_side: int = 1000,
) -> Optional[str]:
    """
    Tạo ảnh RGBA overlay thể hiện vị trí các vùng đã giấu tin:
      - Header  : màu Xanh dương (vùng đầu 32 byte)
      - Secret  : màu Vàng (phân tán theo Multi-segment trong Secret Zone 25%)
      - Decoy   : màu Đỏ   (Decoy Zone 25%)
      - Free    : trong suốt (Free Zone 50%)

    Header được gán nhãn ưu tiên cao nhất (4) để không bị Secret/Decoy
    che mất tại các pixel dùng chung giữa các vùng.

    Returns: data URL PNG đã được scale nhỏ để giữ dung lượng phản hồi hợp lý.
    """
    total_pixels = height * width * channels
    labels = np.zeros(total_pixels, dtype=np.uint8)
    labels[header_indices] = 4   # Header — ưu tiên cao nhất
    labels[secret_indices] = 2
    labels[decoy_indices] = 3

    per_pixel = labels.reshape(height, width, channels).max(axis=2)

    scale = target_max_side / max(width, height)
    if scale < 1.0:
        per_pixel = cv2.resize(
            per_pixel,
            (max(1, int(width * scale)), max(1, int(height * scale))),
            interpolation=cv2.INTER_NEAREST,
        )

    h, w = per_pixel.shape
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[per_pixel == 4] = (0, 128, 255, 255)    # Header — xanh dương  #0080ff
    rgba[per_pixel == 2] = (250, 204, 21, 255)   # Secret — vàng         #facc15
    rgba[per_pixel == 3] = (255, 30, 30, 255)    # Decoy  — đỏ           #ff1e1e

    # cv2.imencode/imwrite nhận mảng theo thứ tự BGRA, nhưng `rgba` được xây
    # theo thứ tự RGBA → phải chuyển đổi trước khi encode, nếu không các màu
    # sẽ bị đổi (đỏ ↔ xanh dương) khi hiển thị.
    bgra = cv2.cvtColor(rgba, cv2.COLOR_RGBA2BGRA)
    ok, buf = cv2.imencode(".png", bgra)
    if not ok:
        return None
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode("utf-8")


# ════════════════════════════════════════════════════════════════════════════
# Endpoints
# ════════════════════════════════════════════════════════════════════════════

@app.post("/api/capacity", summary="Kiểm tra sức chứa giấu tin tối đa của ảnh cover")
async def check_capacity(
    image: UploadFile = File(..., description="Ảnh bìa (Cover Image) PNG/JPG"),
):
    """
    Trả về số byte tối đa có thể giấu trên ảnh cover
    dựa trên phân vùng Secret Zone 25%.
    """
    cover_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as tf:
            tf.write(await image.read())
            cover_path = tf.name

        img = cv2.imread(cover_path)
        if img is None:
            raise HTTPException(status_code=400, detail="Không đọc được ảnh cover.")

        height, width, channels = img.shape
        capacity = _compute_capacity(img)
        key_info = get_key_info(cover_path)

        return JSONResponse(content={
            "status": "success",
            "capacity": capacity,
            "key_info": {
                "derived_from_image": True,
                "key_length_bytes": key_info["key_length_bytes"],
                "aes_mode": key_info["aes_mode"],
                "mask_value": key_info["mask_value"],
            },
        })

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi hệ thống: {str(e)}")
    finally:
        if cover_path and os.path.exists(cover_path):
            try:
                os.remove(cover_path)
            except OSError:
                pass


@app.post("/api/embed", summary="Nhúng tin mật vào ảnh (Encryption & Steganography)")
async def embed_message(
    image: UploadFile = File(..., description="Ảnh bìa (Cover Image) PNG/JPG"),
    secret_text: str = Form(..., description="Nội dung văn bản cần giấu"),
    mode: str = Form("improved", description="'improved' (Huffman) hoặc 'original'"),
    secret_key: str = Form(None, description="Khóa tùy chọn — để trống sẽ tự sinh từ ảnh"),
):
    """
    Pipeline nhúng tin:
      1. Sinh/xác định khóa từ ảnh (key length thay đổi theo kích thước ảnh)
      2. Nén (Huffman) nếu mode='improved'
      3. Mã hóa Blowfish + AES (hybrid, biến độ dài)
      4. Nhúng LSB theo phân vùng 50/25/25 với multi-segment scatter
      5. Tính PSNR, histogram và image weight
    """
    cover_path = stego_path = None
    try:
        # 1. Lưu ảnh tạm
        t_start = time.perf_counter()
        with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as tf:
            tf.write(await image.read())
            cover_path = tf.name
        stego_path = cover_path.replace(".png", "_stego.png")

        # 2. Xác định khóa
        if secret_key:
            if len(secret_key) < 4:
                raise ValueError("Khóa phải có ít nhất 4 ký tự!")
            key_bytes = secret_key.encode("utf-8")
        else:
            key_bytes = extract_key_from_image(cover_path)

        key_info = get_key_info(cover_path)
        height, width, channels = key_info["height"], key_info["width"], key_info["channels"]
        img = cv2.imread(cover_path)
        if img is None:
            raise ValueError("Không đọc được ảnh cover.")
        capacity = _compute_capacity(img)

        # Độ dài/thuật toán khóa thực tế (khác với key_info nếu người dùng nhập khóa)
        if secret_key:
            key_length_bytes = len(key_bytes)
            aes_mode = "AES-128" if key_length_bytes <= 16 else (
                "AES-192" if key_length_bytes <= 24 else "AES-256"
            )
        else:
            key_length_bytes = key_info["key_length_bytes"]
            aes_mode = key_info["aes_mode"]

        # 3. Xây dựng payload
        if mode == "original":
            secret_bytes = secret_text.encode("utf-8")
            payload_data = b"\x00" + secret_bytes
            used_huffman, raw_size, compressed_size = False, len(secret_bytes), len(secret_bytes)
        else:
            payload_data, used_huffman, raw_size, compressed_size = (
                _build_payload_with_compression_flag(secret_text)
            )

        # 4. Mã hóa
        crypto_module = HybridCrypto(key_bytes)
        encrypted_data = crypto_module.encrypt(payload_data)

        # 5. Nhúng LSB (phân vùng 50/25/25 + multi-segment + decoy)
        stego_module = LSBSteganography(key_bytes)
        segment_info = stego_module.embed(cover_path, encrypted_data, stego_path)

        # 6. Đo lường chất lượng
        mse, psnr = calculate_psnr(cover_path, stego_path)

        # 7. Histogram và Image Weight
        cover_histogram = calculate_histogram(cover_path)
        stego_histogram = calculate_histogram(stego_path)
        cover_weight    = calculate_image_weight(cover_path)
        stego_weight    = calculate_image_weight(stego_path)

        # 8. Overlay vị trí giấu tin (Header/Secret/Decoy/Free zone)
        overlay_image = _build_zone_overlay(
            height, width, channels,
            segment_info["header_indices"],
            segment_info["secret_indices"],
            segment_info["decoy_indices"],
        )

        # 9. Đọc ảnh Stego → Base64
        with open(stego_path, "rb") as f:
            stego_base64 = base64.b64encode(f.read()).decode("utf-8")

        processing_time_ms = round((time.perf_counter() - t_start) * 1000, 2)
        compression_ratio = (raw_size / compressed_size) if compressed_size > 0 else None

        return JSONResponse(content={
            "status": "success",
            "message": "Giấu tin thành công!",
            "mode": mode,
            "processing_time_ms": processing_time_ms,
            "key_info": {
                "derived_from_image": not bool(secret_key),
                "key_length_bytes": key_length_bytes,
                "aes_mode": aes_mode,
                "mask_value": key_info["mask_value"],
                "key_hex": key_bytes.hex(),
            },
            "capacity": capacity,
            "compression": {
                "used_huffman": used_huffman,
                "raw_bytes": raw_size,
                "payload_bytes": compressed_size,
                "compression_ratio": (
                    round(compression_ratio, 4) if used_huffman and compression_ratio else None
                ),
            },
            "payload": {
                "message_bits": raw_size * 8,
                "message_bytes": raw_size,
                "compressed_bytes": compressed_size if used_huffman else None,
                "compression_ratio": (
                    round(compression_ratio, 4) if used_huffman and compression_ratio else None
                ),
            },
            "steganography": {
                "num_segments": segment_info["num_segments"],
                "secret_zone_pixels": segment_info["secret_zone_pixels"],
                "decoy_zone_pixels": segment_info["decoy_zone_pixels"],
                "capacity_usage_pct": segment_info["capacity_usage_pct"],
            },
            "metrics": {
                "mse": round(mse, 6),
                "psnr": round(psnr, 2) if math.isfinite(psnr) else "inf",
            },
            "image_analysis": {
                "cover": {
                    "histogram": cover_histogram,
                    "weight": cover_weight,
                },
                "stego": {
                    "histogram": stego_histogram,
                    "weight": stego_weight,
                },
            },
            "overlay_image_base64": overlay_image,
            "stego_image_base64": f"data:image/png;base64,{stego_base64}",
        })

    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi hệ thống: {str(e)}")
    finally:
        for path in [cover_path, stego_path]:
            if path and os.path.exists(path):
                try:
                    os.remove(path)
                except OSError:
                    pass


@app.post("/api/extract", summary="Rút trích và giải mã tin mật (Extraction & Decryption)")
async def extract_message(
    stego_image: UploadFile = File(..., description="Ảnh Stego PNG"),
    cover_image: Optional[UploadFile] = File(
        None,
        description=(
            "Ảnh gốc (Cover Image) để kiểm tra PSNR — bắt buộc nếu muốn "
            "kích hoạt PSNR guard. Nếu PSNR < ngưỡng, giải mã bị từ chối."
        ),
    ),
    secret_key: str = Form(None, description="Khóa bảo mật (để trống → tự sinh từ ảnh)"),
    psnr_threshold: float = Form(
        PSNR_MIN_THRESHOLD,
        description=f"Ngưỡng PSNR tối thiểu (dB), mặc định {PSNR_MIN_THRESHOLD}",
    ),
):
    """
    Pipeline giải mã:
      0. (Tùy chọn) Kiểm tra PSNR so với ảnh gốc — từ chối nếu < ngưỡng
      1. Trích xuất dữ liệu mã hóa từ Secret Zone (25%)
      2. Giải mã AES → Blowfish
      3. Giải nén Huffman nếu cần
    """
    stego_path = cover_path = None
    try:
        # Lưu ảnh Stego tạm
        t_start = time.perf_counter()
        with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as tf:
            tf.write(await stego_image.read())
            stego_path = tf.name

        # ── PSNR Guard (nếu có ảnh gốc) ─────────────────────────────────
        psnr_result = None
        if cover_image is not None:
            with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as tf2:
                tf2.write(await cover_image.read())
                cover_path = tf2.name

            mse, psnr = calculate_psnr(cover_path, stego_path)
            psnr_result = {"mse": round(mse, 6), "psnr": round(psnr, 2) if math.isfinite(psnr) else "inf"}

            if psnr < psnr_threshold:
                raise ValueError(
                    f"PSNR quá thấp ({psnr:.2f} dB < ngưỡng {psnr_threshold} dB).\n"
                    f"Ảnh Stego có thể đã bị nén, chỉnh sửa hoặc hỏng. "
                    f"Không thể thực hiện giải mã."
                )

        # ── Xác định khóa ────────────────────────────────────────────────
        if secret_key:
            if len(secret_key) < 4:
                raise ValueError("Khóa phải có ít nhất 4 ký tự!")
            key_bytes = secret_key.encode("utf-8")
        else:
            key_bytes = extract_key_from_image(stego_path)

        # ── Trích xuất + giải mã ─────────────────────────────────────────
        extractor = LSBSteganography(key_bytes)
        extracted_encrypted = extractor.extract(stego_path)

        decryptor = HybridCrypto(key_bytes)
        decrypted_payload = decryptor.decrypt(extracted_encrypted)

        if not decrypted_payload:
            raise ValueError("Dữ liệu giải mã trống.")

        # ── Giải nén (nếu có flag Huffman) ──────────────────────────────
        compression_flag = decrypted_payload[0]
        message_data     = decrypted_payload[1:]

        if compression_flag == 1:
            final_text = HuffmanCoder().decompress(message_data)
        else:
            final_text = message_data.decode("utf-8")

        # ── Histogram và Weight của ảnh Stego ───────────────────────────
        stego_histogram = calculate_histogram(stego_path)
        stego_weight    = calculate_image_weight(stego_path)

        extraction_time_ms = round((time.perf_counter() - t_start) * 1000, 2)

        response_data = {
            "status": "success",
            "message": "Giải mã thành công!",
            "secret_text": final_text,
            "extraction_time_ms": extraction_time_ms,
            "image_analysis": {
                "stego": {
                    "histogram": stego_histogram,
                    "weight": stego_weight,
                },
            },
        }
        if psnr_result is not None:
            response_data["psnr_check"] = {
                **psnr_result,
                "threshold": psnr_threshold,
                "passed": True,
            }

        return JSONResponse(content=response_data)

    except ValueError as ve:
        raise HTTPException(
            status_code=400,
            detail=str(ve) if str(ve) else "Không tìm thấy dữ liệu mật hoặc ảnh đã bị chỉnh sửa.",
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi hệ thống: {str(e)}")
    finally:
        for path in [stego_path, cover_path]:
            if path and os.path.exists(path):
                try:
                    os.remove(path)
                except OSError:
                    pass