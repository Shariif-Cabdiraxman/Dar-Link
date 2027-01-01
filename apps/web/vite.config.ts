import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '../..', '');
  return {
    plugins: [react()],
    envDir: '../..',
    server: {
      proxy: {
        '/api': {
          target: env.VITE_API_URL || `http://127.0.0.1:${env.API_PORT || '3000'}`,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, '')
        }
      }
    },
    test: { environment: 'jsdom', globals: true }
  };
});
