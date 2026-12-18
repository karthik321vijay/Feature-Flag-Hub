import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development, /api calls are proxied to the Express server so no CORS setup is needed.
export default defineConfig({
  plugins: [react({ jsxRuntime: 'automatic' })],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:5000' },
  },
});
