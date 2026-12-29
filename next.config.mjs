/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['@napi-rs/canvas', 'pdfjs-dist', 'tesseract.js', 'tesseract.js-core'],
  outputFileTracingIncludes: {
    '/api/webhooks/utility-inbox': [
      './node_modules/@tesseract.js-data/ron/4.0.0_best_int/ron.traineddata.gz',
      './node_modules/@napi-rs/canvas/**/*',
    ],
  },
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self)' },
        ],
      },
    ]
  },
}

export default nextConfig
