import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The built site goes to the project root (index.html + assets/), which is what start.bat serves.
// emptyOutDir must stay false: the root also holds data/, scripts/ and this app folder.
export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [react(), tailwindcss()],
  build: { outDir: '..', emptyOutDir: false, assetsDir: 'assets', chunkSizeWarningLimit: 1200 },
});
