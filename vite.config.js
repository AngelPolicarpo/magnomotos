import { defineConfig } from 'vite';

export default defineConfig({
  // No GitHub Pages o site fica em /<repositório>/; o workflow de deploy define BASE_PATH.
  base: process.env.BASE_PATH || '/',
  build: {
    // three.js sozinho passa de 500 kB; o aviso padrão não ajuda aqui
    chunkSizeWarningLimit: 900,
  },
});
