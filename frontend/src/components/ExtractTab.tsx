import { useState, useRef, useEffect, type FormEvent, type ChangeEvent, type DragEvent } from 'react'
import { extractImage } from '../api/steganography'
import type { ExtractResponse } from '../types'
import Stepper from './Stepper'
import ZoomableImage from './ZoomableImage'

const EXTRACT_STEPS = [
  { id: 'upload', label: 'Upload', icon: <UploadIcon /> },
  { id: 'extract', label: 'Extract', icon: <ExtractIcon /> },
  { id: 'decrypt', label: 'Decrypt', icon: <DecryptIcon /> },
  { id: 'done', label: 'Done', icon: <DoneIcon /> },
]

/** Chuẩn hóa trước khi so sánh: bỏ khoảng trắng 2 đầu, đồng bộ xuống dòng
 * (CRLF/CR → LF) để cùng 1 nội dung copy-paste không bị lệch vì ký tự dòng mới. */
function normalizeText(s: string): string {
  return s.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
}

/** So sánh hai chuỗi — trả về tỷ lệ tương đồng (0..1) theo Levenshtein. */
function similarity(a: string, b: string): number {
  a = normalizeText(a)
  b = normalizeText(b)
  if (a === b) return 1
  if (!a.length || !b.length) return 0
  const s = a.length <= b.length ? [a, b] : [b, a]
  const [short, long] = s
  let prev = Array.from({ length: short.length + 1 }, (_, i) => i)
  let curr = new Array(short.length + 1)
  for (let j = 1; j <= long.length; j++) {
    curr[0] = j
    for (let i = 1; i <= short.length; i++) {
      const cost = short[i - 1] === long[j - 1] ? 0 : 1
      curr[i] = Math.min(prev[i] + 1, curr[i - 1] + 1, prev[i - 1] + cost)
    }
    ;[prev, curr] = [curr, prev]
  }
  const maxLen = Math.max(a.length, b.length)
  return 1 - prev[short.length] / maxLen
}

export default function ExtractTab() {
  const [image, setImage] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [secretKey, setSecretKey] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ExtractResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)

  // Stepper state
  const [activeStep, setActiveStep] = useState(-1)
  const [completedStep, setCompletedStep] = useState(-1)
  const [progressPct, setProgressPct] = useState(0)
  const stepperTimers = useRef<number[]>([])

  // Text comparison
  const [compareText, setCompareText] = useState('')
  const [compareResult, setCompareResult] = useState<{ pct: number; verdict: string } | null>(null)

  useEffect(() => {
    return () => stepperTimers.current.forEach((id) => window.clearInterval(id))
  }, [])

  function handleImage(file: File) {
    setImage(file)
    setImagePreview(URL.createObjectURL(file))
    setResult(null)
    setError(null)
    setCompareText('')
    setCompareResult(null)
    stepperTimers.current.forEach((id) => window.clearInterval(id))
    stepperTimers.current = []
    // Đánh dấu bước "Upload" đã hoàn thành khi chọn/drop ảnh.
    setActiveStep(0)
    setCompletedStep(0)
    setProgressPct(0)
  }

  function handleImageChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) handleImage(file)
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) handleImage(file)
  }

  /** Thời gian tối thiểu hiển thị trạng thái "đang xử lý" để tiến độ luôn được thấy rõ. */
  const MIN_PROCESSING_MS = 1200

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!image) return

    setLoading(true)
    setError(null)
    setResult(null)
    setCompareResult(null)

    setProgressPct(5)
    setCompletedStep(0)
    setActiveStep(1)

    // Tiến độ chạy theo thời gian thực (elapsed) — không bị clear sớm khi API nhanh.
    const start = Date.now()
    const iv = window.setInterval(() => {
      const elapsed = Date.now() - start
      setActiveStep(elapsed >= 600 ? 2 : 1) // Decrypt at 600ms
      setCompletedStep(elapsed >= 600 ? 1 : 0)
      setProgressPct(Math.min(92, Math.round((elapsed / 2500) * 100)))
    }, 200)
    stepperTimers.current.push(iv)

    try {
      const res = await extractImage(image, secretKey || undefined)
      const elapsed = Date.now() - start
      if (elapsed < MIN_PROCESSING_MS) {
        await new Promise((r) => setTimeout(r, MIN_PROCESSING_MS - elapsed))
      }
      window.clearInterval(iv)
      setProgressPct(100)
      setActiveStep(3)
      setCompletedStep(3)
      setResult(res)
    } catch (err) {
      window.clearInterval(iv)
      setProgressPct(0)
      setActiveStep(-1)
      setCompletedStep(-1)
      setError(err instanceof Error ? err.message : 'Lỗi không xác định')
    } finally {
      setLoading(false)
    }
  }

  function handleCompare() {
    if (!result || !compareText.trim()) return
    const pct = similarity(result.secret_text, compareText)
    setCompareResult({
      pct,
      verdict:
        pct >= 0.95
          ? '✓ Khớp — thông điệp giống hệt nhau'
          : pct >= 0.7
          ? '⚠ Gần khớp — có thể có sai lệch nhỏ'
          : '✗ Không khớp — thông điệp khác nhau',
    })
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-stretch gap-5">
      {/* Cột nội dung chính */}
      <div className="flex-1 min-w-0 space-y-5">
      {/* Stepper ngang — chỉ hiện trên màn hình nhỏ */}
      <div className="lg:hidden">
        <Stepper
          steps={EXTRACT_STEPS}
          activeIndex={activeStep}
          completedIndex={completedStep}
          processing={loading}
          progressPct={progressPct}
        />
      </div>

      {/* Ảnh stego */}
      <div className="glass p-5">
        <p className="panel-title mb-3">
          <span>01</span> Ảnh chứa tin mật (Stego Image)
        </p>
        <div
          className={`dropzone p-6 text-center cursor-pointer ${dragOver ? 'dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => (document.getElementById('extract-input') as HTMLInputElement)?.click()}
        >
          <input
            id="extract-input"
            type="file"
            accept="image/png"
            onChange={handleImageChange}
            className="hidden"
          />
          <svg className="w-10 h-10 mx-auto text-emerald-400/70 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <p className="text-sm text-slate-300">
            Kéo thả ảnh stego hoặc <span className="text-emerald-400 underline">chọn file</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">PNG</p>
        </div>
        {imagePreview && (
          <div className="mt-4">
            <ZoomableImage src={imagePreview} alt="Stego image" className="max-h-64" dimOnZoom />
          </div>
        )}
      </div>

      {/* Khóa */}
      <div className="glass p-5">
        <p className="panel-title mb-3">
          <span>02</span> Khóa bảo mật
        </p>
        <input
          type="text"
          value={secretKey}
          onChange={(e) => setSecretKey(e.target.value)}
          className="input-cyber mono"
          placeholder="Để trống nếu dùng khóa tự sinh từ ảnh"
        />
        <p className="text-xs text-slate-500 mt-2">
          Nhập khóa nếu ảnh được giấu bằng khóa tùy chỉnh, ngược lại để trống
        </p>
      </div>

      {/* Button */}
      <button
        type="submit"
        disabled={!image || loading}
        className="w-full btn-success py-3.5 px-6 rounded-xl font-semibold"
      >
        {loading ? (
          <span className="flex items-center justify-center gap-2">
            <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Đang trích xuất...
          </span>
        ) : (
          <span className="flex items-center justify-center gap-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0zM12 8a4 4 0 100 8 4 4 0 000-8zm8 4a8 8 0 11-16 0 8 8 0 0116 0z" />
            </svg>
            Trích xuất tin mật
          </span>
        )}
      </button>

      {/* Error */}
      {error && (
        <div className="glass p-4 text-rose-300 text-sm border-rose-500/30 bg-rose-500/5">
          <div className="flex items-start gap-2">
            <svg className="w-5 h-5 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="whitespace-pre-wrap">{error}</span>
          </div>
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="space-y-5 animate-fade-in-up">
          <div className="glass p-4 text-emerald-300 text-sm border-emerald-500/30 bg-emerald-500/5 flex items-center gap-2">
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {result.message}
            <span className="ml-auto text-xs text-slate-400 flex items-center gap-1">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {(result.extraction_time_ms / 1000).toFixed(2)}s
            </span>
          </div>

          {/* Thời gian trích xuất */}
          <div className="glass p-5">
            <p className="panel-title mb-3">Hiệu suất trích xuất</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center">
              <InfoBox label="Thời gian trích xuất" value={`${(result.extraction_time_ms / 1000).toFixed(2)}s`} color="text-emerald-400" />
              <InfoBox
                label="Kích thước thông điệp"
                value={`${new TextEncoder().encode(result.secret_text).length} B`}
              />
              <InfoBox
                label="PSNR Check"
                value={result.psnr_check ? `${result.psnr_check.psnr} dB` : '—'}
              />
            </div>
          </div>

          {/* Thông điệp đã trích xuất */}
          <div className="glass p-5">
            <p className="panel-title mb-3">Thông điệp đã trích xuất</p>
            <div className="bg-black/30 border border-cyber-blue/20 rounded-lg p-4 whitespace-pre-wrap break-words text-slate-100 max-h-64 overflow-y-auto">
              {result.secret_text || <span className="text-slate-500">(Trống)</span>}
            </div>
          </div>

          {/* Công cụ so sánh text */}
          <div className="glass p-5 border-cyan-500/40">
            <p className="panel-title mb-3">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h8M8 8h5m-1 12h8V8a2 2 0 00-2-2h-5M4 8v12a1 1 0 001 1h5M7 4h9a1 1 0 011 1v3" />
              </svg>
              So sánh văn bản
            </p>
            <p className="text-xs text-slate-500 mb-3">
              Nhập văn bản bạn mong đợi để đối chiếu với thông điệp vừa trích xuất.
            </p>
            <textarea
              value={compareText}
              onChange={(e) => setCompareText(e.target.value)}
              rows={12}
              className="input-cyber resize-none max-h-64 overflow-y-auto"
              placeholder="Dán hoặc nhập văn bản cần so sánh..."
            />
            <button
              type="button"
              onClick={handleCompare}
              disabled={!compareText.trim()}
              className="mt-3 btn-outline-cyber inline-flex items-center gap-2 py-2.5 px-5 rounded-xl font-medium text-sm"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 6l3 1m0 0L5 14a2 2 0 002 2h10a2 2 0 002-2l-1-7m-10 1l2-4m2 4v5m-4-1h8m-8-4l-2 4m8-4l2 4m-4-4l2-4" />
              </svg>
              So sánh
            </button>

            {compareResult && (
              <div className="mt-4 space-y-3">
                <div className="relative">
                  <div className="bg-black/30 rounded-lg h-6 overflow-hidden border border-cyber-blue/20">
                    <div
                      className={`h-full transition-all duration-500 ${
                        compareResult.pct >= 0.7
                          ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                          : 'bg-gradient-to-r from-rose-400 to-orange-400'
                      }`}
                      style={{ width: `${Math.round(compareResult.pct * 100)}%` }}
                    />
                  </div>
                  <span
                    className="absolute top-1/2 mono text-xs font-bold text-white px-1.5 py-0.5 rounded-md bg-black/80 border border-cyber-cyan/40 shadow-[0_0_10px_rgba(34,211,238,0.3)] pointer-events-none"
                    style={{
                      left: `${Math.min(Math.max(Math.round(compareResult.pct * 100), 7), 97)}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                  >
                    {Math.round(compareResult.pct * 100)}%
                  </span>
                </div>
                <p
                  className={`text-sm ${
                    compareResult.pct >= 0.7 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {compareResult.verdict}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      </div>{/* /cột nội dung chính */}

      {/* Thanh progress dọc bên phải — bám theo khi cuộn */}
      <aside className="hidden lg:block w-44 shrink-0">
        <div className="sticky top-24">
          <Stepper
            steps={EXTRACT_STEPS}
            activeIndex={activeStep}
            completedIndex={completedStep}
            vertical
            processing={loading}
            progressPct={progressPct}
          />
        </div>
      </aside>
    </form>
  )
}

/* ─── Helpers ───────────────────────────────────────────────────────────── */

function InfoBox({
  label,
  value,
  color = 'text-slate-200',
}: {
  label: string
  value: string
  color?: string
}) {
  return (
    <div className="glass-pill rounded-lg p-3">
      <p className="text-[10px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`text-base font-semibold mono mt-0.5 ${color}`}>{value}</p>
    </div>
  )
}

/* ─── Icons ─────────────────────────────────────────────────────────────── */

function UploadIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
    </svg>
  )
}

function ExtractIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
    </svg>
  )
}

function DecryptIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
    </svg>
  )
}

function DoneIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
    </svg>
  )
}
