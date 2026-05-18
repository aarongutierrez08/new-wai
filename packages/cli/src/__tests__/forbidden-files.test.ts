import { describe, it, expect } from 'vitest'
import { filterForbiddenFiles } from '../commands/developer-shared.js'

describe('filterForbiddenFiles', () => {
  it('blocks the literal .env file', () => {
    expect(filterForbiddenFiles(['.env'])).toEqual(['.env'])
  })

  it('blocks .env.local and .env.production', () => {
    expect(filterForbiddenFiles(['.env.local'])).toEqual(['.env.local'])
    expect(filterForbiddenFiles(['.env.production'])).toEqual(['.env.production'])
  })

  it('allows .env.example so it can be committed as a template', () => {
    expect(filterForbiddenFiles(['.env.example'])).toEqual([])
  })

  it('allows .env.sample as another commonly used template name', () => {
    expect(filterForbiddenFiles(['.env.sample'])).toEqual([])
  })

  it('allows package-lock.json so legitimate dependency adds can be committed', () => {
    expect(filterForbiddenFiles(['package-lock.json'])).toEqual([])
  })

  it('blocks anything inside node_modules/', () => {
    expect(filterForbiddenFiles(['node_modules/foo/index.js'])).toEqual(['node_modules/foo/index.js'])
  })

  it('blocks anything inside .nw/', () => {
    expect(filterForbiddenFiles(['.nw/runs.jsonl'])).toEqual(['.nw/runs.jsonl'])
  })

  it('blocks anything inside .next/, dist/, build/, coverage/', () => {
    expect(filterForbiddenFiles([
      '.next/static/chunk.js',
      'dist/main.js',
      'build/index.html',
      'coverage/lcov.info',
    ])).toEqual([
      '.next/static/chunk.js',
      'dist/main.js',
      'build/index.html',
      'coverage/lcov.info',
    ])
  })

  it('allows ordinary source files', () => {
    expect(filterForbiddenFiles([
      'app/page.tsx',
      'lib/storage.ts',
      'package.json',
      'README.md',
    ])).toEqual([])
  })

  it('returns only the offending files when input is mixed', () => {
    expect(filterForbiddenFiles([
      'app/page.tsx',
      '.env',
      'lib/supabase.ts',
      '.nw/runs.jsonl',
      'package-lock.json',
      '.env.example',
    ])).toEqual(['.env', '.nw/runs.jsonl'])
  })
})
