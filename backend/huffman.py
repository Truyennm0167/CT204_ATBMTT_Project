import json
import heapq
from collections import defaultdict

class HuffmanNode:
    def __init__(self, char, freq):
        self.char = char
        self.freq = freq
        self.left = None
        self.right = None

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

    def compress(self, text: str) -> bytes:
        if not text:
            return b""
        
        # 1. Xây dựng cây và từ điển
        root = self._build_tree(text)
        self.codes.clear()
        self.reverse_mapping.clear()
        self._build_codes_helper(root, "")

        # 2. Mã hóa văn bản thành chuỗi bit
        encoded_text = "".join([self.codes[char] for char in text])
        
        # 3. Thêm padding để chuỗi bit chia hết cho 8 (thành các byte hoàn chỉnh)
        extra_padding = 8 - len(encoded_text) % 8
        encoded_text += "0" * extra_padding
        padded_info = "{0:08b}".format(extra_padding)
        encoded_text = padded_info + encoded_text

        # Chuyển chuỗi bit thành bytearray
        b_array = bytearray()
        for i in range(0, len(encoded_text), 8):
            byte = encoded_text[i:i+8]
            b_array.append(int(byte, 2))

        # 4. Đóng gói Từ điển (JSON) + Dữ liệu nén
        dict_json = json.dumps(self.reverse_mapping, ensure_ascii=False).encode('utf-8')
        dict_len = len(dict_json)
        
        # Format trả về: [4 byte chiều dài từ điển] + [Từ điển JSON] + [Dữ liệu nén]
        final_payload = dict_len.to_bytes(4, byteorder='big') + dict_json + bytes(b_array)
        return final_payload

    def decompress(self, data: bytes) -> str:
        if not data:
            return ""
        
        # 1. Tách chiều dài từ điển và JSON từ điển
        dict_len = int.from_bytes(data[:4], byteorder='big')
        dict_json = data[4:4+dict_len].decode('utf-8')
        self.reverse_mapping = json.loads(dict_json)
        
        compressed_data = data[4+dict_len:]
        
        # 2. Chuyển byte thành chuỗi bit
        bit_string = ""
        for byte in compressed_data:
            bit_string += "{0:08b}".format(byte)
            
        # 3. Cắt bỏ padding
        extra_padding = int(bit_string[:8], 2)
        bit_string = bit_string[8:]
        if extra_padding > 0:
            bit_string = bit_string[:-extra_padding]

        # 4. Giải mã chuỗi bit thành văn bản gốc
        current_code = ""
        decoded_text = ""
        for bit in bit_string:
            current_code += bit
            if current_code in self.reverse_mapping:
                decoded_text += self.reverse_mapping[current_code]
                current_code = ""
                
        return decoded_text