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
}

export default function Stepper({ steps, activeIndex, completedIndex }: StepperProps) {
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
                  {isDone && !isActive ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    step.icon
                  )}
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
    </div>
  )
}
