interface ImagePreviewProps {
  src: string
  alt: string
  label: string
}

export default function ImagePreview({ src, alt, label }: ImagePreviewProps) {
  return (
    <div className="bg-white rounded-xl shadow-md p-4 border border-gray-200">
      <p className="text-sm font-medium text-gray-600 mb-2">{label}</p>
      <img
        src={src}
        alt={alt}
        className="w-full rounded-lg border border-gray-200"
      />
    </div>
  )
}
