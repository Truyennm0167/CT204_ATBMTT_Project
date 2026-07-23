interface MetricsCardProps {
  mse: number
  psnr: number
}

export default function MetricsCard({ mse, psnr }: MetricsCardProps) {
  return (
    <div className="bg-white rounded-xl shadow-md p-4 border border-gray-200">
      <h3 className="text-sm font-medium text-gray-600 mb-3">Chất lượng ảnh</h3>
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-blue-50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500 uppercase tracking-wide">MSE</p>
          <p className="text-xl font-bold text-blue-700">{mse.toFixed(6)}</p>
        </div>
        <div className="bg-green-50 rounded-lg p-3 text-center">
          <p className="text-xs text-gray-500 uppercase tracking-wide">PSNR</p>
          <p className="text-xl font-bold text-green-700">{psnr.toFixed(2)} dB</p>
        </div>
      </div>
      <p className="text-xs text-gray-400 mt-2 text-center">
        {psnr > 40
          ? '✅ Chất lượng tốt, mắt thường khó phát hiện'
          : '⚠️ Chất lượng thấp, có thể bị phát hiện'}
      </p>
    </div>
  )
}
