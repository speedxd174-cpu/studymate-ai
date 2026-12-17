import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite is the tool that runs the website while you develop (npm run dev)
// and packages it for the internet (npm run build).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true, // the backend only allows this address, so don't switch ports silently
  },
});
