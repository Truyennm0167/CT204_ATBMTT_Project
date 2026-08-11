import { useState, useRef, useEffect, type FormEvent, type ChangeEvent, type DragEvent } from 'react'
import { checkCapacity, embedImage } from '../api/steganography'
import type { EmbedResponse, EmbedMode, CapacityResponse } from '../types'
import type { AnalysisPair } from '../App'
import Stepper from './Stepper'
import ZoomableImage from './ZoomableImage'
import { readSecretFile } from '../utils/readSecretFile'

interface EmbedTabProps {
  onAnalyze: (pair: AnalysisPair) => void
}

const EMBED_STEPS = [
  { id: 'upload', label: 'Upload', icon: <UploadIcon /> },
  { id: 'compress', label: 'Compress', icon: <CompressIcon /> },
  { id: 'encrypt', label: 'Encrypt', icon: <EncryptIcon /> },
  { id: 'embed', label: 'Embed', icon: <EmbedIcon /> },
  { id: 'done', label: 'Done', icon: <DoneIcon /> },
]

function dataUrlToFile(dataUrl: string, name: string): Promise<File> {
  return fetch(dataUrl)
    .then((res) => res.blob())
    .then((blob) => new File([blob], name, { type: 'image/png' }))
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

function formatImageSize(bytes: number): string {
  const raw = bytes.toLocaleString('en-US')
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`
  }
  if (bytes >= 1024) {
    return `${Math.floor(bytes / 1024)} KB`
  }
  return `${raw} bytes`
}

function normalizeFormTextNewlines(text: string): string {
  // FormData cho text field sẽ chuẩn hóa line ending về CRLF trước khi gửi.
  return text.replace(/\r\n|\r|\n/g, '\r\n')
}

export default function EmbedTab({ onAnalyze }: EmbedTabProps) {
  const [image, setImage] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [imageDims, setImageDims] = useState<{ w: number; h: number } | null>(null)
  const [capacity, setCapacity] = useState<CapacityResponse | null>(null)
  const [secretText, setSecretText] = useState('')
  const [secretFileName, setSecretFileName] = useState<string | null>(null)
  const [secretKey, setSecretKey] = useState('')
  const [mode, setMode] = useState<EmbedMode>('improved')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<EmbedResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [overlayAlpha, setOverlayAlpha] = useState(100)

  // Stepper state
  const [activeStep, setActiveStep] = useState(-1)
  const [completedStep, setCompletedStep] = useState(-1)
  const [progressPct, setProgressPct] = useState(0)
  const stepperTimers = useRef<number[]>([])

  const secretFileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    return () => {
      stepperTimers.current.forEach((id) => window.clearInterval(id))
    }
  }, [])

  function resetStepper() {
    stepperTimers.current.forEach((id) => window.clearInterval(id))
    stepperTimers.current = []
    setActiveStep(-1)
    setCompletedStep(-1)
    setProgressPct(0)
  }

  async function handleImage(file: File) {
    setImage(file)
    setImagePreview(URL.createObjectURL(file))
    setResult(null)
    setError(null)
    setCapacity(null)
    resetStepper()
    // Đánh dấu bước "Upload" đã hoàn thành khi chọn/drop ảnh.
    setActiveStep(0)
    setCompletedStep(0)

    const img = new Image()
    img.onload = () => setImageDims({ w: img.naturalWidth, h: img.naturalHeight })
    img.src = URL.createObjectURL(file)

    try {
      const cap = await checkCapacity(file)
      setCapacity(cap)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không kiểm tra được sức chứa')
    }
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

  async function handleSecretFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setSecretFileName(file.name)
    try {
      const text = await readSecretFile(file)
      setSecretText(text)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không đọc được file thông điệp')
    }
    if (secretFileRef.current) secretFileRef.current.value = ''
  }

  const secretBytes = new TextEncoder().encode(secretText).length
  const submitSecretBytes = new TextEncoder().encode(
    normalizeFormTextNewlines(secretText)
  ).length
  const overCapacity =
    !!capacity && submitSecretBytes > capacity.capacity.max_payload_bytes
  const keyValid = secretKey === '' || secretKey.length >= 4
  const canSubmit =
    !!image && !!secretText.trim() && keyValid && !loading && !overCapacity

  /** Thời gian tối thiểu hiển thị trạng thái "đang xử lý" để tiến độ luôn được thấy rõ. */
  const MIN_PROCESSING_MS = 1200

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!image || !secretText.trim()) return
    if (overCapacity) {
      setError('Tin nhắn vượt quá sức chứa tối đa của ảnh. Vui lòng rút ngắn thông điệp hoặc chọn ảnh lớn hơn.')
      return
    }

    setLoading(true)
    setError(null)
    setResult(null)

    // Chạy stepper: Upload(done) -> Compress -> Encrypt -> Embed
    setProgressPct(5)
    setCompletedStep(0)
    setActiveStep(1)

    // Tiến độ chạy theo thời gian thực (elapsed) — không bị clear sớm khi API nhanh.
    const start = Date.now()
    const milestones = [
      { at: 600, active: 2, completed: 1 }, // Encrypt
      { at: 1600, active: 3, completed: 2 }, // Embed
    ]
    const iv = window.setInterval(() => {
      const elapsed = Date.now() - start
      let act = 1
      let comp = 0
      for (const m of milestones) {
        if (elapsed >= m.at) {
          act = m.active
          comp = m.completed
        }
      }
      setActiveStep(act)
      setCompletedStep(comp)
      setProgressPct(Math.min(92, Math.round((elapsed / 2500) * 100)))
    }, 200)
    stepperTimers.current.push(iv)

    try {
      const res = await embedImage(image, secretText, mode, secretKey || undefined)
      // Hoàn tất tất cả bước
      const elapsed = Date.now() - start
      if (elapsed < MIN_PROCESSING_MS) {
        await new Promise((r) => setTimeout(r, MIN_PROCESSING_MS - elapsed))
      }
      window.clearInterval(iv)
      setProgressPct(100)
      setActiveStep(4)
      setCompletedStep(4)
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

  async function handleAnalyze() {
    if (!image || !result) return
    const stegoFile = await dataUrlToFile(result.stego_image_base64, 'stego_image.png')
    onAnalyze({
      coverFile: image,
      stegoFile,
      source: image.name,
    })
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-stretch gap-5">
      {/* Cột nội dung chính */}
      <div className="flex-1 min-w-0 space-y-5">
      {/* Stepper ngang — chỉ hiện trên màn hình nhỏ */}
      <div className="lg:hidden">
        <Stepper
          steps={EMBED_STEPS}
          activeIndex={activeStep}
          completedIndex={completedStep}
          processing={loading}
          progressPct={progressPct}
        />
      </div>

      {/* ── Bước 1: Ảnh cover ─────────────────────────────────────── */}
      <div className="glass p-5">
        <p className="panel-title mb-3">
          <span>01</span> Ảnh gốc (Cover Image)
        </p>
        <div
          className={`dropzone p-6 text-center cursor-pointer ${dragOver ? 'dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => (document.getElementById('cover-input') as HTMLInputElement)?.click()}
        >
          <input
            id="cover-input"
            type="file"
            accept="image/png,image/jpeg,image/jpg"
            onChange={handleImageChange}
            className="hidden"
          />
          <svg className="w-10 h-10 mx-auto text-cyber-cyan/70 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <p className="text-sm text-slate-300">
            Kéo thả ảnh vào đây hoặc <span className="text-cyber-cyan underline">chọn file</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">PNG / JPG</p>
        </div>

        {imageDims && (
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-4 gap-2 text-center">
            <StatBox label="Kích thước" value={`${imageDims.w}×${imageDims.h}`} />
            <StatBox label="Định dạng" value={image ? image.type.split('/')[1].toUpperCase() : '—'} />
            <StatBox
              label="Dung lượng ảnh"
              value={image ? formatImageSize(image.size) : '—'}
            />
            <StatBox
              label="Sức chứa tối đa"
              value={
                capacity
                  ? `${formatBytes(capacity.capacity.max_payload_bytes)}`
                  : '—'
              }
              highlight
            />
          </div>
        )}

        {imagePreview && (
          <div className="mt-4">
            <img src={imagePreview} alt="Cover preview" className="max-h-64 mx-auto rounded-lg border border-cyber-blue/20" />
            {/* <ZoomableImage
              src={imagePreview}
              alt="Cover image"
              className="max-h-64"
              dimOnZoom
            /> */}
          </div>
        )}
      </div>

      {!image && (
        <div className="glass p-5 text-center text-sm text-slate-400 border-cyan-500/30 bg-cyan-500/5">
          Vui lòng tải lên ảnh gốc (Cover Image) trước để kích hoạt các bước tiếp theo.
        </div>
      )}

      {/* ── Bước 2: Thông điệp bí mật ───────────────────────────────── */}
      {image && (
      <div className="glass p-5">
        <p className="panel-title mb-3">
          <span>02</span> Thông điệp bí mật
        </p>
        <textarea
          value={secretText}
          onChange={(e) => setSecretText(e.target.value)}
          rows={4}
          className="input-cyber resize-none"
          placeholder="Nhập nội dung cần giấu..."
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            ref={secretFileRef}
            type="file"
            accept=".txt,.doc,.docx"
            onChange={handleSecretFileChange}
            className="file-cyber"
          />
          {secretFileName && (
            <span className="text-xs text-cyber-cyan flex items-center gap-1">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              {secretFileName}
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500 mt-2">
          Hỗ trợ tải lên file <code>.txt</code>, <code>.doc</code>, <code>.docx</code> — nội dung sẽ được
          tự động điền vào ô trên.
        </p>

        {capacity && (
          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
            <span className="text-slate-400">
              Độ dài tin nhắn: <span className="mono text-slate-200">{submitSecretBytes} B</span>
            </span>
            {/* {submitSecretBytes !== secretBytes && (
              <span className="text-slate-400">
                Khi gửi lên server: <span className="mono text-slate-200">{submitSecretBytes} B</span>
              </span>
            )} */}
            <span className="text-slate-400">
              Sức chứa tối đa: <span className="mono text-cyber-cyan">{formatBytes(capacity.capacity.max_payload_bytes)}</span>
            </span>
            {overCapacity ? (
              <span className="text-rose-400 text-xs px-2 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30">
                ⚠ Tin nhắn vượt quá sức chứa của ảnh!
              </span>
            ) : (
              secretBytes > 0 && (
                <span className="text-emerald-400 text-xs px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                  ✓ Vừa với sức chứa
                </span>
              )
            )}
          </div>
        )}
      </div>
      )}

      {/* ── Bước 3: Khóa & Chế độ ───────────────────────────────────── */}
      {image && (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="glass p-5">
          <p className="panel-title mb-3">
            <span>03</span> Khóa bảo mật
          </p>
          <input
            type="text"
            value={secretKey}
            onChange={(e) => setSecretKey(e.target.value)}
            className="input-cyber mono"
            placeholder="Để trống để tự sinh từ ảnh"
          />
          {secretKey !== '' && secretKey.length < 4 ? (
            <p className="text-xs text-rose-400 mt-2">Khóa phải có ít nhất 4 ký tự!</p>
          ) : (
            <p className="text-xs text-slate-500 mt-2">Tối thiểu 4 ký tự nếu nhập</p>
          )}
        </div>

        <div className="glass p-5">
          <p className="panel-title mb-3">
            <span>04</span> Chế độ
          </p>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as EmbedMode)}
            className="input-cyber select-cyber"
          >
            <option value="improved">Cải tiến (có nén Huffman)</option>
            <option value="original">Gốc (không nén)</option>
          </select>
          <p className="text-xs text-slate-500 mt-2">
            {mode === 'improved'
              ? 'Nén Huffman trước khi mã hóa — giảm dung lượng, tăng sức chứa'
              : 'Giấu trực tiếp không qua nén — dung lượng payload lớn hơn'}
          </p>
        </div>
      </div>
      )}

      {/* Button */}
      <button
        type="submit"
        disabled={!canSubmit}
        className="w-full btn-cyber py-3.5 px-6 rounded-xl font-semibold"
      >
        {loading ? (
          <span className="flex items-center justify-center gap-2">
            <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Đang xử lý...
          </span>
        ) : (
          <span className="flex items-center justify-center gap-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            Giấu tin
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
            <span className="ml-auto text-xs text-slate-400">{(result.processing_time_ms / 1000).toFixed(2)}s</span>
          </div>

          {/* Chất lượng hình ảnh: 3 ô */}
          <div className="glass p-5">
            <p className="panel-title mb-3">Chất lượng hình ảnh</p>
            <div className="grid grid-cols-3 gap-4">
              <QualityBox
                label="MSE"
                value={result.metrics.mse.toFixed(4)}
                color="text-sky-400"
                icon={<MseIcon />}
              />
              <QualityBox
                label="PSNR"
                value={
                  result.metrics.psnr === 'inf'
                    ? '∞'
                    : `${result.metrics.psnr.toFixed(2)} dB`
                }
                color="text-emerald-400"
                icon={<PsnrIcon />}
              />
              <QualityBox
                label="Thời gian xử lý"
                value={`${(result.processing_time_ms / 1000).toFixed(2)}s`}
                color="text-indigo-400"
                icon={<TimeIcon />}
              />
            </div>
          </div>

          {/* Thông tin Payload */}
          <div className="glass p-5">
            <p className="panel-title mb-3">Thông tin Payload</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <InfoBox label="Kích thước thông điệp (bit)" value={result.payload.message_bits.toLocaleString('vi-VN')} />
              <InfoBox label="Kích thước thông điệp (byte)" value={`${result.payload.message_bytes} B`} />
              {result.payload.compressed_bytes !== null && mode === 'improved' ? (
                <>
                  <InfoBox label="Kích thước sau nén" value={`${result.payload.compressed_bytes} B`} />
                  <InfoBox
                    label="Tỷ lệ nén (CR)"
                    value={
                      result.payload.compression_ratio
                        ? `${((1 - result.payload.compression_ratio) * 100).toFixed(1)}%`
                        : '—'
                    }
                  />
                </>
              ) : (
                <>
                  <InfoBox label="Nén Huffman" value="Không dùng" muted />
                  <InfoBox label="Tỷ lệ nén" value="—" muted />
                </>
              )}
            </div>
            {mode === 'original' && (
              <p className="text-[11px] text-slate-500 mt-3">
                Chế độ không nén: kích thước sau nén và tỷ lệ nén không được áp dụng.
              </p>
            )}
          </div>

          {/* Thông tin khóa */}
          <div className="glass p-5">
            <p className="panel-title mb-3">Khóa bí mật</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
              <InfoBox
                label="Nguồn khóa"
                value={result.key_info.derived_from_image ? 'Tự sinh từ ảnh' : 'Người dùng nhập'}
                color={result.key_info.derived_from_image ? 'text-cyber-cyan' : 'text-emerald-400'}
              />
              <InfoBox label="Độ dài khóa" value={`${result.key_info.key_length_bytes} bytes`} />
              <InfoBox
                label="Thuật toán"
                value={result.key_info.aes_mode}
                color="text-indigo-400"
              />
            </div>
            <div className="mt-3">
              <p className="text-xs text-slate-500 mb-1.5">Khóa bí mật (hex)</p>
              <div className="key-hex bg-black/30 border border-cyber-blue/20 rounded-lg p-3 text-xs break-all leading-relaxed">
                {result.key_info.key_hex}
              </div>
            </div>
          </div>

          {/* Ảnh Stego (trái) + Mô phỏng vị trí giấu tin (phải) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Bên trái: Ảnh Stego */}
            <div className="glass p-5">
              <p className="panel-title mb-3">Ảnh sau khi giấu tin (Stego Image)</p>
              <ZoomableImage
                src={result.stego_image_base64}
                alt="Stego image"
                className="max-h-80"
                dimOnZoom
              />
              <div className="mt-4 grid grid-cols-1 gap-3">
                <a
                  href={result.stego_image_base64}
                  download="stego_image.png"
                  className="btn-success inline-flex items-center justify-center gap-2 py-3 px-6 rounded-xl font-semibold"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Tải ảnh xuống
                </a>
              </div>
            </div>

            {/* Bên phải: Mô phỏng vị trí giấu tin */}
            {/* {result.overlay_image_base64 && (
              <div className="glass p-5">
                <p className="panel-title mb-3">Mô phỏng vị trí giấu tin (Overlay)</p>
                <ZoomableImage
                  src={result.overlay_image_base64}
                  alt="Overlay vùng giấu tin"
                  className="max-h-80"
                />
                <p className="text-xs text-slate-500 mt-2">
                  Vùng trong suốt là Free Zone (50% an toàn — không bị thay đổi).
                </p>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <LegendItem color="#0080ff" label="Header" />
                  <LegendItem color="#facc15" label="Secret Message (Multi-segment)" />
                  <LegendItem color="#ff1e1e" label="Decoy Data (Vùng bẫy)" />
                  <LegendItem color="transparent" label="Free Zone (50% an toàn)" bordered />
                </div>
              </div>
            )} */}
            {/* Overlay vị trí giấu tin */}
            {result.overlay_image_base64 && (
              <div className="glass p-5">
                <p className="panel-title mb-3">Mô phỏng vị trí giấu tin (Overlay)</p>
                <div className="relative rounded-xl overflow-hidden border border-cyber-blue/20 max-h-80">
                  <img
                    src={result.stego_image_base64}
                    alt="Stego overlay nền"
                    className="w-full h-full object-contain max-h-80"
                  />
                  <img
                    src={result.overlay_image_base64}
                    alt="Overlay vùng giấu tin"
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    style={{ opacity: overlayAlpha / 100 }}
                  />
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <svg className="w-4 h-4 text-slate-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h7" />
                  </svg>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={overlayAlpha}
                    onChange={(e) => setOverlayAlpha(Number(e.target.value))}
                    className="slider-cyber"
                  />
                  <span className="mono text-xs text-cyber-cyan w-9 text-right">{overlayAlpha}%</span>
                </div>

                <div className="mt-3 grid grid-cols-2 sm:grid-cols-2 gap-2 text-xs">
                  <LegendItem color="#0080ff" label="Header (32 px đầu)" />
                  <LegendItem color="#facc15" label="Secret Message (Multi-segment)" />
                </div>
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-2 gap-2 text-xs">
                  <LegendItem color="#ff1e1e" label="Decoy Data (Vùng bẫy)" />
                  <LegendItem color="transparent" label="Free Zone (50% an toàn)" bordered />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="mt-5 flex justify-center items-center gap-3">
        {result && (
          <button
            type="button"
            onClick={handleAnalyze}
            className="btn-outline-cyber inline-flex items-center justify-center gap-2 py-3 px-6 rounded-xl font-semibold"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            Phân tích ngay
          </button>
        )}
      </div>

      </div>{/* /cột nội dung chính */}

      {/* Thanh progress dọc bên phải — bám theo khi cuộn */}
      <aside className="hidden lg:block w-44 shrink-0">
        <div className="sticky top-24">
          <Stepper
            steps={EMBED_STEPS}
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

/* ─── Helper components ─────────────────────────────────────────────────── */

function StatBox({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="glass-pill rounded-lg p-2.5">
      <p className="text-[10px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`text-sm font-semibold mono ${highlight ? 'text-cyber-cyan' : 'text-slate-200'}`}>
        {value}
      </p>
    </div>
  )
}

function QualityBox({
  label,
  value,
  color,
  icon,
}: {
  label: string
  value: string
  color: string
  icon: React.ReactNode
}) {
  return (
    <div className="glass-pill rounded-xl p-4 text-center">
      <div className={`w-8 h-8 mx-auto mb-2 ${color}`}>{icon}</div>
      <p className="text-[10px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`text-lg font-bold mono ${color}`}>{value}</p>
    </div>
  )
}

function InfoBox({
  label,
  value,
  muted,
  color = 'text-slate-200',
}: {
  label: string
  value: string
  muted?: boolean
  color?: string
}) {
  return (
    <div className={`glass-pill rounded-lg p-3 ${muted ? 'opacity-60' : ''}`}>
      <p className="text-[10px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`text-base font-semibold mono mt-0.5 ${color}`}>{value}</p>
    </div>
  )
}

function LegendItem({
  color,
  label,
  bordered,
}: {
  color: string
  label: string
  bordered?: boolean
}) {
  return (
    <div className="flex items-center gap-2 text-slate-300">
      <span
        className="w-4 h-4 rounded border border-white/30 shrink-0"
        style={{
          background: color === 'transparent' ? 'repeating-linear-gradient(45deg,#ffffff20,#ffffff20 2px,#00000030 2px,#00000030 4px)' : color,
          boxShadow: bordered ? 'inset 0 0 0 1px rgba(255,255,255,0.3)' : undefined,
        }}
      />
      {label}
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

function CompressIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
    </svg>
  )
}

function EncryptIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
    </svg>
  )
}

function EmbedIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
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

function MseIcon() {
  return (
    <svg className="w-full h-full" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M7 12l3-3 3 3 4-4M8 21h8a5 5 0 003-9 5 5 0 00-9.9-1A5 5 0 008 21z" />
    </svg>
  )
}

function PsnrIcon() {
  return (
    <svg className="w-full h-full" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
  )
}

function TimeIcon() {
  return (
    <svg className="w-full h-full" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  )
}
