import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
export default defineConfig({
  base: '/sillage/',
  plugins: [tailwindcss()],
  build: { target: 'es2022' },
})
