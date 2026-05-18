export interface StackConfig {
  language: 'typescript'
  framework: 'express' | 'react' | 'nextjs' | 'none'
  testRunner: 'vitest'
}

export function generatePackageJson(name: string, description: string, stack: StackConfig): string {
  const pkg: Record<string, unknown> = {
    name,
    description,
    version: '0.0.1',
    type: 'module',
    scripts: {
      test: 'vitest run',
    },
    devDependencies: {
      typescript: '^5.0.0',
      vitest: '^3.0.0',
    } as Record<string, string>,
  }

  const devDeps = pkg.devDependencies as Record<string, string>

  if (stack.framework === 'express') {
    pkg.dependencies = {
      express: '^5.0.0',
    }
    devDeps['@types/express'] = '^5.0.0'
    devDeps['tsx'] = '^4.0.0'
    pkg.scripts = {
      ...(pkg.scripts as Record<string, string>),
      dev: 'tsx watch src/index.ts',
      build: 'tsc',
      start: 'node dist/index.js',
    }
  } else if (stack.framework === 'react') {
    pkg.dependencies = {
      react: '^19.0.0',
      'react-dom': '^19.0.0',
    }
    devDeps['@vitejs/plugin-react'] = '^4.0.0'
    devDeps['@types/react'] = '^19.0.0'
    devDeps['@types/react-dom'] = '^19.0.0'
    devDeps['vite'] = '^6.0.0'
    pkg.scripts = {
      ...(pkg.scripts as Record<string, string>),
      dev: 'vite',
      build: 'tsc && vite build',
      preview: 'vite preview',
    }
  } else if (stack.framework === 'nextjs') {
    pkg.dependencies = {
      next: '^15.0.0',
      react: '^19.0.0',
      'react-dom': '^19.0.0',
    }
    devDeps['@types/react'] = '^19.0.0'
    devDeps['@types/react-dom'] = '^19.0.0'
    pkg.scripts = {
      ...(pkg.scripts as Record<string, string>),
      dev: 'next dev',
      build: 'next build',
      start: 'next start',
    }
  }

  return JSON.stringify(pkg, null, 2)
}

export function generateTsConfig(stack: StackConfig): string {
  const compilerOptions: Record<string, unknown> = {
    target: 'ESNext',
    strict: true,
    esModuleInterop: true,
    skipLibCheck: true,
    forceConsistentCasingInFileNames: true,
  }

  if (stack.framework === 'express' || stack.framework === 'none') {
    compilerOptions.module = 'NodeNext'
    compilerOptions.moduleResolution = 'NodeNext'
    compilerOptions.outDir = './dist'
    compilerOptions.rootDir = './src'
  } else if (stack.framework === 'react') {
    compilerOptions.module = 'ESNext'
    compilerOptions.moduleResolution = 'bundler'
    compilerOptions.jsx = 'react-jsx'
  } else if (stack.framework === 'nextjs') {
    compilerOptions.module = 'ESNext'
    compilerOptions.moduleResolution = 'bundler'
    compilerOptions.jsx = 'preserve'
    compilerOptions.plugins = [{ name: 'next' }]
  }

  const tsconfig: Record<string, unknown> = {
    compilerOptions,
  }

  if (stack.framework === 'express' || stack.framework === 'none') {
    tsconfig.include = ['src']
  }

  return JSON.stringify(tsconfig, null, 2)
}
