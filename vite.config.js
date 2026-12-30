import { defineConfig } from 'vite';

export default defineConfig({
  optimizeDeps: {
    include: ['three'],
    rolldownOptions: {
      transform: { target: 'chrome87' },
    },
  },
  build: {
    target: 'chrome87',
    cssTarget: 'chrome87',
  },
});
