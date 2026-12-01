import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CasaSmart — Gospodăria ta, organizată inteligent',
    short_name: 'CasaSmart',
    description: 'Inventarul casei și lista familiei, într-un singur loc.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f7f8f4',
    theme_color: '#f7f8f4',
    lang: 'ro',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  }
}
