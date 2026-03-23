import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import type { PkgHealthConfig } from '../types/config.js';
import { DEFAULT_CONFIG } from './defaults.js';

export interface ResolvedConfig {
  include: { dev: boolean; peer: boolean; optional: boolean };
  weights: { maintenance: number; license: number; size: number; deprecation: number; unused: number };
  thresholds: {
    maintenance: { staleDays: number; criticalStaleDays: number };
    size: { maxUnpackedSize: number; maxDependencies: number };
    license: { allowed: string[]; blocked: string[] };
  };
  unused: { srcPaths: string[]; ignore: string[] };
  ignore: string[];
  registry: { url: string; concurrency: number; timeout: number };
}

export async function loadConfig(
  packageJsonPath: string,
  configPath?: string
): Promise<ResolvedConfig> {
  let userConfig: PkgHealthConfig = {};

  if (configPath) {
    const raw = await readFile(configPath, 'utf-8');
    userConfig = JSON.parse(raw);
  } else {
    const dir = dirname(packageJsonPath);

    // Try .depguardrc.json
    try {
      const raw = await readFile(join(dir, '.depguardrc.json'), 'utf-8');
      userConfig = JSON.parse(raw);
    } catch {
      // Try package.json "depguard" key
      try {
        const raw = await readFile(packageJsonPath, 'utf-8');
        const pkg = JSON.parse(raw);
        if (pkg['depguard']) {
          userConfig = pkg['depguard'];
        }
      } catch {
        // No config found, use defaults
      }
    }
  }

  return mergeConfig(userConfig);
}

function mergeConfig(user: PkgHealthConfig): ResolvedConfig {
  return {
    include: { ...DEFAULT_CONFIG.include, ...user.include },
    weights: { ...DEFAULT_CONFIG.weights, ...user.weights },
    thresholds: {
      maintenance: { ...DEFAULT_CONFIG.thresholds.maintenance, ...user.thresholds?.maintenance },
      size: { ...DEFAULT_CONFIG.thresholds.size, ...user.thresholds?.size },
      license: { ...DEFAULT_CONFIG.thresholds.license, ...user.thresholds?.license },
    },
    unused: { ...DEFAULT_CONFIG.unused, ...user.unused },
    ignore: user.ignore ?? DEFAULT_CONFIG.ignore,
    registry: { ...DEFAULT_CONFIG.registry, ...user.registry },
  };
}
