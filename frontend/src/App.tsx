import { useState } from 'react'
import Header from './components/Header'
import EmbedTab from './components/EmbedTab'
import ExtractTab from './components/ExtractTab'
import AnalyticsTab from './components/AnalyticsTab'

type Tab = 'embed' | 'extract' | 'analytics'

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('embed')

  return (
    <div className="min-h-screen bg-gray-50">
      <Header activeTab={activeTab} onTabChange={setActiveTab} />
      <main className="max-w-5xl mx-auto px-4 py-8">
        {activeTab === 'embed' && <EmbedTab />}
        {activeTab === 'extract' && <ExtractTab />}
        {activeTab === 'analytics' && <AnalyticsTab />}
      </main>
    </div>
  )
}
