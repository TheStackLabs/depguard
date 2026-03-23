import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import type { DependencyType } from '../types/report.js';

export interface DependencyEntry {
  name: string;
  versionRange: string;
  resolvedVersion?: string;
  dependencyType: DependencyType;
}

export interface ResolverOptions {
  packageJsonPath: string;
  includeDev?: boolean;
  includePeer?: boolean;
  includeOptional?: boolean;
}

export interface PackageJson {
  name?: string;
  version?: string;
  license?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

export async function readPackageJson(path: string): Promise<PackageJson> {
  const raw = await readFile(path, 'utf-8');
  return JSON.parse(raw);
}

export async function resolveDependencies(options: ResolverOptions): Promise<DependencyEntry[]> {
  const pkg = await readPackageJson(options.packageJsonPath);
  const dir = dirname(options.packageJsonPath);
  const entries: DependencyEntry[] = [];

  const lockfileVersions = await readLockfile(dir);

  const addDeps = (deps: Record<string, string> | undefined, type: DependencyType) => {
    if (!deps) return;
    for (const [name, versionRange] of Object.entries(deps)) {
      entries.push({
        name,
        versionRange,
        resolvedVersion: lockfileVersions.get(name),
        dependencyType: type,
      });
    }
  };

  addDeps(pkg.dependencies, 'production');

  if (options.includeDev !== false) {
    addDeps(pkg.devDependencies, 'dev');
  }

  if (options.includePeer) {
    addDeps(pkg.peerDependencies, 'peer');
  }

  if (options.includeOptional) {
    addDeps(pkg.optionalDependencies, 'optional');
  }

  return entries;
}

async function readLockfile(dir: string): Promise<Map<string, string>> {
  const versions = new Map<string, string>();

  // Try package-lock.json first
  try {
    const raw = await readFile(join(dir, 'package-lock.json'), 'utf-8');
    const lock = JSON.parse(raw);

    // lockfileVersion 2 and 3 use "packages"
    const packages = lock.packages as Record<string, { version?: string }> | undefined;
    if (packages) {
      for (const [key, val] of Object.entries(packages)) {
        if (!key.startsWith('node_modules/')) continue;
        const name = key.replace('node_modules/', '');
        // Skip nested deps (e.g., node_modules/a/node_modules/b)
        if (name.includes('node_modules/')) continue;
        if (val.version) {
          versions.set(name, val.version);
        }
      }
      return versions;
    }

    // lockfileVersion 1 uses "dependencies"
    const deps = lock.dependencies as Record<string, { version?: string }> | undefined;
    if (deps) {
      for (const [name, val] of Object.entries(deps)) {
        if (val.version) {
          versions.set(name, val.version);
        }
      }
    }

    return versions;
  } catch {
    // No lockfile, try reading node_modules directly
    return versions;
  }
}
