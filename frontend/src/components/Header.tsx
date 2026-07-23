interface HeaderProps {
  activeTab: 'embed' | 'extract'
  onTabChange: (tab: 'embed' | 'extract') => void
}

export default function Header({ activeTab, onTabChange }: HeaderProps) {
  return (
    <header className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white shadow-lg">
      <div className="max-w-4xl mx-auto px-4 py-6">
        <h1 className="text-3xl font-bold text-center mb-4">
          Steganography Tool
        </h1>
        <p className="text-blue-200 text-center mb-6">
          Giấu tin mật trong ảnh bằng kỹ thuật LSB & mã hóa Hybrid
        </p>
        <div className="flex justify-center gap-2">
          <button
            onClick={() => onTabChange('embed')}
            className={`px-6 py-2.5 rounded-lg font-medium transition-all duration-200 ${
              activeTab === 'embed'
                ? 'bg-white text-blue-700 shadow-md'
                : 'bg-blue-600/50 text-white hover:bg-blue-600/70'
            }`}
          >
            Giấu tin
          </button>
          <button
            onClick={() => onTabChange('extract')}
            className={`px-6 py-2.5 rounded-lg font-medium transition-all duration-200 ${
              activeTab === 'extract'
                ? 'bg-white text-blue-700 shadow-md'
                : 'bg-blue-600/50 text-white hover:bg-blue-600/70'
            }`}
          >
            Trích tin
          </button>
        </div>
      </div>
    </header>
  )
}
