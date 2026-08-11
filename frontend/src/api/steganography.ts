import type {
  CapacityResponse,
  EmbedResponse,
  ExtractResponse,
  EmbedMode,
} from '../types'

async function parseError(res: Response): Promise<string> {
  const err = await res.json().catch(() => ({ detail: 'Lỗi kết nối đến server' }))
  return err.detail || 'Lỗi không xác định'
}

export async function checkCapacity(image: File): Promise<CapacityResponse> {
  const formData = new FormData()
  formData.append('image', image)

  const res = await fetch('/api/capacity', {
    method: 'POST',
    body: formData,
  })

  if (!res.ok) {
    throw new Error(await parseError(res))
  }

  return res.json()
}

export async function embedImage(
  image: File,
  secretText: string,
  mode: EmbedMode = 'improved',
  secretKey?: string
): Promise<EmbedResponse> {
  const formData = new FormData()
  formData.append('image', image)
  formData.append('secret_text', secretText)
  formData.append('mode', mode)
  if (secretKey) {
    formData.append('secret_key', secretKey)
  }

  const res = await fetch('/api/embed', {
    method: 'POST',
    body: formData,
  })

  if (!res.ok) {
    throw new Error(await parseError(res))
  }

  return res.json()
}

export async function extractImage(
  stegoImage: File,
  secretKey?: string
): Promise<ExtractResponse> {
  const formData = new FormData()
  formData.append('stego_image', stegoImage)
  if (secretKey) {
    formData.append('secret_key', secretKey)
  }

  const res = await fetch('/api/extract', {
    method: 'POST',
    body: formData,
  })

  if (!res.ok) {
    throw new Error(await parseError(res))
  }

  return res.json()
}
