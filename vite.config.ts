import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import babel from '@rolldown/plugin-babel'

export default defineConfig({
  base: '/',

  plugins: [
    tailwindcss(),
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],

  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('xlsx')) return 'vendor-xlsx';
          if (id.includes('html2pdf') || id.includes('jspdf') || id.includes('html2canvas')) {
            return 'vendor-pdf';
          }
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (id.includes('react-router') || id.includes('@tanstack/react-query') || id.includes('axios')) {
            return 'vendor-app';
          }
          return undefined;
        },
      },
    },
  },

  server: {
    host: true,
    port: 5173,

    allowedHosts: [
      'app.dsnexus.dpdns.org',
      '.dpdns.org',
      'www.dsinvest.in',
      'dsinvest.in',
      '.trycloudflare.com',
    ],
  },
})