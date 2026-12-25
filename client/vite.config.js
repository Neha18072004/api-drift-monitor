import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    strictPort: true,
    // The browser only talks to this origin, so the server needs no CORS setup.
    proxy: { '/api': 'http://localhost:4000' },
  },
});
