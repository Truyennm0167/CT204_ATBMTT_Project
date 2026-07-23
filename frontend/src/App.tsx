import { useState } from 'react'
import Header from './components/Header'
import EmbedTab from './components/EmbedTab'
import ExtractTab from './components/ExtractTab'

export default function App() {
  const [activeTab, setActiveTab] = useState<'embed' | 'extract'>('embed')

  return (
    <div className="min-h-screen bg-gray-50">
      <Header activeTab={activeTab} onTabChange={setActiveTab} />
      <main className="max-w-4xl mx-auto px-4 py-8">
        {activeTab === 'embed' ? <EmbedTab /> : <ExtractTab />}
      </main>
    </div>
  )
}
