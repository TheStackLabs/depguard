import { readFile, readdir, stat } from 'node:fs/promises';
import { join, extname } from 'node:path';
import type { AnalyzerResult } from './types.js';
import { IMPLICIT_USE_PATTERNS } from '../config/defaults.js';

const SOURCE_EXTENSIONS = new Set(['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs']);
const MAX_DEPTH = 10;

// Regex patterns to extract package names from imports/requires
const IMPORT_PATTERNS = [
  /import\s+.*?\s+from\s+['"]([^'"./][^'"]*)['"]/g,      // import x from 'pkg'
  /import\s+['"]([^'"./][^'"]*)['"]/g,                     // import 'pkg' (side-effect)
  /require\s*\(\s*['"]([^'"./][^'"]*)['"]\s*\)/g,          // require('pkg')
  /import\s*\(\s*['"]([^'"./][^'"]*)['"]\s*\)/g,           // import('pkg') dynamic
];

export async function scanUsedPackages(
  projectRoot: string,
  srcPaths: string[],
  scripts: Record<string, string> | undefined
): Promise<Set<string>> {
  const usedPackages = new Set<string>();

  // Scan source files
  for (const srcPath of srcPaths) {
    const fullPath = join(projectRoot, srcPath);
    try {
      await scanDirectory(fullPath, usedPackages, 0);
    } catch {
      // Directory doesn't exist, skip
    }
  }

  // Scan package.json scripts for binary references
  if (scripts) {
    for (const script of Object.values(scripts)) {
      const words = script.split(/\s+/);
      for (const word of words) {
        // Strip common command prefixes
        const cleaned = word.replace(/^(npx|yarn|pnpm\s+exec)\s+/, '');
        if (cleaned && !cleaned.startsWith('-') && !cleaned.startsWith('/') && !cleaned.startsWith('.')) {
          usedPackages.add(normalizePackageName(cleaned));
        }
      }
    }
  }

  return usedPackages;
}

async function scanDirectory(dir: string, used: Set<string>, depth: number): Promise<void> {
  if (depth > MAX_DEPTH) return;

  let entries;
  try {
    entries = await readdir(dir);
  } catch {
    return;
  }

  const promises: Promise<void>[] = [];

  for (const entry of entries) {
    // Skip common non-source directories
    if (entry === 'node_modules' || entry === '.git' || entry === 'dist' ||
        entry === 'build' || entry === 'coverage' || entry === '.next' ||
        entry === '.nuxt') {
      continue;
    }

    const fullPath = join(dir, entry);
    promises.push(processEntry(fullPath, entry, used, depth));
  }

  await Promise.all(promises);
}

async function processEntry(fullPath: string, entry: string, used: Set<string>, depth: number): Promise<void> {
  const info = await stat(fullPath);
  if (info.isDirectory()) {
    await scanDirectory(fullPath, used, depth + 1);
  } else if (SOURCE_EXTENSIONS.has(extname(entry))) {
    await scanFile(fullPath, used);
  }
}

async function scanFile(filePath: string, used: Set<string>): Promise<void> {
  let content: string;
  try {
    content = await readFile(filePath, 'utf-8');
  } catch {
    return;
  }

  for (const pattern of IMPORT_PATTERNS) {
    // Reset lastIndex for global regexes
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(content)) !== null) {
      const rawName = match[1];
      used.add(normalizePackageName(rawName));
    }
  }
}

export function normalizePackageName(raw: string): string {
  // @scope/pkg/subpath → @scope/pkg
  if (raw.startsWith('@')) {
    const parts = raw.split('/');
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : raw;
  }
  // pkg/subpath → pkg
  return raw.split('/')[0];
}

export function isImplicitlyUsed(name: string, userIgnore: string[]): boolean {
  // Check user-configured ignore list
  if (userIgnore.includes(name)) return true;

  // Check built-in implicit use patterns
  for (const pattern of IMPLICIT_USE_PATTERNS) {
    if (pattern.endsWith('/')) {
      if (name.startsWith(pattern)) return true;
    } else {
      if (name === pattern) return true;
      // Also match plugins (e.g., eslint-plugin-xxx matches eslint)
      if (name.startsWith(`${pattern}-`)) return true;
    }
  }

  return false;
}

export function analyzeUnused(
  packageName: string,
  isUsed: boolean
): AnalyzerResult {
  if (isUsed) {
    return {
      analyzer: 'unused',
      score: 100,
      issues: [],
      metadata: { isUsed: true },
    };
  }

  return {
    analyzer: 'unused',
    score: 0,
    issues: [{
      severity: 'critical',
      message: `Package "${packageName}" is installed but never imported`,
      details: 'Consider removing it to reduce bundle size and attack surface',
    }],
    metadata: { isUsed: false },
  };
}
