export interface EmbedResponse {
  status: string
  message: string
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
