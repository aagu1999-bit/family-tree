import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// host/allowedHosts let the dev server be reached through hosted previews such as Replit's
export default defineConfig({
  plugins: [react()],
  server: { host: '0.0.0.0', port: 5173, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 5173, allowedHosts: true },
});
