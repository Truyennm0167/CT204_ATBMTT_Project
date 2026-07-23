interface HeaderProps {
  activeTab: 'embed' | 'extract' | 'analytics'
  onTabChange: (tab: 'embed' | 'extract' | 'analytics') => void
}

export default function Header({ activeTab, onTabChange }: HeaderProps) {
  const tabs = [
    { key: 'embed' as const, label: 'Giấu tin' },
    { key: 'extract' as const, label: 'Trích tin' },
    { key: 'analytics' as const, label: 'Phân tích' },
  ]

  return (
    <header className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white shadow-lg">
      <div className="max-w-5xl mx-auto px-4 py-6">
        <h1 className="text-3xl font-bold text-center mb-2">
          Steganography Tool
        </h1>
        <p className="text-blue-200 text-center mb-6">
          Giấu tin mật trong ảnh bằng kỹ thuật LSB & mã hóa Hybrid
        </p>
        <div className="flex justify-center gap-2">
          {tabs.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => onTabChange(key)}
              className={`px-6 py-2.5 rounded-lg font-medium transition-all duration-200 ${
                activeTab === key
                  ? 'bg-white text-blue-700 shadow-md'
                  : 'bg-blue-600/50 text-white hover:bg-blue-600/70'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </header>
  )
}
