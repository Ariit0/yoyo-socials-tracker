import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

// Shown in the footer so a deploy can be verified: bump client/package.json "version" to release.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  server: {
    port: 5173,
    proxy: {
      '/badminton/auth': 'http://localhost:4000',
      '/badminton/socials': 'http://localhost:4000',
      '/badminton/payments': 'http://localhost:4000',
      '/badminton/attendances': 'http://localhost:4000',
      '/badminton/drinks': 'http://localhost:4000',
    },
  },
});
