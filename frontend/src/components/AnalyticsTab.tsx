import { useRef, useEffect, useState, type ChangeEvent } from 'react'

interface HistogramData {
  r: number[]
  g: number[]
  b: number[]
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
  const barW = w / 256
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
  for (let ci = 0; ci < 3; ci++) {
    ctx.fillStyle = colors[ci][0]
    ctx.globalAlpha = 0.7
    for (let i = 0; i < 256; i++) {
      const barH = (channels[ci][i] / maxVal) * chartH
      const x = pad.left + i * barW * (chartW / 256) + 1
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

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = URL.createObjectURL(file)
  })
}

function imageToData(img: HTMLImageElement): ImageData {
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const ctx = c.getContext('2d')!
  ctx.drawImage(img, 0, 0)
  return ctx.getImageData(0, 0, img.width, img.height)
}

const CANVAS_SIZE = { w: 400, h: 200 }

export default function AnalyticsTab() {
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [stegoFile, setStegoFile] = useState<File | null>(null)
  const [coverPreview, setCoverPreview] = useState<string | null>(null)
  const [stegoPreview, setStegoPreview] = useState<string | null>(null)
  const [metrics, setMetrics] = useState<{ mse: number; psnr: number } | null>(null)
  const [rawBytes, setRawBytes] = useState('')
  const [payloadBytes, setPayloadBytes] = useState('')
  const [error, setError] = useState<string | null>(null)

  const coverCanvasRef = useRef<HTMLCanvasElement>(null)
  const stegoCanvasRef = useRef<HTMLCanvasElement>(null)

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
      setCoverFile(f)
      setCoverPreview(URL.createObjectURL(f))
      setMetrics(null)
      setError(null)
    }
  }

  function handleStegoChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (f) {
      setStegoFile(f)
      setStegoPreview(URL.createObjectURL(f))
      setMetrics(null)
      setError(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Upload 2 ảnh */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Ảnh gốc (Cover Image)
          </label>
          <input
            type="file"
            accept="image/png,image/jpeg,image/jpg"
            onChange={handleCoverChange}
            className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
          />
          {coverPreview && (
            <img
              src={coverPreview}
              alt="Cover"
              className="mt-3 w-full rounded-lg border border-gray-200 max-h-48 object-contain"
            />
          )}
        </div>

        <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Ảnh sau giấu tin (Stego Image)
          </label>
          <input
            type="file"
            accept="image/png"
            onChange={handleStegoChange}
            className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
          />
          {stegoPreview && (
            <img
              src={stegoPreview}
              alt="Stego"
              className="mt-3 w-full rounded-lg border border-gray-200 max-h-48 object-contain"
            />
          )}
        </div>
      </div>

      {/* Compression info inputs */}
      <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
        <h3 className="text-sm font-medium text-gray-700 mb-3">Thông tin nén (tùy chọn)</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              Kích thước text gốc (bytes)
            </label>
            <input
              type="number"
              min="0"
              value={rawBytes}
              onChange={(e) => setRawBytes(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="VD: 1500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              Kích thước payload sau nén (bytes)
            </label>
            <input
              type="number"
              min="0"
              value={payloadBytes}
              onChange={(e) => setPayloadBytes(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="VD: 800"
            />
          </div>
        </div>
      </div>

      {(!coverFile || !stegoFile) && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-yellow-700 text-sm text-center">
          Vui lòng tải lên cả ảnh gốc và ảnh stego để phân tích
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Biểu đồ Histogram */}
      {coverFile && stegoFile && (
        <>
          <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
            <h3 className="text-sm font-medium text-gray-700 mb-4 text-center">
              Biểu đồ Histogram RGB
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <canvas
                  ref={coverCanvasRef}
                  width={CANVAS_SIZE.w}
                  height={CANVAS_SIZE.h}
                  className="w-full border border-gray-200 rounded-lg"
                />
              </div>
              <div>
                <canvas
                  ref={stegoCanvasRef}
                  width={CANVAS_SIZE.w}
                  height={CANVAS_SIZE.h}
                  className="w-full border border-gray-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Metrics */}
          {metrics && (
            <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
              <h3 className="text-sm font-medium text-gray-700 mb-4">
                Chỉ số đánh giá
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-blue-50 rounded-lg p-4 text-center">
                  <p className="text-xs text-gray-500 uppercase tracking-wide">MSE</p>
                  <p className="text-2xl font-bold text-blue-700">
                    {metrics.mse.toFixed(6)}
                  </p>
                </div>
                <div className="bg-green-50 rounded-lg p-4 text-center">
                  <p className="text-xs text-gray-500 uppercase tracking-wide">PSNR</p>
                  <p className="text-2xl font-bold text-green-700">
                    {metrics.psnr === Infinity ? '∞' : `${metrics.psnr.toFixed(2)} dB`}
                  </p>
                </div>
              </div>
              <p className="text-xs text-gray-400 mt-3 text-center">
                {metrics.psnr === Infinity
                  ? '✅ Hai ảnh giống hệt nhau (MSE = 0)'
                  : metrics.psnr > 40
                  ? '✅ Chất lượng tốt, mắt thường khó phát hiện'
                  : metrics.psnr > 30
                  ? '⚠️ Chấp nhận được, có thể thấy nhiễu nhẹ'
                  : '❌ Chất lượng kém, dễ bị phát hiện'}
              </p>

              {/* Compression info */}
              {rawBytes && payloadBytes && Number(rawBytes) > 0 && Number(payloadBytes) > 0 && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <h4 className="text-sm font-medium text-gray-600 mb-3">Thông tin nén</h4>
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div>
                      <p className="text-xs text-gray-500">Kích thước gốc</p>
                      <p className="text-lg font-bold text-gray-700">{Number(rawBytes).toLocaleString()} B</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Payload sau nén</p>
                      <p className="text-lg font-bold text-gray-700">{Number(payloadBytes).toLocaleString()} B</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Tỷ lệ nén (CR)</p>
                      <p className="text-lg font-bold text-indigo-700">
                        {((Number(payloadBytes) / Number(rawBytes)) * 100).toFixed(1)}%
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
