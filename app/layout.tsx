import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { PwaRegister } from '@/components/pwa-register'
import './globals.css'
import './pwa.css'

export const metadata: Metadata = {
  title: { default: 'CasaSmart — Gospodăria ta, organizată inteligent', template: '%s | CasaSmart' },
  description: 'Organizează inventarul casei, sincronizează lista de cumpărături cu familia și planifică bugetul gospodăriei într-un singur loc.',
  applicationName: 'CasaSmart',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'CasaSmart',
    startupImage: [
      {
        url: '/splash/splash-1170x2532.png',
        media: '(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3)',
      },
    ],
  },
  icons: {
    icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: '/apple-icon.png',
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#f7f8f4',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ro">
      <body className="antialiased">
        {children}
        <PwaRegister />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
