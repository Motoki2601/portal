import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: '/portal/',
  // 日本語フォントは文字の範囲ごとに分割されている。CSSに埋め込まず、使う分だけ読み込ませる
  build: { assetsInlineLimit: 0 },
})
