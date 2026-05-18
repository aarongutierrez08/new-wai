import { describe, it, expect } from 'vitest'
import { generatePackageJson, generateTsConfig } from '../generators/scaffold.js'
import type { StackConfig } from '../generators/scaffold.js'

const baseStack: StackConfig = {
  language: 'typescript',
  framework: 'none',
  testRunner: 'vitest',
}

describe('generatePackageJson', () => {
  it('includes project name and description', () => {
    const pkg = generatePackageJson('my-app', 'A cool project', baseStack)
    const parsed = JSON.parse(pkg)
    expect(parsed.name).toBe('my-app')
    expect(parsed.description).toBe('A cool project')
  })

  it('sets type to module', () => {
    const pkg = generatePackageJson('my-app', 'desc', baseStack)
    const parsed = JSON.parse(pkg)
    expect(parsed.type).toBe('module')
  })

  it('includes vitest as devDependency', () => {
    const pkg = generatePackageJson('my-app', 'desc', baseStack)
    const parsed = JSON.parse(pkg)
    expect(parsed.devDependencies.vitest).toBeDefined()
  })

  it('includes typescript as devDependency', () => {
    const pkg = generatePackageJson('my-app', 'desc', baseStack)
    const parsed = JSON.parse(pkg)
    expect(parsed.devDependencies.typescript).toBeDefined()
  })

  it('includes test script', () => {
    const pkg = generatePackageJson('my-app', 'desc', baseStack)
    const parsed = JSON.parse(pkg)
    expect(parsed.scripts.test).toContain('vitest')
  })

  it('includes express dependency for express framework', () => {
    const stack: StackConfig = { ...baseStack, framework: 'express' }
    const pkg = generatePackageJson('my-app', 'desc', stack)
    const parsed = JSON.parse(pkg)
    expect(parsed.dependencies.express).toBeDefined()
    expect(parsed.devDependencies['@types/express']).toBeDefined()
  })

  it('includes react dependencies for react framework', () => {
    const stack: StackConfig = { ...baseStack, framework: 'react' }
    const pkg = generatePackageJson('my-app', 'desc', stack)
    const parsed = JSON.parse(pkg)
    expect(parsed.dependencies.react).toBeDefined()
    expect(parsed.dependencies['react-dom']).toBeDefined()
    expect(parsed.devDependencies['@vitejs/plugin-react']).toBeDefined()
  })

  it('includes next dependency for nextjs framework', () => {
    const stack: StackConfig = { ...baseStack, framework: 'nextjs' }
    const pkg = generatePackageJson('my-app', 'desc', stack)
    const parsed = JSON.parse(pkg)
    expect(parsed.dependencies.next).toBeDefined()
    expect(parsed.dependencies.react).toBeDefined()
  })

  it('includes dev and build scripts for express', () => {
    const stack: StackConfig = { ...baseStack, framework: 'express' }
    const pkg = generatePackageJson('my-app', 'desc', stack)
    const parsed = JSON.parse(pkg)
    expect(parsed.scripts.dev).toBeDefined()
    expect(parsed.scripts.build).toBeDefined()
  })

  it('has no framework dependencies for none', () => {
    const pkg = generatePackageJson('my-app', 'desc', baseStack)
    const parsed = JSON.parse(pkg)
    expect(parsed.dependencies).toBeUndefined()
  })
})

describe('generateTsConfig', () => {
  it('enables strict mode', () => {
    const tsconfig = generateTsConfig(baseStack)
    const parsed = JSON.parse(tsconfig)
    expect(parsed.compilerOptions.strict).toBe(true)
  })

  it('targets ESNext', () => {
    const tsconfig = generateTsConfig(baseStack)
    const parsed = JSON.parse(tsconfig)
    expect(parsed.compilerOptions.target).toBe('ESNext')
  })

  it('uses NodeNext module for express', () => {
    const stack: StackConfig = { ...baseStack, framework: 'express' }
    const tsconfig = generateTsConfig(stack)
    const parsed = JSON.parse(tsconfig)
    expect(parsed.compilerOptions.module).toBe('NodeNext')
  })

  it('includes jsx for react', () => {
    const stack: StackConfig = { ...baseStack, framework: 'react' }
    const tsconfig = generateTsConfig(stack)
    const parsed = JSON.parse(tsconfig)
    expect(parsed.compilerOptions.jsx).toBeDefined()
  })

  it('includes jsx for nextjs', () => {
    const stack: StackConfig = { ...baseStack, framework: 'nextjs' }
    const tsconfig = generateTsConfig(stack)
    const parsed = JSON.parse(tsconfig)
    expect(parsed.compilerOptions.jsx).toBeDefined()
  })
})
