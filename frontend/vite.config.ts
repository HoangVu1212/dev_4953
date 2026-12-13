import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  test: { environment: 'jsdom', maxWorkers: 2 },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/recharts/') || id.includes('/node_modules/d3-')) return 'charts';
          if (id.includes('/node_modules/lucide-react/')) return 'icons';
          if (['/react/', '/react-dom/', '/scheduler/'].some((name) => id.includes('/node_modules' + name)))
            return 'react-core';
        },
      },
    },
  },
});
