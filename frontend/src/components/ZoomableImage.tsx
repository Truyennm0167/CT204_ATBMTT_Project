import { useRef, useState, useCallback, useEffect } from 'react'

interface ZoomableImageProps {
  src: string
  alt: string
  className?: string
  /** Làm mờ ảnh nền (để overlay nổi bật) khi bật zoom. */
  dimOnZoom?: boolean
}

const MIN_ZOOM = 1
const MAX_ZOOM = 50
const ZOOM_STEP = 1.15
const LOUPE = 180

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

/**
 * Ảnh có thể phóng to/thu nhỏ tùy ý:
 *  - Thanh kéo (hoặc con lăn chuột) scale ảnh thật từ 1× → 8×.
 *  - Kéo chuột (drag) để di chuyển vùng quan sát khi đã phóng to.
 *  - Kính lúp khi hover để soi chi tiết theo mức zoom hiện tại.
 */
export default function ZoomableImage({
  src,
  alt,
  className = '',
  dimOnZoom = false,
}: ZoomableImageProps) {
  const outerRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const [viewSize, setViewSize] = useState({ w: 0, h: 0 })
  const [natural, setNatural] = useState({ w: 0, h: 0 })
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  const zoomRef = useRef(zoom)
  const panRef = useRef(pan)
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    zoomRef.current = zoom
  }, [zoom])
  useEffect(() => {
    panRef.current = pan
  }, [pan])

  // ── Đo kích thước khung quan sát (tôn trọng max-h từ className) ──────────
  useEffect(() => {
    const outer = outerRef.current
    if (!outer) return

    const measure = () => {
      const w = outer.getBoundingClientRect().width
      const maxH = parseFloat(getComputedStyle(outer).maxHeight) || 400
      setViewSize((prev) =>
        prev.w === w && prev.h === maxH ? prev : { w, h: maxH }
      )
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(outer)
    return () => ro.disconnect()
  }, [])

  function fitSize(vw: number, vh: number, nw: number, nh: number) {
    if (!vw || !vh || !nw || !nh) return { w: 0, h: 0 }
    const scale = Math.min(vw / nw, vh / nh)
    return { w: nw * scale, h: nh * scale }
  }

  const draw = fitSize(viewSize.w, viewSize.h, natural.w, natural.h)
  const viewportStyle: React.CSSProperties = draw.w
    ? { width: draw.w, height: draw.h }
    : {}

  // ── Ràng buộc pan để ảnh không lòi ra ngoài khung quan sát ───────────────
  // Dùng kích thước thật của khung quan sát (draw) chứ không phải kích thước
  // container bên ngoài (viewSize), để khi zoom cao vẫn kéo được tới mép ảnh.
  function clampPan(p: { x: number; y: number }, z: number) {
    if (!natural.w || !draw.w) return { x: 0, y: 0 }
    const dw = draw.w * z
    const dh = draw.h * z
    const maxX = Math.max(0, (dw - draw.w) / 2)
    const maxY = Math.max(0, (dh - draw.h) / 2)
    return { x: clamp(p.x, -maxX, maxX), y: clamp(p.y, -maxY, maxY) }
  }

  useEffect(() => {
    setPan((p) => clampPan(p, zoom))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, viewSize, natural])

  // ── Tọa độ vùng hiển thị của ảnh (viewport coords) ───────────────────────
  const displayedRect = useCallback(
    (z: number, p: { x: number; y: number }) => {
      const dw = draw.w * z
      const dh = draw.h * z
      return {
        left: (draw.w - dw) / 2 + p.x,
        top: (draw.h - dh) / 2 + p.y,
        w: dw,
        h: dh,
      }
    },
    [draw]
  )

  // ── Zoom theo con lăn (giữ điểm dưới con trỏ cố định) ────────────────────
  function zoomAt(cx: number, cy: number, newZoom: number) {
    const oldZ = zoomRef.current
    const oldRect = displayedRect(oldZ, panRef.current)
    if (oldRect.w === 0) return
    const natX = ((cx - oldRect.left) / oldRect.w) * natural.w
    const natY = ((cy - oldRect.top) / oldRect.h) * natural.h
    const dw = draw.w * newZoom
    const dh = draw.h * newZoom
    const px = cx - (natX / natural.w) * dw - (draw.w - dw) / 2
    const py = cy - (natY / natural.h) * dh - (draw.h - dh) / 2
    setZoom(newZoom)
    setPan(clampPan({ x: px, y: py }, newZoom))
  }

  useEffect(() => {
    const vp = viewportRef.current
    if (!vp) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = vp.getBoundingClientRect()
      const newZoom = clamp(
        zoomRef.current * (e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP),
        MIN_ZOOM,
        MAX_ZOOM
      )
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, newZoom)
    }
    vp.addEventListener('wheel', onWheel, { passive: false })
    return () => vp.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draw, viewSize, natural])

  // ── Kéo chuột để di chuyển vùng quan sát ─────────────────────────────────
  useEffect(() => {
    if (!dragging) return
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current) return
      const dx = e.clientX - dragRef.current.startX
      const dy = e.clientY - dragRef.current.startY
      setPan(
        clampPan(
          { x: dragRef.current.panX + dx, y: dragRef.current.panY + dy },
          zoomRef.current
        )
      )
    }
    const onUp = () => {
      dragRef.current = null
      setDragging(false)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging])

  // ── Kính lúp khi hover ───────────────────────────────────────────────────
  const drawLoupe = useCallback(
    (pos: { x: number; y: number }) => {
      const canvas = canvasRef.current
      const img = imgRef.current
      if (!canvas || !img || !natural.w) return

      const rect = displayedRect(zoomRef.current, panRef.current)
      if (rect.w === 0) return
      const natX = ((pos.x - rect.left) / rect.w) * natural.w
      const natY = ((pos.y - rect.top) / rect.h) * natural.h

      canvas.width = LOUPE
      canvas.height = LOUPE
      const ctx = canvas.getContext('2d')!
      ctx.clearRect(0, 0, LOUPE, LOUPE)
      const loupeZoom = Math.max(zoomRef.current, 2)
      const sw = LOUPE / loupeZoom
      const sh = LOUPE / loupeZoom
      ctx.beginPath()
      ctx.arc(LOUPE / 2, LOUPE / 2, LOUPE / 2, 0, Math.PI * 2)
      ctx.clip()
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, natX - sw / 2, natY - sh / 2, sw, sh, 0, 0, LOUPE, LOUPE)
    },
    [natural, displayedRect]
  )

  function handleMouseMove(e: React.MouseEvent) {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return
    const pos = { x: e.clientX - rect.left, y: e.clientY - rect.top }
    setHover(pos)
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => drawLoupe(pos))
  }

  function handleMouseLeave() {
    setHover(null)
  }

  function handleSliderChange(e: React.ChangeEvent<HTMLInputElement>) {
    const newZoom = Number(e.target.value)
    const rect = viewportRef.current?.getBoundingClientRect()
    const cx = rect ? rect.width / 2 : 0
    const cy = rect ? rect.height / 2 : 0
    zoomAt(cx, cy, newZoom)
  }

  function resetView() {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  // ── Kính lúp luôn hiển thị đầy đủ trong khung quan sát ──────────────────
  const loupeDisp = Math.min(LOUPE, draw.w || LOUPE, draw.h || LOUPE)
  const loupeHalf = loupeDisp / 2
  const loupePos =
    hover && draw.w
      ? {
          x: clamp(hover.x, loupeHalf, Math.max(loupeHalf, draw.w - loupeHalf)),
          y: clamp(hover.y, loupeHalf, Math.max(loupeHalf, draw.h - loupeHalf)),
        }
      : null

  return (
    <div>
      <div
        ref={outerRef}
        className={`w-full ${className}`}
      >
        <div
          ref={viewportRef}
          className={`relative mx-auto overflow-hidden rounded-xl border border-cyber-blue/20 bg-black/30 ${
            zoom > 1
              ? dragging
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : 'cursor-crosshair'
          }`}
          style={viewportStyle}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onMouseDown={(e) => {
            if (zoom > 1) {
              dragRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                panX: panRef.current.x,
                panY: panRef.current.y,
              }
              setDragging(true)
            }
          }}
        >
          <img
            ref={imgRef}
            src={src}
            alt={alt}
            draggable={false}
            onLoad={(e) => {
              const el = e.currentTarget
              setNatural({ w: el.naturalWidth, h: el.naturalHeight })
            }}
            className={`absolute top-0 left-0 select-none transition-opacity duration-200 ${
              hover && dimOnZoom ? 'opacity-40' : 'opacity-100'
            }`}
            style={{
              width: draw.w,
              height: draw.h,
              transformOrigin: 'center',
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              willChange: 'transform',
            }}
          />
          {loupePos && (
            <canvas
              ref={canvasRef}
              width={LOUPE}
              height={LOUPE}
              className="absolute rounded-full border border-cyber-cyan/50 pointer-events-none"
              style={{
                left: loupePos.x,
                top: loupePos.y,
                width: loupeDisp,
                height: loupeDisp,
                transform: 'translate(-50%, -50%)',
                boxShadow: '0 0 24px rgba(0,0,0,0.6), 0 0 0 3px rgba(34,211,238,0.25)',
              }}
            />
          )}
          {hover && (
            <span className="absolute top-2 right-2 text-[10px] px-2 py-0.5 rounded-full glass-pill text-cyber-cyan pointer-events-none">
              {zoom}×
            </span>
          )}
          {zoom > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                resetView()
              }}
              className="absolute top-2 left-2 text-[10px] px-2 py-1 rounded-full glass-pill text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              ⟲ Reset
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 mt-2">
        <svg className="w-4 h-4 text-slate-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="7" strokeWidth="2" />
          <path strokeLinecap="round" strokeWidth="2" d="M20 20l-3.5-3.5M8 11h6" />
        </svg>
        <input
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step="0.1"
          value={zoom}
          onChange={handleSliderChange}
          className="slider-cyber"
        />
        <svg className="w-4 h-4 text-slate-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="7" strokeWidth="2" />
          <path strokeLinecap="round" strokeWidth="2" d="M20 20l-3.5-3.5M8 11h6M11 8v6" />
        </svg>
        <span className="mono text-xs text-cyber-cyan w-9 text-right shrink-0">{zoom}×</span>
      </div>
      {zoom > 1 && (
        <p className="text-[11px] text-slate-500 mt-1">
          Kéo chuột để di chuyển vùng quan sát · lăn chuột hoặc kéo thanh trượt để zoom
        </p>
      )}
    </div>
  )
}
