import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// BASE is "/onhand/" for GitHub Pages, "./" for relative hosting (preview artifact).
export default defineConfig({
  base: process.env.BASE ?? './',
  plugins: [react()],
  test: { environment: 'node' },
} as any);
