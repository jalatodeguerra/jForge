import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  // Keep Tauri's Rust errors visible and don't reload when the Rust side rebuilds.
  clearScreen: false,
  server: { watch: { ignored: ['**/src-tauri/**'] } },
});
