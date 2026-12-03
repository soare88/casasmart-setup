import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'CasaSmart — Gospodăria ta, organizată inteligent',
    short_name: 'CasaSmart',
    description: 'Organizează inventarul casei, sincronizează lista de cumpărături cu familia și planifică bugetul gospodăriei.',
    lang: 'ro',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f7f8f4',
    theme_color: '#245c46',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
