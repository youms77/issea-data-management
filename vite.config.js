import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Proxying /api/* keeps frontend and backend on the same origin from the
// browser's point of view — no CORS quirks ever, and when the backend is
// down you get an explicit 502/504 instead of an opaque "Failed to fetch".
export default defineConfig({
  plugins: [react()],

  // plotly.js est publié en CommonJS et suppose la variable `global` de Node.
  // Rollup la remplace à la construction, mais pas le pré-empaquetage esbuild du
  // serveur de développement : sans cette ligne, les pages d'analyse tombent sur
  // « global is not defined » en dev alors que la version compilée fonctionne.
  // La substitution est limitée aux DÉPENDANCES pré-empaquetées, pour ne pas
  // réécrire un identifiant `global` qui appartiendrait au code de l'application.
  optimizeDeps: {
    esbuildOptions: {
      define: { global: 'globalThis' },
    },
  },

  server: {
    port: 5173,
    open: true,
    proxy: {
      '/api': {
        // Cible surchargeable par API_TARGET : utile pour faire tourner deux
        // piles en parallèle (par exemple pour tester une branche du backend
        // sans arrêter celle qui sert déjà sur le port 8000).
        target: process.env.API_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
