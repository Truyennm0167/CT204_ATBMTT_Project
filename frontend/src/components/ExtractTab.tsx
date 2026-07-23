import { useState, type FormEvent, type ChangeEvent } from 'react'
import { extractImage } from '../api/steganography'
import type { ExtractResponse } from '../types'
import ImagePreview from './ImagePreview'

export default function ExtractTab() {
  const [image, setImage] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [secretKey, setSecretKey] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ExtractResponse | null>(null)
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
    if (!image) return

    setLoading(true)
    setError(null)
    setResult(null)

    try {
      const res = await extractImage(image, secretKey || undefined)
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi không xác định')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Chọn ảnh stego */}
      <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Ảnh chứa tin mật (stego image)
        </label>
        <input
          type="file"
          accept="image/png"
          onChange={handleImageChange}
          className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
        />
        {imagePreview && (
          <div className="mt-4">
            <ImagePreview src={imagePreview} alt="Stego image" label="Ảnh stego" />
          </div>
        )}
      </div>

      {/* Khóa bảo mật */}
      <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Khóa bảo mật
        </label>
        <input
          type="text"
          value={secretKey}
          onChange={(e) => setSecretKey(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          placeholder="Để trống nếu dùng khóa tự sinh từ ảnh"
        />
        <p className="text-xs text-gray-400 mt-1">
          Nhập khóa nếu ảnh được giấu bằng khóa tùy chỉnh, ngược lại để trống
        </p>
      </div>

      {/* Button */}
      <button
        type="submit"
        disabled={!image || loading}
        className="w-full py-3 px-6 rounded-lg font-medium text-white bg-gradient-to-r from-green-600 to-teal-600 hover:from-green-700 hover:to-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-md"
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
          'Trích xuất tin mật'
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
          <div className="bg-white rounded-xl shadow-md p-6 border border-gray-200">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Thông điệp đã trích xuất
            </label>
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 whitespace-pre-wrap break-words text-gray-800">
              {result.secret_text || '(Trống)'}
            </div>
          </div>
        </div>
      )}
    </form>
  )
}
