import { defineConfig } from 'tsup'

export default defineConfig({
  entry: { 'new-wai': 'src/cli-entry.ts' },
  format: ['esm'],
  target: 'node18',
  outDir: 'dist',
  clean: true,
  noExternal: ['@new-wai/core'],
  banner: {
    js: '#!/usr/bin/env node',
  },
})
