import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '@shared-contracts': path.resolve(__dirname, 'shared-contracts'),
      '@shared': path.resolve(__dirname, 'src/shared'),
      '@dev': path.resolve(__dirname, 'src/dev'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.js'],
    include: [
      'shared-contracts/__tests__/**/*.test.js',
      'puzzlegames/scurry/**/*.test.ts',
      'puzzlegames/honeycombs/**/*.test.ts',
      'tools/**/*.test.mjs',
    ],
  },
})
