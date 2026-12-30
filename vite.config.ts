import tailwindcss from '@tailwindcss/vite';

import { defineConfig } from 'vite';
import path from 'path';

import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './frontend/src'),
      '@components': path.resolve(__dirname, './frontend/src/components'),
      '@assets': path.resolve(__dirname, './frontend/src/assets'),
      '@api': path.resolve(__dirname, './frontend/src/api'),
      '@utils': path.resolve(__dirname, './frontend/src/utils'),
    },
  },
});
