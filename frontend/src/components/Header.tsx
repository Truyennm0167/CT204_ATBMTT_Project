interface HeaderProps {
  activeTab: 'embed' | 'extract' | 'analytics'
  onTabChange: (tab: 'embed' | 'extract' | 'analytics') => void
}

const TABS = [
  { key: 'embed' as const, label: 'Giấu tin', icon: <EmbedIcon /> },
  { key: 'extract' as const, label: 'Trích tin', icon: <ExtractIcon /> },
  { key: 'analytics' as const, label: 'Phân tích', icon: <AnalyticsIcon /> },
]

export default function Header({ activeTab, onTabChange }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40">
      <div className="glass-strong rounded-none sm:rounded-2xl sm:mt-4 sm:mx-4 max-w-6xl sm:mx-auto px-5 py-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-500/30 to-indigo-500/30 border border-cyber-cyan/40 flex items-center justify-center">
              <svg className="w-6 h-6 text-cyber-cyan" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full animate-pulse" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-cyber-gradient">
                Steganography Tool
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-400 tracking-wide">
                LSB 50/25/25 · AES/Blowfish · Huffman · PSNR Guard
              </p>
            </div>
          </div>

          <nav className="flex gap-1.5 glass-pill p-1 rounded-xl">
            {TABS.map(({ key, label, icon }) => (
              <button
                key={key}
                onClick={() => onTabChange(key)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-lg font-medium text-sm transition-all duration-200 ${
                  activeTab === key
                    ? 'bg-gradient-to-r from-cyan-500/25 to-indigo-500/25 text-cyber-cyan border border-cyber-cyan/40 shadow-[0_0_14px_rgba(34,211,238,0.25)]'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                {icon}
                {label}
              </button>
            ))}
          </nav>
        </div>
      </div>
    </header>
  )
}

function EmbedIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

function ExtractIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 12H5m6 6l-6-6 6-6" />
    </svg>
  )
}

function AnalyticsIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
  )
}
