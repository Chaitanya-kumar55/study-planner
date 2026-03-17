import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Cursor/terminal runners can occasionally start Vite with an unexpected CWD.
  // Anchoring root to this config file’s directory ensures `.env` is loaded consistently.
  const root = path.dirname(fileURLToPath(import.meta.url))

  return {
    root,
    envDir: root,
    envPrefix: 'VITE_',
    plugins: [react()],
  }
})
