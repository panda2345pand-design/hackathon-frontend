import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    // 1 件の上限を 5 秒 → 15 秒にする。出品画面のテストのファイルの最初の 1 件(入力が多く、初回の読み込みも重なる)が、
    // ほかの重い処理と同時に流すと 5.5 秒ほどかかって時間切れで落ちた(2026-12-12、2 本同時に 10 回流して 2 回)
    testTimeout: 15000,
  },
})
