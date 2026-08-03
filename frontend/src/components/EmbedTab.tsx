import { useState, type FormEvent, type ChangeEvent } from 'react'
import { embedImage } from '../api/steganography'
import type { EmbedResponse, EmbedMode } from '../types'
import ImagePreview from './ImagePreview'
import MetricsCard from './MetricsCard'

export default function EmbedTab() {
  const [image, setImage] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [secretText, setSecretText] = useState('')
  const [secretKey, setSecretKey] = useState('')
  const [mode, setMode] = useState<EmbedMode>('improved')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<EmbedResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  function handleImageChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) {
      setImage(file)
      setImagePreview(URL.createObjectURL(file))
      setResult(null)
      setError(null)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!image || !secretText.trim()) return

    setLoading(true)
    setError(null)
    setResult(null)

    try {
      const res = await embedImage(image, secretText, mode, secretKey || undefined)
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi không xác định')
    } finally {
      setLoading(false)
    }
  }

  const compressionRatio = result
    ? ((result.compression.raw_bytes / result.compression.payload_bytes) * 100).toFixed(1)
    : null

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Chọn ảnh gốc */}
      <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Ảnh gốc (cover image)
        </label>
        <input
          type="file"
          accept="image/png,image/jpeg,image/jpg"
          onChange={handleImageChange}
          className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
        />
        {imagePreview && (
          <div className="mt-4">
            <ImagePreview src={imagePreview} alt="Cover image" label="Ảnh gốc" />
          </div>
        )}
      </div>

      {/* Nhập text */}
      <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Thông điệp bí mật
        </label>
        <textarea
          value={secretText}
          onChange={(e) => setSecretText(e.target.value)}
          rows={4}
          className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
          placeholder="Nhập nội dung cần giấu..."
        />
      </div>

      {/* Khóa bảo mật & Chế độ */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Khóa bảo mật
          </label>
          <input
            type="text"
            value={secretKey}
            onChange={(e) => setSecretKey(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Để trống để tự sinh từ ảnh"
          />
          <p className="text-xs text-gray-400 mt-1">Tối thiểu 4 ký tự nếu nhập</p>
        </div>

        <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Chế độ
          </label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as EmbedMode)}
            className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
          >
            <option value="improved">Cải tiến (có nén Huffman)</option>
            <option value="original">Gốc (không nén)</option>
          </select>
          <p className="text-xs text-gray-400 mt-1">
            {mode === 'improved'
              ? 'Nén Huffman trước khi mã hóa — giảm dung lượng, tăng sức chứa'
              : 'Giấu trực tiếp không qua nén — dung lượng payload lớn hơn'}
          </p>
        </div>
      </div>

      {/* Button */}
      <button
        type="submit"
        disabled={!image || !secretText.trim() || loading}
        className="w-full py-3 px-6 rounded-lg font-medium text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-md"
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
          'Giấu tin'
        )}
      </button>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="space-y-4">
          <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-green-700 text-sm">
            {result.message}
          </div>
          <MetricsCard mse={result.metrics.mse} psnr={result.metrics.psnr} />

          {/* Thông tin nén */}
          <div className="bg-white rounded-xl shadow-md p-4 border border-gray-200">
            <h3 className="text-sm font-medium text-gray-600 mb-3">Thông tin payload</h3>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <p className="text-xs text-gray-500">Kích thước gốc</p>
                <p className="text-lg font-bold text-gray-700">{result.compression.raw_bytes} B</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Kích thước sau nén</p>
                <p className="text-lg font-bold text-gray-700">{result.compression.payload_bytes} B</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Tỷ lệ nén (CR)</p>
                <p className="text-lg font-bold text-indigo-700">{compressionRatio}%</p>
              </div>
            </div>
          </div>

          <ImagePreview
            src={result.stego_image_base64}
            alt="Stego image"
            label="Ảnh sau khi giấu tin (stego image)"
          />
          <a
            href={result.stego_image_base64}
            download="stego_image.png"
            className="inline-flex items-center justify-center gap-2 w-full py-3 px-6 rounded-lg font-medium text-white bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 transition-all duration-200 shadow-md"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Tải ảnh xuống
          </a>
        </div>
      )}
    </form>
  )
}
