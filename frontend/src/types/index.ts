export interface EmbedResponse {
  status: string
  message: string
  mode: string
  key_derived: boolean
  compression: {
    used_huffman: boolean
    raw_bytes: number
    payload_bytes: number
  }
  metrics: {
    mse: number
    psnr: number
  }
  stego_image_base64: string
}

export interface ExtractResponse {
  status: string
  message: string
  secret_text: string
}

export interface ApiError {
  detail: string
}

export type EmbedMode = 'improved' | 'original'
