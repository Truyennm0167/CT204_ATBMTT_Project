from __future__ import annotations

import csv
import math
import sys
from dataclasses import dataclass, asdict
from pathlib import Path
from time import perf_counter

import cv2
import numpy as np

from crypto import HybridCrypto
from huffman import HuffmanCoder
from image_key import extract_key_from_image, get_key_info
from steganography import LSBSteganography


BASE_DIR   = Path(__file__).resolve().parent
COVER_DIR  = BASE_DIR / "test" / "data" / "cover_image"
STEGO_DIR  = BASE_DIR / "test" / "data" / "stego_image" / "test_runs"
REPORT_PATH = BASE_DIR / "test" / "test_results.csv"

SECRET_BIT_SIZES = [480, 2400, 4800, 9600]
TRIAL_MODES      = ("no_huffman", "with_huffman")


# ════════════════════════════════════════════════════════════════════════════
# Dataclass kết quả
# ════════════════════════════════════════════════════════════════════════════

@dataclass
class TrialResult:
    cover_image:          str
    mode:                 str
    secret_bits:          int
    secret_chars:         int
    payload_bytes:        int
    encryption_bytes:     int
    key_length_bytes:     int
    aes_mode:             str
    num_segments:         int
    secret_zone_pixels:   int
    decoy_zone_pixels:    int
    capacity_usage_pct:   float | str
    compression_time_s:   float
    decompression_time_s: float
    total_encode_time_s:  float
    total_decode_time_s:  float
    trial_time_s:         float
    mse:                  float | str
    psnr:                 float | str
    cover_weight_mean:    float | str
    stego_weight_mean:    float | str
    cover_entropy:        float | str
    stego_entropy:        float | str
    status:               str
    message:              str


# ════════════════════════════════════════════════════════════════════════════
# Helper functions
# ════════════════════════════════════════════════════════════════════════════

def collect_cover_images(directory: Path) -> list[Path]:
    extensions = {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff"}
    return sorted(
        p for p in directory.iterdir()
        if p.is_file() and p.suffix.lower() in extensions
    )


def build_english_secret_text(secret_bits: int) -> str:
    secret_chars = secret_bits // 8
    if secret_chars * 8 != secret_bits:
        raise ValueError(f"secret_bits must be divisible by 8, got {secret_bits}")

    seed = (
        "This experiment evaluates image steganography performance under "
        "controlled English text inputs. The same message is repeated to "
        "produce a predictable payload size for benchmarking. "
    )
    return (seed * ((secret_chars // len(seed)) + 2))[:secret_chars]


def calculate_mse_psnr(cover_path: Path, stego_path: Path) -> tuple[float, float]:
    cover = cv2.imread(str(cover_path))
    stego = cv2.imread(str(stego_path))

    if cover is None:
        raise FileNotFoundError(f"Unable to read cover image: {cover_path}")
    if stego is None:
        raise FileNotFoundError(f"Unable to read stego image: {stego_path}")
    if cover.shape != stego.shape:
        raise ValueError(f"Image shape mismatch: {cover.shape} != {stego.shape}")

    mse = float(np.mean((cover.astype(np.float64) - stego.astype(np.float64)) ** 2))
    if mse == 0:
        return mse, float("inf")
    psnr = 20 * math.log10(255.0 / math.sqrt(mse))
    return mse, float(psnr)


def calculate_image_stats(img_path: Path) -> tuple[float, float]:
    """Tính mean intensity (weight) và entropy của ảnh."""
    img = cv2.imread(str(img_path))
    if img is None:
        return 0.0, 0.0

    flat = img.flatten().astype(np.float64)
    mean_intensity = float(np.mean(flat))

    pixel_counts = np.bincount(img.flatten().astype(np.uint8), minlength=256)
    probs = pixel_counts / flat.size
    probs_nz = probs[probs > 0]
    entropy = float(-np.sum(probs_nz * np.log2(probs_nz)))

    return round(mean_intensity, 4), round(entropy, 6)


# ════════════════════════════════════════════════════════════════════════════
# Thực thi thử nghiệm
# ════════════════════════════════════════════════════════════════════════════

def run_trial(cover_path: Path, secret_bits: int, mode: str) -> TrialResult:
    secret_text     = build_english_secret_text(secret_bits)
    secret_chars    = len(secret_text)
    secret_bytes_raw = secret_text.encode("utf-8")
    secret_byte_len  = len(secret_bytes_raw)

    stego_dir  = STEGO_DIR / mode
    stego_dir.mkdir(parents=True, exist_ok=True)
    stego_path = stego_dir / f"{cover_path.stem}_{secret_bits}bits.png"

    # Khởi tạo giá trị mặc định cho trường hợp lỗi
    key_length_bytes   = 0
    aes_mode_str       = "N/A"
    num_segments       = 0
    secret_zone_pixels = 0
    decoy_zone_pixels  = 0
    capacity_usage_pct: float | str = ""
    compression_time   = 0.0
    decompression_time = 0.0
    payload_bytes      = 0

    try:
        trial_start       = perf_counter()
        encode_total_start = perf_counter()

        # ── Khóa ────────────────────────────────────────────────────────
        secret_key  = extract_key_from_image(str(cover_path))
        ki          = get_key_info(str(cover_path))
        key_length_bytes = ki["key_length_bytes"]
        aes_mode_str     = ki["aes_mode"]

        crypto = HybridCrypto(secret_key)
        coder  = HuffmanCoder()
        used_huffman = False

        # ── Nén (nếu with_huffman) ───────────────────────────────────────
        if mode == "with_huffman":
            compression_start  = perf_counter()
            compressed_data    = coder.compress(secret_text)
            compression_time   = perf_counter() - compression_start

            if len(compressed_data) < secret_byte_len:
                encryption_input = compressed_data
                payload_bytes    = len(compressed_data)
                used_huffman     = True
            else:
                encryption_input = secret_bytes_raw
                payload_bytes    = secret_byte_len

        elif mode == "no_huffman":
            compression_start = perf_counter()
            encryption_input  = secret_bytes_raw
            compression_time  = perf_counter() - compression_start
            payload_bytes     = secret_byte_len

        else:
            raise ValueError(f"Unsupported mode: {mode}")

        # ── Mã hóa ──────────────────────────────────────────────────────
        encrypted_data = crypto.encrypt(encryption_input)

        # ── Nhúng LSB (50/25/25 + multi-segment + decoy) ─────────────────
        stego = LSBSteganography(secret_key)
        seg_info = stego.embed(str(cover_path), encrypted_data, str(stego_path))

        num_segments       = seg_info["num_segments"]
        secret_zone_pixels = seg_info["secret_zone_pixels"]
        decoy_zone_pixels  = seg_info["decoy_zone_pixels"]
        capacity_usage_pct = seg_info["capacity_usage_pct"]

        total_encode_time = perf_counter() - encode_total_start

        # ── Giải mã để xác minh ─────────────────────────────────────────
        decode_total_start = perf_counter()

        extracted_key       = extract_key_from_image(str(stego_path))
        extractor           = LSBSteganography(extracted_key)
        extracted_encrypted = extractor.extract(str(stego_path))

        decryptor      = HybridCrypto(extracted_key)
        decrypted_data = decryptor.decrypt(extracted_encrypted)

        if mode == "with_huffman" and used_huffman:
            decompression_start = perf_counter()
            recovered_text      = coder.decompress(decrypted_data)
            decompression_time  = perf_counter() - decompression_start
        else:
            decompression_start = perf_counter()
            recovered_text      = decrypted_data.decode("utf-8")
            decompression_time  = perf_counter() - decompression_start

        total_decode_time = perf_counter() - decode_total_start

        if recovered_text != secret_text:
            raise ValueError("Recovered secret text does not match the original message.")

        # ── Đo lường ────────────────────────────────────────────────────
        mse, psnr = calculate_mse_psnr(cover_path, stego_path)
        trial_time = perf_counter() - trial_start

        # ── Histogram / Weight ───────────────────────────────────────────
        cover_weight_mean, cover_entropy = calculate_image_stats(cover_path)
        stego_weight_mean, stego_entropy = calculate_image_stats(stego_path)

        return TrialResult(
            cover_image=cover_path.name,
            mode=mode,
            secret_bits=secret_bits,
            secret_chars=secret_chars,
            payload_bytes=payload_bytes,
            encryption_bytes=len(encrypted_data),
            key_length_bytes=key_length_bytes,
            aes_mode=aes_mode_str,
            num_segments=num_segments,
            secret_zone_pixels=secret_zone_pixels,
            decoy_zone_pixels=decoy_zone_pixels,
            capacity_usage_pct=capacity_usage_pct,
            compression_time_s=round(compression_time, 6),
            decompression_time_s=round(decompression_time, 6),
            total_encode_time_s=round(total_encode_time, 6),
            total_decode_time_s=round(total_decode_time, 6),
            trial_time_s=round(trial_time, 6),
            mse=round(mse, 6),
            psnr=round(psnr, 6) if math.isfinite(psnr) else "inf",
            cover_weight_mean=cover_weight_mean,
            stego_weight_mean=stego_weight_mean,
            cover_entropy=cover_entropy,
            stego_entropy=stego_entropy,
            status="success",
            message=str(stego_path.relative_to(BASE_DIR)),
        )

    except Exception as exc:
        return TrialResult(
            cover_image=cover_path.name,
            mode=mode,
            secret_bits=secret_bits,
            secret_chars=secret_chars,
            payload_bytes=payload_bytes,
            encryption_bytes=0,
            key_length_bytes=key_length_bytes,
            aes_mode=aes_mode_str,
            num_segments=num_segments,
            secret_zone_pixels=secret_zone_pixels,
            decoy_zone_pixels=decoy_zone_pixels,
            capacity_usage_pct=capacity_usage_pct,
            compression_time_s=0.0,
            decompression_time_s=0.0,
            total_encode_time_s=0.0,
            total_decode_time_s=0.0,
            trial_time_s=0.0,
            mse="",
            psnr="",
            cover_weight_mean="",
            stego_weight_mean="",
            cover_entropy="",
            stego_entropy="",
            status="failed",
            message=str(exc),
        )


# ════════════════════════════════════════════════════════════════════════════
# Output
# ════════════════════════════════════════════════════════════════════════════

def write_results(results: list[TrialResult], output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    if not results:
        return
    fieldnames = list(asdict(results[0]).keys())
    with output_path.open("w", newline="", encoding="utf-8") as csv_file:
        writer = csv.DictWriter(csv_file, fieldnames=fieldnames)
        writer.writeheader()
        for result in results:
            writer.writerow(asdict(result))


def print_results(results: list[TrialResult]) -> None:
    header = (
        f"{'cover_image':<18} {'mode':<14} {'bits':>6} {'segs':>5} "
        f"{'cap%':>7} {'mse':>12} {'psnr':>10} "
        f"{'cvr_w':>8} {'stg_w':>8} {'cvr_H':>8} {'stg_H':>8} "
        f"{'enc_s':>10} {'dec_s':>10} {'trial_s':>9} {'status':<8} message"
    )
    print(header)
    print("-" * len(header))
    for r in results:
        print(
            f"{r.cover_image:<18} {r.mode:<14} {r.secret_bits:>6} {r.num_segments:>5} "
            f"{str(r.capacity_usage_pct):>7} {str(r.mse):>12} {str(r.psnr):>10} "
            f"{str(r.cover_weight_mean):>8} {str(r.stego_weight_mean):>8} "
            f"{str(r.cover_entropy):>8} {str(r.stego_entropy):>8} "
            f"{r.total_encode_time_s:>10.6f} {r.total_decode_time_s:>10.6f} "
            f"{r.trial_time_s:>9.6f} {r.status:<8} {r.message}"
        )


def main() -> int:
    if not COVER_DIR.exists():
        print(f"Cover image directory does not exist: {COVER_DIR}")
        return 1

    cover_images = collect_cover_images(COVER_DIR)
    if not cover_images:
        print(f"No cover images found in: {COVER_DIR}")
        return 1

    results: list[TrialResult] = []
    for cover_path in cover_images:
        for mode in TRIAL_MODES:
            for secret_bits in SECRET_BIT_SIZES:
                print(f"Running {mode} | {cover_path.name} | {secret_bits} bits ...")
                results.append(run_trial(cover_path, secret_bits, mode))

    write_results(results, REPORT_PATH)
    print_results(results)
    print(f"\nSaved CSV report to: {REPORT_PATH}")
    print(f"Stego images saved under: {STEGO_DIR}")
    return 0


if __name__ == "__main__":
    sys.exit(main())