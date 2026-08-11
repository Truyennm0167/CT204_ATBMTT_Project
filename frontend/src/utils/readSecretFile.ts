/**
 * Đọc nội dung thông điệp bí mật từ file txt / doc / docx.
 *
 *  - .txt   : đọc trực tiếp UTF-8.
 *  - .docx  : giải nén word/document.xml từ zip và lấy text.
 *  - .doc   : heuristic trích chuỗi văn bản từ nhị phân OLE (UTF-16LE/ASCII).
 */

const PRINTABLE = new Set(
  (() => {
    const chars: string[] = []
    for (let i = 32; i <= 126; i++) chars.push(String.fromCharCode(i))
    return chars
  })()
)

function isPrintable(char: string): boolean {
  return PRINTABLE.has(char) || /[\p{L}\p{N}]/u.test(char)
}

function decodeEntities(xml: string): string {
  return xml
    .replace(/<w:tab[^>]*\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
}

/** Giải nén toàn bộ dữ liệu zip (raw deflate) bằng DecompressionStream. */
async function inflateZipEntry(data: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(data)
  const stream = new Blob([copy.buffer as ArrayBuffer]).stream()
  const readable = stream.pipeThrough(new DecompressionStream('deflate-raw'))
  const buf = await new Response(readable).arrayBuffer()
  return new Uint8Array(buf)
}

async function extractDocxText(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  let offset = 0
  const targetName = 'word/document.xml'

  while (offset + 30 <= bytes.length) {
    const signature = view.getUint32(offset, true)
    if (signature !== 0x04034b50) break
    const method = view.getUint16(offset + 8, true)
    const compressedSize = view.getUint32(offset + 18, true)
    const nameLen = view.getUint16(offset + 26, true)
    const extraLen = view.getUint16(offset + 28, true)

    const name = new TextDecoder('utf-8').decode(
      bytes.subarray(offset + 30, offset + 30 + nameLen)
    )

    const dataStart = offset + 30 + nameLen + extraLen
    const dataEnd = dataStart + compressedSize

    if (name === targetName) {
      const raw = bytes.subarray(dataStart, Math.min(dataEnd, bytes.length))
      const inflated = method === 8 ? await inflateZipEntry(raw) : raw
      const xml = new TextDecoder('utf-8').decode(inflated)
      const text = decodeEntities(xml)
        .replace(/\s+/g, ' ')
        .trim()
      return text
    }

    offset = dataEnd
  }
  throw new Error('Không tìm thấy nội dung văn bản trong file .docx')
}

/** Heuristic trích văn bản từ file .doc (OLE binary). */
function extractLegacyDocText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunks: string[] = []

  // Thử UTF-16LE (văn bản .doc thường được lưu dạng này)
  let run: string[] = []
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const lo = bytes[i]
    const hi = bytes[i + 1]
    if (hi === 0 && (lo >= 32 && lo <= 126)) {
      run.push(String.fromCharCode(lo))
    } else if (hi !== 0) {
      if (run.length >= 3) chunks.push(run.join(''))
      run = []
    } else {
      if (run.length >= 3) chunks.push(run.join(''))
      run = []
    }
  }
  if (run.length >= 3) chunks.push(run.join(''))

  // Nếu không đủ, thử ASCII đơn byte
  if (chunks.join('').length < 40) {
    chunks.length = 0
    run = []
    for (let i = 0; i < bytes.length; i++) {
      const code = bytes[i]
      if (code === 13) code as number
      const char = String.fromCharCode(code)
      if (isPrintable(char) || char === ' ' || char === '\t') {
        run.push(char)
      } else if (char === '\r' || char === '\n') {
        if (run.length >= 3) chunks.push(run.join(''))
        run = []
      } else {
        if (run.length >= 3) chunks.push(run.join(''))
        run = []
      }
    }
    if (run.length >= 3) chunks.push(run.join(''))
  }

  const text = chunks.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  if (!text) {
    throw new Error(
      'Không thể trích văn bản từ file .doc. Hãy chuyển sang .txt hoặc .docx.'
    )
  }
  return text
}

export async function readSecretFile(file: File): Promise<string> {
  const ext = (file.name.split('.').pop() || '').toLowerCase()

  if (ext === 'txt') {
    return file.text()
  }

  const buffer = await file.arrayBuffer()

  if (ext === 'docx') {
    return extractDocxText(buffer)
  }

  if (ext === 'doc') {
    return extractLegacyDocText(buffer)
  }

  // Không rõ định dạng → thử đọc text thông thường
  return new TextDecoder('utf-8').decode(buffer)
}
