import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Orbit',
    short_name: 'Orbit',
    description: 'Habit tracking for your daily life',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#111111',
    theme_color: '#111111',
    icons: [
      { src: '/orbit-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/orbit-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
