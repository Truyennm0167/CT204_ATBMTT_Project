import heapq
from collections import defaultdict
from typing import Optional

class HuffmanNode:
    def __init__(self, char, freq):
        self.char = char
        self.freq = freq
        self.left: Optional["HuffmanNode"] = None
        self.right: Optional["HuffmanNode"] = None

    # Định nghĩa toán tử so sánh để dùng trong Priority Queue (Min-Heap)
    def __lt__(self, other):
        return self.freq < other.freq

class HuffmanCoder:
    def __init__(self):
        self.codes = {}
        self.reverse_mapping = {}

    def _build_frequency_dict(self, text):
        freq = defaultdict(int)
        for char in text:
            freq[char] += 1
        return freq

    def _build_tree(self, text):
        freq = self._build_frequency_dict(text)
        heap = [HuffmanNode(char, f) for char, f in freq.items()]
        heapq.heapify(heap)

        while len(heap) > 1:
            node1 = heapq.heappop(heap)
            node2 = heapq.heappop(heap)
            merged = HuffmanNode(None, node1.freq + node2.freq)
            merged.left = node1
            merged.right = node2
            heapq.heappush(heap, merged)

        return heapq.heappop(heap) if heap else None

    def _build_codes_helper(self, node, current_code):
        if node is None:
            return
        if node.char is not None:
            self.codes[node.char] = current_code
            self.reverse_mapping[current_code] = node.char
            return
        self._build_codes_helper(node.left, current_code + "0")
        self._build_codes_helper(node.right, current_code + "1")

    def _build_code_lengths(self, node, depth, code_lengths):
        if node is None:
            return

        if node.char is not None:
            code_lengths[node.char] = max(depth, 1)
            return

        self._build_code_lengths(node.left, depth + 1, code_lengths)
        self._build_code_lengths(node.right, depth + 1, code_lengths)

    def _build_canonical_codes(self, code_lengths):
        if not code_lengths:
            return {}

        ordered_symbols = sorted(code_lengths.items(), key=lambda item: (item[1], ord(item[0])))

        canonical_codes = {}
        code = 0
        previous_length = ordered_symbols[0][1]

        for index, (symbol, length) in enumerate(ordered_symbols):
            if index == 0:
                canonical_codes[symbol] = format(code, f"0{length}b")
                continue

            code = (code + 1) << (length - previous_length)
            canonical_codes[symbol] = format(code, f"0{length}b")
            previous_length = length

        return canonical_codes

    def _serialize_code_lengths(self, code_lengths):
        unique_count = len(code_lengths)
        payload = bytearray()
        payload += unique_count.to_bytes(2, byteorder="big")

        for symbol, length in sorted(code_lengths.items(), key=lambda item: ord(item[0])):
            payload += ord(symbol).to_bytes(4, byteorder="big")
            payload += length.to_bytes(1, byteorder="big")

        return bytes(payload)

    def _deserialize_code_lengths(self, data):
        if len(data) < 2:
            raise ValueError("Dữ liệu Huffman không hợp lệ: thiếu số lượng ký tự.")

        unique_count = int.from_bytes(data[:2], byteorder="big")
        offset = 2
        code_lengths = {}

        for _ in range(unique_count):
            if offset + 5 > len(data):
                raise ValueError("Dữ liệu Huffman không hợp lệ: header bị cắt ngắn.")

            code_point = int.from_bytes(data[offset:offset + 4], byteorder="big")
            length = data[offset + 4]
            offset += 5
            code_lengths[chr(code_point)] = length

        return code_lengths, offset

    def compress(self, text: str) -> bytes:
        if not text:
            return b""

        # 1. Xây dựng cây và lấy độ dài mã cho từng ký tự
        root = self._build_tree(text)
        self.codes.clear()
        self.reverse_mapping.clear()
        code_lengths = {}
        self._build_code_lengths(root, 0, code_lengths)

        # 2. Tạo mã Huffman canonical để rút gọn header và giữ tính ổn định
        self.codes = self._build_canonical_codes(code_lengths)

        # 3. Mã hóa văn bản thành chuỗi bit
        encoded_text = "".join([self.codes[char] for char in text])

        # 4. Thêm padding để chuỗi bit chia hết cho 8 (thành các byte hoàn chỉnh)
        extra_padding = 8 - len(encoded_text) % 8
        encoded_text += "0" * extra_padding
        padded_info = "{0:08b}".format(extra_padding)
        encoded_text = padded_info + encoded_text

        # Chuyển chuỗi bit thành bytearray
        b_array = bytearray()
        for i in range(0, len(encoded_text), 8):
            byte = encoded_text[i:i+8]
            b_array.append(int(byte, 2))

        # 5. Đóng gói header canonical + dữ liệu nén
        header = self._serialize_code_lengths(code_lengths)
        header_len = len(header)

        # Format trả về: [4 byte chiều dài header] + [header canonical] + [Dữ liệu nén]
        final_payload = header_len.to_bytes(4, byteorder='big') + header + bytes(b_array)
        return final_payload

    def decompress(self, data: bytes) -> str:
        if not data:
            return ""

        # 1. Tách header canonical và dữ liệu nén
        header_len = int.from_bytes(data[:4], byteorder='big')
        header = data[4:4 + header_len]
        code_lengths, _ = self._deserialize_code_lengths(header)

        # 2. Tạo lại mã canonical và reverse mapping
        self.codes = self._build_canonical_codes(code_lengths)
        self.reverse_mapping = {code: symbol for symbol, code in self.codes.items()}

        compressed_data = data[4 + header_len:]

        # 3. Chuyển byte thành chuỗi bit
        bit_string = ""
        for byte in compressed_data:
            bit_string += "{0:08b}".format(byte)

        # 4. Cắt bỏ padding
        extra_padding = int(bit_string[:8], 2)
        bit_string = bit_string[8:]
        if extra_padding > 0:
            bit_string = bit_string[:-extra_padding]

        # 5. Giải mã chuỗi bit thành văn bản gốc
        current_code = ""
        decoded_text = ""
        for bit in bit_string:
            current_code += bit
            if current_code in self.reverse_mapping:
                decoded_text += self.reverse_mapping[current_code]
                current_code = ""
                
        return decoded_text