import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev: the browser only calls relative /api/v1 URLs; Vite proxies them to
// the Express API on the same machine. Production: Express serves the
// built SPA from client/dist, so proxying is not needed.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.js'],
    include: ['tests/**/*.test.{js,jsx}'],
  },
});
