import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Hangout Dashboard',
    short_name: 'Hangout',
    description: 'Sistema oficial de gestão de cultos, ministérios, voluntários e visitantes do Hangout',
    start_url: '/',
    display: 'standalone',
    background_color: '#0268A0',
    theme_color: '#0268A0',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
