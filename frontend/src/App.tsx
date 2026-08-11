import { useState } from 'react'
import Header from './components/Header'
import EmbedTab from './components/EmbedTab'
import ExtractTab from './components/ExtractTab'
import AnalyticsTab from './components/AnalyticsTab'

type Tab = 'embed' | 'extract' | 'analytics'

export interface AnalysisPair {
  coverFile: File
  stegoFile: File
  /** Nhãn hiển thị, vd tên ảnh gốc. */
  source?: string
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('embed')
  const [analysisPair, setAnalysisPair] = useState<AnalysisPair | null>(null)

  function handleAnalyze(pair: AnalysisPair) {
    setAnalysisPair(pair)
    setActiveTab('analytics')
  }

  return (
    <div className="min-h-screen">
      <Header activeTab={activeTab} onTabChange={setActiveTab} />
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {activeTab === 'embed' && (
          <EmbedTab onAnalyze={handleAnalyze} />
        )}
        {activeTab === 'extract' && <ExtractTab />}
        {activeTab === 'analytics' && (
          <AnalyticsTab initialPair={analysisPair} />
        )}
      </main>
    </div>
  )
}
