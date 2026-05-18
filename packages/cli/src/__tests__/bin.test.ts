import { describe, it, expect } from 'vitest'
import { execSync } from 'child_process'
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'

const distBin = join(process.cwd(), 'dist', 'new-wai.js')

describe('bin/new-wai', () => {
  it('dist bin file exists', () => {
    expect(existsSync(distBin)).toBe(true)
  })

  it('is executable with plain node (no tsx required)', () => {
    const output = execSync(`node ${distBin} --version`).toString().trim()
    expect(output).toBe('0.0.1')
  })

  it('has correct shebang for global install', () => {
    const content = readFileSync(distBin, 'utf-8')
    expect(content.startsWith('#!/usr/bin/env node')).toBe(true)
  })

  it('prints version when called with --version', () => {
    const output = execSync(`node ${distBin} --version`).toString().trim()
    expect(output).toBe('0.0.1')
  })

  it('prints help when called with --help', () => {
    const output = execSync(`node ${distBin} --help`).toString()
    expect(output).toContain('init')
  })

  it('nw alias points to the same binary', () => {
    const pkgJson = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf-8'))
    expect(pkgJson.bin['nw']).toBe(pkgJson.bin['new-wai'])
  })
})
