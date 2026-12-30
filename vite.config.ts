import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// base は相対パスにして、GitHub Pages のサブパス（/morphjev-play/）でもそのまま動くようにする。
export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    environment: 'node',
  },
})
