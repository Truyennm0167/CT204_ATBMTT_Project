import type { EmbedResponse, ExtractResponse } from '../types'

export async function embedImage(
  image: File,
  secretText: string
): Promise<EmbedResponse> {
  const formData = new FormData()
  formData.append('image', image)
  formData.append('secret_text', secretText)

  const res = await fetch('/api/embed', {
    method: 'POST',
    body: formData,
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Lỗi kết nối đến server' }))
    throw new Error(err.detail || 'Lỗi không xác định')
  }

  return res.json()
}

export async function extractImage(
  stegoImage: File
): Promise<ExtractResponse> {
  const formData = new FormData()
  formData.append('stego_image', stegoImage)

  const res = await fetch('/api/extract', {
    method: 'POST',
    body: formData,
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Lỗi kết nối đến server' }))
    throw new Error(err.detail || 'Lỗi không xác định')
  }

  return res.json()
}
