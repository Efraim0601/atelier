import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Page publique : budget < 150 Ko gzip au total (polices comprises) → React remplacé par
// preact/compat (même API, ~4 Ko gzip), aucune autre dépendance d'exécution.
export default defineConfig({
  envDir: '../..',
  plugins: [react()],
  resolve: {
    alias: {
      react: 'preact/compat',
      'react-dom/client': 'preact/compat/client',
      'react-dom': 'preact/compat',
      'react/jsx-runtime': 'preact/jsx-runtime',
      'react/jsx-dev-runtime': 'preact/jsx-dev-runtime',
    },
  },
  server: { port: 5174, strictPort: true },
});
