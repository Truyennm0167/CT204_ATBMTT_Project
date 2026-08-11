interface Step {
  id: string
  label: string
  icon: React.ReactNode
}

interface StepperProps {
  steps: Step[]
  /** Index of the step currently running (gets 'active' style). */
  activeIndex: number
  /** Index of the last completed step. */
  completedIndex: number
  /** Hiển thị dạng dọc (dùng cho thanh progress bên phải). */
  vertical?: boolean
  /** Đang xử lý → hiện thanh tiến trình + phần trăm. */
  processing?: boolean
  /** Phần trăm tiến độ (0..100) — hiển thị khi đang xử lý. */
  progressPct?: number
}

function CheckIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
    </svg>
  )
}

export default function Stepper({
  steps,
  activeIndex,
  completedIndex,
  vertical = false,
  processing = false,
  progressPct = 0,
}: StepperProps) {
  // ── Dạng dọc (bám theo khi cuộn, đặt ở cột bên phải) ─────────────────────
  if (vertical) {
    return (
      <div className="glass-strong p-3 sm:p-4">
        <div className="flex flex-col">
          {steps.map((step, i) => {
            const isDone = i <= completedIndex
            const isActive = i === activeIndex
            return (
              <div key={step.id} className="flex items-start gap-3">
                <div className="flex flex-col items-center">
                  <div
                    className={`step-node shrink-0 ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}`}
                  >
                    {isDone && !isActive ? <CheckIcon /> : step.icon}
                  </div>
                  {i < steps.length - 1 && (
                    <div className={`step-line-v ${isDone ? 'done' : ''}`} />
                  )}
                </div>
                <span
                  className={`pt-2.5 text-xs font-medium leading-tight transition-colors ${
                    isActive ? 'text-cyber-cyan' : isDone ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                >
                  {step.label}
                </span>
              </div>
            )
          })}
        </div>
        {processing && (
          <div className="mt-3 space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-500">Đang xử lý…</span>
              <span className="mono text-cyber-cyan font-bold">
                {Math.min(100, Math.max(0, Math.round(progressPct)))}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
              />
            </div>
          </div>
        )}
      </div>
    )
  }

  // ── Dạng ngang (dùng trên màn hình nhỏ) ─────────────────────────────────
  return (
    <div className="glass p-4 sm:p-5">
      <div className="flex items-center">
        {steps.map((step, i) => {
          const isDone = i <= completedIndex
          const isActive = i === activeIndex
          return (
            <div key={step.id} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center gap-1.5 min-w-[3rem]">
                <div className={`step-node ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}`}>
                  {isDone && !isActive ? <CheckIcon /> : step.icon}
                </div>
                <span
                  className={`text-[10px] sm:text-xs font-medium text-center transition-colors ${
                    isActive ? 'text-cyber-cyan' : isDone ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div className={`step-line flex-1 mx-2 sm:mx-4 ${isDone ? 'done' : ''}`} />
              )}
            </div>
          )
        })}
      </div>
      {processing && (
        <div className="mt-3 space-y-1">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-slate-500">Đang xử lý…</span>
            <span className="mono text-cyber-cyan font-bold">
              {Math.min(100, Math.max(0, Math.round(progressPct)))}%
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
