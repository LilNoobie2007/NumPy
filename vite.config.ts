import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
      manifest: {
        name: 'NumPy Activity Tracker',
        short_name: 'NumPy',
        description: 'Personal daily activity tracking',
        theme_color: '#ffffff',
        background_color: '#f9fafb',
        display: 'standalone',
        icons: [
          {
            src: '/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          }
        ],
      },
      devOptions: {enabled: false}
    }),
  ],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  // 👇 ADDED THIS SERVER BLOCK
  server: {
    port: 5174,
    strictPort: true,
  },
});