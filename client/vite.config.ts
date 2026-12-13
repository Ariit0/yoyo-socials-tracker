import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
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
