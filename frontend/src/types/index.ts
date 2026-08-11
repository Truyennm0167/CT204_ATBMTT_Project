export interface CapacityResponse {
  status: string
  capacity: {
    width: number
    height: number
    channels: number
    total_pixels: number
    header_bytes: number
    secret_zone_pixels: number
    decoy_zone_pixels: number
    max_payload_bytes: number
  }
  key_info: {
    derived_from_image: boolean
    key_length_bytes: number
    aes_mode: string
    mask_value: number
  }
}

export interface EmbedResponse {
  status: string
  message: string
  mode: string
  processing_time_ms: number
  key_info: {
    derived_from_image: boolean
    key_length_bytes: number
    aes_mode: string
    mask_value: number
    key_hex: string
  }
  capacity: {
    width: number
    height: number
    channels: number
    total_pixels: number
    header_bytes: number
    secret_zone_pixels: number
    decoy_zone_pixels: number
    max_payload_bytes: number
  }
  compression: {
    used_huffman: boolean
    raw_bytes: number
    payload_bytes: number
    compression_ratio: number | null
  }
  payload: {
    message_bits: number
    message_bytes: number
    compressed_bytes: number | null
    compression_ratio: number | null
  }
  steganography: {
    num_segments: number
    secret_zone_pixels: number
    decoy_zone_pixels: number
    capacity_usage_pct: number
  }
  metrics: {
    mse: number
    psnr: number | 'inf'
  }
  image_analysis: {
    cover: {
      histogram: Record<string, { mean: number; entropy: number; peak_bin: number }>
      weight: Record<string, number>
    }
    stego: {
      histogram: Record<string, { mean: number; entropy: number; peak_bin: number }>
      weight: Record<string, number>
    }
  }
  overlay_image_base64: string | null
  stego_image_base64: string
}

export interface ExtractResponse {
  status: string
  message: string
  secret_text: string
  extraction_time_ms: number
  psnr_check?: {
    mse: number
    psnr: number | 'inf'
    threshold: number
    passed: boolean
  }
}

export interface ApiError {
  detail: string
}

export type EmbedMode = 'improved' | 'original'
