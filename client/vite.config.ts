import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // `host: true` exposes the dev server on the LAN so the QR scanner can be
    // tested from a real phone camera during development.
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: false,
      },
    },
  },
  preview: { port: 4173, strictPort: true },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // Split the heavy, rarely-changing libraries into their own chunks so
        // the browser can cache them across releases and the dashboard/scanner
        // code only downloads what each role actually opens.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          scanner: ['html5-qrcode'],
          qr: ['qrcode'],
          motion: ['framer-motion'],
        },
      },
    },
  },
});
