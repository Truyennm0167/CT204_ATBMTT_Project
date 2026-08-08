import math

import cv2
import numpy as np


class LSBSteganography:
    """
    Giấu tin LSB với phân vùng dung lượng 50%/25%/25%:

    Layout pixel (sau 32 pixel header):
      ┌─────────────────────────────────────────────────────────────────┐
      │  [0..31]                Header (32 px)  — lưu data_len         │
      │  [32 .. 32+N//4-1]     Secret Zone (25%) — tin mật (multi-seg)│
      │  [32+N//4 .. 32+N//2-1] Decoy Zone (25%) — dữ liệu mồi nhử   │
      │  [32+N//2 .. end]       Free Zone  (50%) — giữ nguyên         │
      └─────────────────────────────────────────────────────────────────┘
    N = total_pixels - 32

    Multi-segment: tin mật chia thành 2/4/8 đoạn nhúng vào các
    sub-zone riêng biệt bên trong Secret Zone để chống tấn công thống kê.
    """

    HEADER_PIXELS = 32      # pixel lưu độ dài dữ liệu (32 bits)
    LOGISTIC_R    = 3.99    # hệ số hỗn loạn của Logistic Map

    def __init__(self, secret_key: bytes):
        # ── Seed cho Logistic Map (scatter tin mật) ─────────────────────
        seed_int = int.from_bytes(secret_key[:4], byteorder="big")
        self.initial_x = (seed_int % 10_000) / 10_000.0
        if self.initial_x == 0.0:
            self.initial_x = 0.5

        # ── Seed cho bộ sinh dữ liệu Decoy ──────────────────────────────
        decoy_bytes = secret_key[4:8] if len(secret_key) >= 8 else secret_key[:4]
        self.decoy_seed = int.from_bytes(decoy_bytes, byteorder="big") % (2 ** 31)

    # ════════════════════════════════════════════════════════════════════
    # Phân vùng dung lượng
    # ════════════════════════════════════════════════════════════════════

    def _get_capacity_zones(self, total_pixels: int):
        """
        Tính ranh giới các vùng nhớ.

        Returns:
            (secret_zone_start, secret_zone_pixels,
             decoy_zone_start,  decoy_zone_pixels)
        """
        available         = total_pixels - self.HEADER_PIXELS
        secret_zone_pixels = available // 4   # 25% tổng
        decoy_zone_pixels  = available // 4   # 25% tổng

        secret_zone_start  = self.HEADER_PIXELS
        decoy_zone_start   = self.HEADER_PIXELS + secret_zone_pixels

        return (secret_zone_start, secret_zone_pixels,
                decoy_zone_start,  decoy_zone_pixels)

    # ════════════════════════════════════════════════════════════════════
    # Multi-segment split
    # ════════════════════════════════════════════════════════════════════

    def _calculate_num_segments(self, data_bits: int, secret_zone_pixels: int) -> int:
        """
        Số segment tăng theo tỷ lệ dữ liệu/dung lượng:
          - ≤ 25% capacity → 2 segments
          - ≤ 50% capacity → 4 segments
          - > 50% capacity → 8 segments
        """
        if secret_zone_pixels == 0:
            return 1
        ratio = data_bits / secret_zone_pixels
        if ratio <= 0.25:
            return 2
        elif ratio <= 0.50:
            return 4
        return 8

    def _get_zone_boundaries(self, zone_start: int, zone_pixels: int, num_segments: int):
        """
        Tính (sub_start, sub_size) cho từng segment trong một vùng.
        Dùng floor division để đảm bảo không overlap và không vượt ranh giới.
        """
        boundaries = []
        for seg_idx in range(num_segments):
            sub_start = zone_start + (seg_idx * zone_pixels) // num_segments
            sub_end   = zone_start + ((seg_idx + 1) * zone_pixels) // num_segments
            boundaries.append((sub_start, sub_end - sub_start))
        return boundaries

    def _get_bit_boundaries(self, data_len: int, num_segments: int):
        """Tính (bit_start, bit_end) cho từng segment — đảm bảo coverage đầy đủ."""
        boundaries = []
        for seg_idx in range(num_segments):
            bit_start = (seg_idx * data_len) // num_segments
            bit_end   = ((seg_idx + 1) * data_len) // num_segments
            boundaries.append((bit_start, bit_end))
        return boundaries

    # ════════════════════════════════════════════════════════════════════
    # Logistic Map scatter
    # ════════════════════════════════════════════════════════════════════

    def _generate_logistic_map_indices(
        self, length: int, zone_start: int, zone_size: int
    ) -> np.ndarray:
        """
        Sinh tập chỉ số phân tán ngẫu nhiên trong một sub-zone cụ thể.
        Mỗi lần gọi với cùng tham số → cùng kết quả (deterministic).
        """
        if zone_size == 0 or length == 0:
            return np.array([], dtype=np.int64)

        # Chặn length không vượt quá zone_size
        effective_length = min(length, zone_size)

        # Chạy Logistic Map để sinh chuỗi hỗn loạn
        r, x = self.LOGISTIC_R, self.initial_x
        seq = np.empty(zone_size, dtype=np.float64)
        for i in range(zone_size):
            x = r * x * (1.0 - x)
            seq[i] = x

        # Sắp xếp ổn định → hoán vị ngẫu nhiên của [0, zone_size)
        relative_indices = np.argsort(seq, kind="stable")[:effective_length]

        # Offset sang vị trí thực trong ảnh
        return (zone_start + relative_indices).astype(np.int64)

    # ════════════════════════════════════════════════════════════════════
    # Decoy data
    # ════════════════════════════════════════════════════════════════════

    def _generate_decoy_bits(self, num_bits: int) -> str:
        """
        Sinh chuỗi bit mồi nhử trông như dữ liệu mã hóa thực sự.
        Deterministic theo decoy_seed (từ khóa) để tái tạo nếu cần.
        """
        rng = np.random.RandomState(self.decoy_seed)
        num_bytes = math.ceil(num_bits / 8)
        decoy_bytes = rng.randint(0, 256, size=num_bytes, dtype=np.uint8)
        bit_string = "".join(f"{b:08b}" for b in decoy_bytes)
        return bit_string[:num_bits]

    # ════════════════════════════════════════════════════════════════════
    # Public API
    # ════════════════════════════════════════════════════════════════════

    def embed(
        self,
        image_path: str,
        payload: bytes,
        output_path: str,
        write_decoy: bool = True,
    ) -> dict:
        """
        Nhúng payload vào ảnh bìa theo phân vùng 50%/25%/25%.

        Quy trình:
          1. Nhúng header (data_len) vào 32 pixel đầu
          2. Chia tin mật thành num_segments đoạn, nhúng mỗi đoạn vào
             sub-zone tương ứng trong Secret Zone (25%) bằng Logistic Map
          3. Nhúng decoy data vào Decoy Zone (25%) — chỉ khi write_decoy=True

        Args:
            write_decoy: Nếu True (mặc định) → ghi decoy data vào Decoy Zone.
                         Nếu False → Decoy Zone được dự trữ nhưng không ghi gì,
                         giúp PSNR cao hơn ~3 dB, gần với kết quả bài báo gốc.

        Returns: dict thông tin segment/zone để hiển thị trong API response.
        """
        img = cv2.imread(image_path)
        if img is None:
            raise FileNotFoundError("Không tìm thấy ảnh bìa (Cover Image).")

        flat_img     = img.flatten().astype(np.int32)
        total_pixels = len(flat_img)

        # Chuyển payload → chuỗi bit
        bit_string = "".join(f"{byte:08b}" for byte in payload)
        data_len   = len(bit_string)

        # Lấy ranh giới vùng dung lượng
        (secret_zone_start, secret_zone_pixels,
         decoy_zone_start,  decoy_zone_pixels) = self._get_capacity_zones(total_pixels)

        # ── Kiểm tra dung lượng 25% ──────────────────────────────────────
        if secret_zone_pixels == 0:
            raise ValueError("Ảnh quá nhỏ để nhúng dữ liệu.")

        if data_len > secret_zone_pixels:
            raise ValueError(
                f"Tin nhắn quá lớn so với vùng bí mật (25% dung lượng ảnh)!\n"
                f"Dung lượng 25%: {secret_zone_pixels} bits ({secret_zone_pixels // 8} bytes)\n"
                f"Kích thước payload: {data_len} bits ({data_len // 8} bytes)\n"
                f"Hãy dùng ảnh lớn hơn hoặc rút ngắn tin nhắn."
            )

        # ── Tính segment split ───────────────────────────────────────────
        num_segments = self._calculate_num_segments(data_len, secret_zone_pixels)
        zone_bounds  = self._get_zone_boundaries(
            secret_zone_start, secret_zone_pixels, num_segments
        )
        bit_bounds   = self._get_bit_boundaries(data_len, num_segments)

        # ── Bước 1: Nhúng Header vào 32 pixel đầu ───────────────────────
        len_bits = f"{data_len:032b}"
        for i in range(self.HEADER_PIXELS):
            flat_img[i] = (flat_img[i] & 0xFE) | int(len_bits[i])
        header_indices = np.arange(self.HEADER_PIXELS, dtype=np.int64)

        # ── Bước 2: Nhúng Tin mật (multi-segment, Logistic Map scatter) ──
        secret_indices = []
        for seg_idx in range(num_segments):
            bit_start, bit_end = bit_bounds[seg_idx]
            zone_start, zone_size = zone_bounds[seg_idx]
            seg_bits = bit_string[bit_start:bit_end]
            seg_len  = len(seg_bits)
            if seg_len == 0:
                continue

            indices = self._generate_logistic_map_indices(seg_len, zone_start, zone_size)
            for bit_idx, pixel_idx in enumerate(indices):
                flat_img[pixel_idx] = (
                    (flat_img[pixel_idx] & 0xFE) | int(seg_bits[bit_idx])
                )
            secret_indices.append(indices)
        if secret_indices:
            secret_indices = np.concatenate(secret_indices)
        else:
            secret_indices = np.array([], dtype=np.int64)

        # ── Bước 3: Nhúng Decoy Data vào Decoy Zone ─────────────────────
        # Decoy Zone (25%) luôn được DỰ TRỮ (không bao giờ đụng vào bởi extract).
        # write_decoy=True : scatter data_len decoy bits bằng Logistic Map
        #   → PSNR giảm ~3 dB so với không ghi decoy, nhưng tăng tính bảo mật
        #   (attacker thấy dữ liệu scatter ở cả Secret Zone và Decoy Zone)
        # write_decoy=False: Decoy Zone giữ nguyên pixel ảnh gốc
        #   → PSNR cao hơn, gần với kết quả bài báo gốc (~80 dB)
        decoy_indices = np.array([], dtype=np.int64)
        if write_decoy:
            decoy_bits    = self._generate_decoy_bits(data_len)
            decoy_indices = self._generate_logistic_map_indices(
                data_len, decoy_zone_start, decoy_zone_pixels
            )
            for bit_idx, pixel_idx in enumerate(decoy_indices):
                if pixel_idx < total_pixels:
                    flat_img[pixel_idx] = (
                        (flat_img[pixel_idx] & 0xFE) | int(decoy_bits[bit_idx])
                    )

        # Lưu ảnh Stego (PNG lossless)
        stego_img = flat_img.reshape(img.shape).astype(np.uint8)
        cv2.imwrite(output_path, stego_img)

        return {
            "num_segments": num_segments,
            "secret_zone_start": int(secret_zone_start),
            "secret_zone_pixels": int(secret_zone_pixels),
            "decoy_zone_start": int(decoy_zone_start),
            "decoy_zone_pixels": int(decoy_zone_pixels),
            "capacity_usage_pct": round(data_len / secret_zone_pixels * 100, 2),
            "header_indices": header_indices,
            "secret_indices": secret_indices,
            "decoy_indices": decoy_indices,
        }

    def extract(self, image_path: str) -> bytes:
        """
        Trích xuất payload từ ảnh Stego.
        Chỉ đọc từ Secret Zone (25%) — bỏ qua Header và Decoy Zone.
        """
        img = cv2.imread(image_path)
        if img is None:
            raise FileNotFoundError("Không tìm thấy ảnh Stego.")

        flat_img     = img.flatten().astype(np.int32)
        total_pixels = len(flat_img)

        # ── Bước 1: Đọc Header (data_len) từ 32 pixel đầu ───────────────
        len_bits = "".join(str(flat_img[i] & 1) for i in range(self.HEADER_PIXELS))
        data_len = int(len_bits, 2)

        if data_len <= 0:
            raise ValueError(
                "Header không hợp lệ: data_len = 0. "
                "Ảnh không chứa dữ liệu hoặc đã bị hỏng."
            )

        # Kiểm tra tính hợp lệ của data_len
        (secret_zone_start, secret_zone_pixels,
         _decoy_start, _decoy_px) = self._get_capacity_zones(total_pixels)

        if data_len > secret_zone_pixels:
            raise ValueError(
                "data_len trong header vượt quá Secret Zone. "
                "Ảnh có thể đã bị chỉnh sửa hoặc không dùng đúng khóa."
            )

        # ── Bước 2: Trích xuất theo multi-segment ───────────────────────
        num_segments = self._calculate_num_segments(data_len, secret_zone_pixels)
        zone_bounds  = self._get_zone_boundaries(
            secret_zone_start, secret_zone_pixels, num_segments
        )
        bit_bounds   = self._get_bit_boundaries(data_len, num_segments)

        extracted_bits = []
        for seg_idx in range(num_segments):
            bit_start, bit_end = bit_bounds[seg_idx]
            zone_start, zone_size = zone_bounds[seg_idx]
            seg_len = bit_end - bit_start
            if seg_len == 0:
                continue

            indices = self._generate_logistic_map_indices(seg_len, zone_start, zone_size)
            for pixel_idx in indices:
                extracted_bits.append(str(flat_img[pixel_idx] & 1))

        # ── Bước 3: Chuyển bit → bytes ───────────────────────────────────
        bit_str = "".join(extracted_bits)
        extracted_bytes = bytearray(
            int(bit_str[i:i + 8], 2) for i in range(0, len(bit_str), 8)
        )
        return bytes(extracted_bytes)