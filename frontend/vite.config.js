import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Single-origin dev proxy targeting explicit IPv4 loopback to avoid ::1/127.0.0.1 races
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        timeout: 20000,
        proxyTimeout: 20000,
        configure(proxy) {
          proxy.on('error', (err, _req, res) => {
            if (!res || res.headersSent) return;
            const code = err?.code || '';
            const starting = code === 'ECONNREFUSED' || code === 'ECONNRESET';
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                error: starting
                  ? 'Backend API is starting up. Please try again in a moment.'
                  : 'Unable to reach backend API.',
                retryable: starting,
                code,
              })
            );
          });
        },
      },
    },
  },
});
