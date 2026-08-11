import { useRef, useEffect, useState, useCallback, type ChangeEvent } from 'react'
import type { AnalysisPair } from '../App'

interface HistogramData {
  r: number[]
  g: number[]
  b: number[]
}

interface CoverStego {
  coverFile: File | null
  stegoFile: File | null
  coverPreview: string | null
  stegoPreview: string | null
}

function computeHistogram(imageData: ImageData): HistogramData {
  const r = new Array(256).fill(0)
  const g = new Array(256).fill(0)
  const b = new Array(256).fill(0)
  for (let i = 0; i < imageData.data.length; i += 4) {
    r[imageData.data[i]]++
    g[imageData.data[i + 1]]++
    b[imageData.data[i + 2]]++
  }
  return { r, g, b }
}

function drawHistogram(
  canvas: HTMLCanvasElement,
  data: HistogramData,
  label: string,
  maxVal: number
) {
  const ctx = canvas.getContext('2d')!
  const w = canvas.width
  const h = canvas.height
  const colors: [string, string][] = [
    ['#ef4444', '#fecaca'],
    ['#22c55e', '#bbf7d0'],
    ['#3b82f6', '#bfdbfe'],
  ]
  const labels = ['Red', 'Green', 'Blue']

  ctx.clearRect(0, 0, w, h)

  const pad = { top: 20, bottom: 24, left: 8, right: 8 }
  const chartH = h - pad.top - pad.bottom
  const chartW = w - pad.left - pad.right

  // Title
  ctx.fillStyle = '#374151'
  ctx.font = 'bold 12px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(label, w / 2, 14)

  // Y axis label
  ctx.save()
  ctx.translate(12, pad.top + chartH / 2)
  ctx.rotate(-Math.PI / 2)
  ctx.fillStyle = '#9ca3af'
  ctx.font = '10px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('Frequency', 0, 0)
  ctx.restore()

  const channels = [data.r, data.g, data.b]
  const barW = chartW / 256
  for (let ci = 0; ci < 3; ci++) {
    ctx.fillStyle = colors[ci][0]
    ctx.globalAlpha = 0.7
    for (let i = 0; i < 256; i++) {
      const barH = (channels[ci][i] / maxVal) * chartH
      const x = pad.left + i * barW + 1
      const y = pad.top + chartH - barH
      ctx.fillRect(x, y, Math.max(1, barW - 1), barH)
    }
    ctx.globalAlpha = 1
  }

  // X axis labels
  ctx.fillStyle = '#9ca3af'
  ctx.font = '9px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('0', pad.left, h - 6)
  ctx.fillText('255', pad.left + chartW, h - 6)
  ctx.fillText('Pixel value', pad.left + chartW / 2, h - 6)

  // Legend
  const legendY = pad.top - 2
  for (let ci = 0; ci < 3; ci++) {
    const lx = pad.left + chartW - 140 + ci * 50
    ctx.fillStyle = colors[ci][0]
    ctx.fillRect(lx, legendY, 10, 10)
    ctx.fillStyle = '#6b7280'
    ctx.font = '9px sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(labels[ci], lx + 13, legendY + 9)
  }
}

/**
 * Vẽ histogram so sánh Cover vs Stego theo từng bin giá trị:
 *  - Bin có số lượng điểm ảnh BẰNG NHAU → tô màu kênh (RGB bình thường).
 *  - Bin KHÁC NHAU giữa Cover và Stego → tô màu TRẮNG để dễ nhận diện vị trí thay đổi.
 */
function drawCombinedHistogram(
  canvas: HTMLCanvasElement,
  cover: HistogramData,
  stego: HistogramData,
  channel: 'r' | 'g' | 'b',
  maxVal: number
) {
  const ctx = canvas.getContext('2d')!
  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)

  const palette: Record<'r' | 'g' | 'b', { dark: string; light: string; label: string }> = {
    r: { dark: '#ef4444', light: '#fecaca', label: 'Red' },
    g: { dark: '#16a34a', light: '#bbf7d0', label: 'Green' },
    b: { dark: '#2563eb', light: '#93c5fd', label: 'Blue' },
  }
  const { dark, light, label } = palette[channel]
  const diffColor = '#f8fafc'

  const pad = { top: 22, bottom: 22, left: 10, right: 10 }
  const chartH = h - pad.top - pad.bottom
  const chartW = w - pad.left - pad.right

  // Title
  ctx.fillStyle = '#94a3b8'
  ctx.font = 'bold 12px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`${label} — Trắng: khác nhau · Màu kênh: giống nhau`, w / 2, 14)

  const barW = chartW / 256
  for (let i = 0; i < 256; i++) {
    const isDiff = cover[channel][i] !== stego[channel][i]
    const height = Math.max(cover[channel][i], stego[channel][i])
    const barH = (height / maxVal) * chartH
    if (barH <= 0) continue
    ctx.fillStyle = isDiff ? diffColor : dark
    ctx.fillRect(pad.left + i * barW + 0.5, pad.top + chartH - barH, Math.max(1, barW - 1), barH)
  }

  // X axis
  ctx.fillStyle = '#64748b'
  ctx.font = '9px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('0', pad.left, h - 7)
  ctx.fillText('255', pad.left + chartW, h - 7)
  ctx.fillText('Pixel value', pad.left + chartW / 2, h - 7)

  // Legend
  const ly = pad.top - 2
  ctx.fillStyle = light
  ctx.fillRect(w - 132, ly, 10, 10)
  ctx.fillStyle = '#94a3b8'
  ctx.font = '9px sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('Giống', w - 118, ly + 9)
  ctx.fillStyle = diffColor
  ctx.fillRect(w - 66, ly, 10, 10)
  ctx.fillStyle = '#94a3b8'
  ctx.fillText('Khác', w - 52, ly + 9)
}

function calculateMsePsnr(
  coverData: ImageData,
  stegoData: ImageData
): { mse: number; psnr: number } {
  const totalPixels = coverData.width * coverData.height
  let sumSq = 0
  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4
    const dr = coverData.data[idx] - stegoData.data[idx]
    const dg = coverData.data[idx + 1] - stegoData.data[idx + 1]
    const db = coverData.data[idx + 2] - stegoData.data[idx + 2]
    sumSq += dr * dr + dg * dg + db * db
  }
  const mse = sumSq / (totalPixels * 3)
  if (mse === 0) return { mse: 0, psnr: Infinity }
  const psnr = 20 * Math.log10(255 / Math.sqrt(mse))
  return { mse, psnr }
}

type RawImage = ImageBitmap | HTMLImageElement

/**
 * Đọc ảnh về dữ liệu pixel THÔ, không áp dụng color management
 * (gAMA/ICC profile). Browser mặc định hiệu chỉnh màu sắc khi decode qua
 * <img>, làm pixel bị biến đổi → MSE/PSNR so với ảnh stego bị sai.
 * `colorSpaceConversion: 'none'` giữ nguyên giá trị gốc như file.
 */
async function loadImage(file: File): Promise<RawImage> {
  try {
    return await createImageBitmap(file, { colorSpaceConversion: 'none' })
  } catch {
    // Fallback cho trình duyệt cũ không hỗ trợ tùy chọn này
    return new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = URL.createObjectURL(file)
    })
  }
}

function imageToData(img: RawImage): ImageData {
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(img, 0, 0)
  return ctx.getImageData(0, 0, img.width, img.height)
}

const CANVAS_SIZE = { w: 420, h: 220 }

function formatImageSizeBytes(size: number): string {
  const bytes = size.toLocaleString('en-US')

  if (size >= 1024 * 1024) {
    const mb = (size / (1024 * 1024)).toFixed(1)
    return `${mb} MB (${bytes} bytes)`
  }

  if (size >= 1024) {
    const kb = Math.floor(size / 1024)
    return `${kb} KB (${bytes} bytes)`
  }

  return `${size} bytes`
}

interface AnalyticsTabProps {
  initialPair?: AnalysisPair | null
}

export default function AnalyticsTab({ initialPair }: AnalyticsTabProps) {
  const [files, setFiles] = useState<CoverStego>({
    coverFile: null,
    stegoFile: null,
    coverPreview: null,
    stegoPreview: null,
  })
  const [metrics, setMetrics] = useState<{ mse: number; psnr: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loupeZoom, setLoupeZoom] = useState(4)
  const [loupePos, setLoupePos] = useState<{ x: number; y: number } | null>(null)

  const coverCanvasRef = useRef<HTMLCanvasElement>(null)
  const stegoCanvasRef = useRef<HTMLCanvasElement>(null)
  const redCanvasRef = useRef<HTMLCanvasElement>(null)
  const greenCanvasRef = useRef<HTMLCanvasElement>(null)
  const blueCanvasRef = useRef<HTMLCanvasElement>(null)
  const coverLoupeRef = useRef<HTMLCanvasElement>(null)
  const stegoLoupeRef = useRef<HTMLCanvasElement>(null)
  const loupeRaf = useRef<number | null>(null)

  const { coverFile, stegoFile, coverPreview, stegoPreview } = files

  // Nhận cặp ảnh từ tab Giấu tin (nút "Phân tích ngay")
  useEffect(() => {
    if (initialPair?.coverFile && initialPair?.stegoFile) {
      setFiles({
        coverFile: initialPair.coverFile,
        stegoFile: initialPair.stegoFile,
        coverPreview: URL.createObjectURL(initialPair.coverFile),
        stegoPreview: URL.createObjectURL(initialPair.stegoFile),
      })
      setMetrics(null)
      setError(null)
      setLoupePos(null)
    }
  }, [initialPair])

  async function analyze() {
    if (!coverFile || !stegoFile) return
    setError(null)
    setMetrics(null)

    try {
      const [coverImg, stegoImg] = await Promise.all([
        loadImage(coverFile),
        loadImage(stegoFile),
      ])

      const coverData = imageToData(coverImg)
      const stegoData = imageToData(stegoImg)

      if (
        coverData.width !== stegoData.width ||
        coverData.height !== stegoData.height
      ) {
        setError('Hai ảnh phải có cùng kích thước (cùng width x height)')
        return
      }

      const histCover = computeHistogram(coverData)
      const histStego = computeHistogram(stegoData)

      const allValues = [
        ...histCover.r, ...histCover.g, ...histCover.b,
        ...histStego.r, ...histStego.g, ...histStego.b,
      ]
      const maxVal = Math.max(...allValues, 1)

      if (coverCanvasRef.current) {
        drawHistogram(coverCanvasRef.current, histCover, 'Cover Image', maxVal)
      }
      if (stegoCanvasRef.current) {
        drawHistogram(stegoCanvasRef.current, histStego, 'Stego Image', maxVal)
      }

      if (redCanvasRef.current) {
        drawCombinedHistogram(redCanvasRef.current, histCover, histStego, 'r', maxVal)
      }
      if (greenCanvasRef.current) {
        drawCombinedHistogram(greenCanvasRef.current, histCover, histStego, 'g', maxVal)
      }
      if (blueCanvasRef.current) {
        drawCombinedHistogram(blueCanvasRef.current, histCover, histStego, 'b', maxVal)
      }

      const m = calculateMsePsnr(coverData, stegoData)
      setMetrics(m)
    } catch {
      setError('Không thể đọc ảnh. Vui lòng kiểm tra lại.')
    }
  }

  useEffect(() => {
    if (coverFile && stegoFile) {
      analyze()
    }
  }, [coverFile, stegoFile])

  function handleCoverChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (f) {
      setFiles((prev) => ({
        ...prev,
        coverFile: f,
        coverPreview: URL.createObjectURL(f),
      }))
      setMetrics(null)
      setError(null)
      setLoupePos(null)
    }
  }

  function handleStegoChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (f) {
      setFiles((prev) => ({
        ...prev,
        stegoFile: f,
        stegoPreview: URL.createObjectURL(f),
      }))
      setMetrics(null)
      setError(null)
      setLoupePos(null)
    }
  }

  /** Vẽ 2 kính lúp đồng thời trên Cover và Stego tại cùng tọa độ ảnh gốc. */
  const drawLoupePair = useCallback(
    (nat: { x: number; y: number }) => {
      const coverCanvas = coverLoupeRef.current
      const stegoCanvas = stegoLoupeRef.current
      const coverImg = document.getElementById('analytics-cover-img') as HTMLImageElement | null
      const stegoImg = document.getElementById('analytics-stego-img') as HTMLImageElement | null
      if (!coverCanvas || !stegoCanvas || !coverImg || !stegoImg || !coverImg.naturalWidth) return

      const LOUPE = 200
      const sw = LOUPE / loupeZoom
      const sh = LOUPE / loupeZoom

      const drawOne = (canvas: HTMLCanvasElement, img: HTMLImageElement) => {
        canvas.width = LOUPE
        canvas.height = LOUPE
        const ctx = canvas.getContext('2d')!
        ctx.clearRect(0, 0, LOUPE, LOUPE)
        ctx.beginPath()
        ctx.arc(LOUPE / 2, LOUPE / 2, LOUPE / 2, 0, Math.PI * 2)
        ctx.clip()
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, nat.x - sw / 2, nat.y - sh / 2, sw, sh, 0, 0, LOUPE, LOUPE)
      }

      drawOne(coverCanvas, coverImg)
      drawOne(stegoCanvas, stegoImg)
    },
    [loupeZoom]
  )

  function handleCoverMouseMove(e: React.MouseEvent) {
    const container = e.currentTarget as HTMLDivElement
    const rect = container.getBoundingClientRect()
    const img = document.getElementById('analytics-cover-img') as HTMLImageElement | null
    if (!img?.naturalWidth) return

    // Quy đổi tọa độ chuột (container) → tọa độ ảnh gốc (object-contain letterbox)
    const displayRatio = rect.width / rect.height
    const naturalRatio = img.naturalWidth / img.naturalHeight
    let offsetX = 0
    let offsetY = 0
    let drawW = rect.width
    let drawH = rect.height
    if (displayRatio > naturalRatio) {
      drawW = rect.height * naturalRatio
      offsetX = (rect.width - drawW) / 2
    } else {
      drawH = rect.width / naturalRatio
      offsetY = (rect.height - drawH) / 2
    }

    const relX = (e.clientX - rect.left - offsetX) / drawW
    const relY = (e.clientY - rect.top - offsetY) / drawH
    if (relX < 0 || relX > 1 || relY < 0 || relY > 1) {
      setLoupePos(null)
      return
    }

    const nat = {
      x: relX * img.naturalWidth,
      y: relY * img.naturalHeight,
    }
    // Vị trí hiển thị trong container (px) dùng để đặt kính lúp.
    // Clamp để kính lúp luôn nằm trọn bên trong khung (không bị cắt).
    const half = LOUPE / 2
    const loupeX = Math.max(half, Math.min(rect.width - half, offsetX + relX * drawW))
    const loupeY = Math.max(half, Math.min(rect.height - half, offsetY + relY * drawH))
    setLoupePos({ x: loupeX, y: loupeY })
    if (loupeRaf.current !== null) cancelAnimationFrame(loupeRaf.current)
    loupeRaf.current = requestAnimationFrame(() => drawLoupePair(nat))
  }

  function handleCoverMouseLeave() {
    setLoupePos(null)
  }

  const LOUPE = 200

  return (
    <div className="space-y-5">
      {initialPair?.source && (
        <div className="glass p-3 text-xs text-cyber-cyan border-cyan-500/40 flex items-center gap-2">
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Đã chuyển ảnh từ tab Giấu tin: <span className="mono">{initialPair.source}</span>
        </div>
      )}

      {/* Upload 2 ảnh */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="glass p-5">
          <p className="panel-title mb-3">Ảnh gốc (Cover Image)</p>
          <input
            type="file"
            accept="image/png,image/jpeg,image/jpg"
            onChange={handleCoverChange}
            className="file-cyber"
          />
          {coverFile && (
            <p className="mt-2 text-xs text-slate-400">
              Dung lượng ảnh: <span className="mono text-cyan-300">{formatImageSizeBytes(coverFile.size)} </span>
            </p>
          )}
          {coverPreview && (
            <div
              className="relative mt-3 rounded-lg overflow-hidden border border-cyber-blue/20 cursor-crosshair"
              onMouseMove={handleCoverMouseMove}
              onMouseLeave={handleCoverMouseLeave}
            >
              <img
                id="analytics-cover-img"
                src={coverPreview}
                alt="Cover"
                className="w-full object-contain max-h-56"
                draggable={false}
              />
              {loupePos && (
                <canvas
                  ref={coverLoupeRef}
                  width={LOUPE}
                  height={LOUPE}
                  className="absolute rounded-full border-2 border-cyber-cyan pointer-events-none"
                  style={{
                    left: loupePos.x,
                    top: loupePos.y,
                    width: LOUPE,
                    height: LOUPE,
                    transform: 'translate(-50%, -50%)',
                    boxShadow: '0 0 24px rgba(0,0,0,0.6), 0 0 0 3px rgba(34,211,238,0.25)',
                  }}
                />
              )}
            </div>
          )}
        </div>

        <div className="glass p-5">
          <p className="panel-title mb-3">Ảnh sau giấu tin (Stego Image)</p>
          <input
            type="file"
            accept="image/png"
            onChange={handleStegoChange}
            className="file-cyber"
          />
          {stegoFile && (
            <p className="mt-2 text-xs text-slate-400">
              Dung lượng ảnh: <span className="mono text-emerald-300">{formatImageSizeBytes(stegoFile.size)}</span>
            </p>
          )}
          {stegoPreview && (
            <div className="relative mt-3 rounded-lg overflow-hidden border border-cyber-blue/20">
              <img
                id="analytics-stego-img"
                src={stegoPreview}
                alt="Stego"
                className="w-full object-contain max-h-56"
                draggable={false}
              />
              {loupePos && (
                <canvas
                  ref={stegoLoupeRef}
                  width={LOUPE}
                  height={LOUPE}
                  className="absolute rounded-full border-2 border-emerald-400 pointer-events-none"
                  style={{
                    left: loupePos.x,
                    top: loupePos.y,
                    width: LOUPE,
                    height: LOUPE,
                    transform: 'translate(-50%, -50%)',
                    boxShadow: '0 0 24px rgba(0,0,0,0.6), 0 0 0 3px rgba(52,211,153,0.25)',
                  }}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Side-by-Side Loupe */}
      {(coverPreview || stegoPreview) && (
        <div className="glass p-5">
          <p className="panel-title mb-3">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" strokeWidth="2" />
              <path strokeLinecap="round" strokeWidth="2" d="M20 20l-3.5-3.5" />
            </svg>
            Side-by-Side Loupe
          </p>
          <p className="text-xs text-slate-500 mb-3">
            Di chuột lên ảnh Cover — kính lúp sẽ hiện đồng thời trên cả hai ảnh tại cùng tọa độ.
            Bạn sẽ thấy 2 vùng zoom giống hệt nhau, chứng minh mắt thường khó phát hiện sự khác biệt.
          </p>
          <div className="flex items-center gap-3 max-w-md">
            <span className="text-xs text-slate-500">1×</span>
            <input
              type="range"
              min="2"
              max="500"
              step="0.5"
              value={loupeZoom}
              onChange={(e) => setLoupeZoom(Number(e.target.value))}
              className="slider-cyber"
            />
            <span className="text-xs text-slate-500">{loupeZoom}×</span>
          </div>
        </div>
      )}

      {(!coverFile || !stegoFile) && (
        <div className="glass p-4 text-amber-300 text-sm text-center border-amber-500/30 bg-amber-500/5">
          Vui lòng tải lên cả ảnh gốc và ảnh stego để phân tích
        </div>
      )}

      {error && (
        <div className="glass p-4 text-rose-300 text-sm border-rose-500/30 bg-rose-500/5">
          {error}
        </div>
      )}

      {/* Phân tích Biểu đồ Histogram */}
      {coverFile && stegoFile && (
        <>
          {/* Biểu đồ Histogram */}
          <div className="glass p-5">
            <h3 className="panel-title mb-4 text-center justify-center">
              Biểu đồ Histogram RGB
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <canvas
                  ref={coverCanvasRef}
                  width={CANVAS_SIZE.w}
                  height={CANVAS_SIZE.h}
                  className="hist-canvas"
                />
                <p className="mt-2 text-center text-xs font-medium text-cyan-300">Ảnh gốc (Cover)</p>
              </div>
              <div>
                <canvas
                  ref={stegoCanvasRef}
                  width={CANVAS_SIZE.w}
                  height={CANVAS_SIZE.h}
                  className="hist-canvas"
                />
                <p className="mt-2 text-center text-xs font-medium text-emerald-300">Ảnh giấu tin (Stego)</p>
              </div>
            </div>
          </div>
          
          {/* Biểu đồ Histogram kết hợp */}
          <div className="glass p-5">
            <p className="panel-title mb-1">Biểu đồ Histogram kết hợp</p>
            <p className="text-xs text-slate-500 mb-4">
              Mỗi cột là một giá trị điểm ảnh (0–255) của từng kênh màu. Cột có số lượng điểm ảnh giữa
              Cover và Stego <span className="text-slate-300">khác nhau</span> sẽ được tô{' '}
              <span className="text-slate-100 font-semibold">màu trắng</span>, còn lại giữ màu bình thường (RGB).
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <canvas ref={redCanvasRef} width={CANVAS_SIZE.w} height={CANVAS_SIZE.h} className="hist-canvas" />
                <p className="mt-2 text-center text-xs font-medium text-rose-300">Kênh Đỏ (Red)</p>
              </div>
              <div>
                <canvas ref={greenCanvasRef} width={CANVAS_SIZE.w} height={CANVAS_SIZE.h} className="hist-canvas" />
                <p className="mt-2 text-center text-xs font-medium text-emerald-300">Kênh Lục (Green)</p>
              </div>
              <div>
                <canvas ref={blueCanvasRef} width={CANVAS_SIZE.w} height={CANVAS_SIZE.h} className="hist-canvas" />
                <p className="mt-2 text-center text-xs font-medium text-sky-300">Kênh Lam (Blue)</p>
              </div>
            </div>
          </div>

          {/* Metrics */}
          {metrics && (
            <div className="glass p-5">
              <p className="panel-title mb-3">Chỉ số đánh giá</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="glass-pill rounded-lg p-4 text-center">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">MSE</p>
                  <p className="text-2xl font-bold mono text-sky-400">
                    {metrics.mse.toFixed(6)}
                  </p>
                </div>
                <div className="glass-pill rounded-lg p-4 text-center">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">PSNR</p>
                  <p className="text-2xl font-bold mono text-emerald-400">
                    {metrics.psnr === Infinity ? '∞' : `${metrics.psnr.toFixed(2)} dB`}
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-400 mt-3 text-center">
                {metrics.psnr === Infinity
                  ? '✓ Hai ảnh giống hệt nhau (MSE = 0)'
                  : metrics.psnr > 40
                  ? '✓ Chất lượng tốt, mắt thường khó phát hiện'
                  : metrics.psnr > 30
                  ? '⚠ Chấp nhận được, có thể thấy nhiễu nhẹ'
                  : '✗ Chất lượng kém, dễ bị phát hiện'}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
