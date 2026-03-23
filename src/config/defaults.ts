import type { PkgHealthConfig } from '../types/config.js';

export const DEFAULT_CONFIG: Required<
  Pick<PkgHealthConfig, 'include' | 'weights' | 'thresholds' | 'unused' | 'registry'>
> & { ignore: string[] } = {
  include: {
    dev: true,
    peer: false,
    optional: false,
  },

  weights: {
    maintenance: 0.30,
    license: 0.20,
    size: 0.10,
    deprecation: 0.20,
    unused: 0.20,
  },

  thresholds: {
    maintenance: {
      staleDays: 730,
      criticalStaleDays: 1460,
    },
    size: {
      maxUnpackedSize: 2_000_000,
      maxDependencies: 30,
    },
    license: {
      allowed: [],
      blocked: [],
    },
  },

  unused: {
    srcPaths: ['src', 'lib', 'app', 'pages', 'components', '.'],
    ignore: [],
  },

  ignore: [],

  registry: {
    url: 'https://registry.npmjs.org',
    concurrency: 8,
    timeout: 10_000,
  },
};

export const IMPLICIT_USE_PATTERNS: string[] = [
  '@types/',
  'typescript',
  'tsup',
  'esbuild',
  'webpack',
  'vite',
  'rollup',
  'eslint',
  'prettier',
  'stylelint',
  'vitest',
  'jest',
  'mocha',
  'nyc',
  'c8',
  'husky',
  'lint-staged',
  'commitlint',
  'ts-node',
  'tsx',
  'nodemon',
];
