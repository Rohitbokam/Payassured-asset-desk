import { defineConfig } from 'vite'

const proxy = {
  '/api': {
    target: 'http://127.0.0.1:5000',
    rewrite: path => path.replace(/^\/api/, ''),
  },
}

export default defineConfig({ server: { proxy }, preview: { proxy } })
