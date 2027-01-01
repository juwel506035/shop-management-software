export default function manifest() {
  return {
    name: 'দোকান খাতা', short_name: 'দোকান খাতা', start_url: '/app', display: 'standalone' as const,
    background_color: '#f1f4f3', theme_color: '#0f6b57',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  };
}
