import type { AnalyzerResult, AnalyzerInput, AnalyzerConfig } from './types.js';

const PERMISSIVE = new Set([
  'MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0',
  '0BSD', 'Unlicense', 'CC0-1.0', 'BlueOak-1.0.0',
]);

const WEAK_COPYLEFT = new Set([
  'LGPL-2.1', 'LGPL-2.1-only', 'LGPL-2.1-or-later',
  'LGPL-3.0', 'LGPL-3.0-only', 'LGPL-3.0-or-later',
  'MPL-2.0', 'EPL-1.0', 'EPL-2.0',
]);

const STRONG_COPYLEFT = new Set([
  'GPL-2.0', 'GPL-2.0-only', 'GPL-2.0-or-later',
  'GPL-3.0', 'GPL-3.0-only', 'GPL-3.0-or-later',
  'AGPL-3.0', 'AGPL-3.0-only', 'AGPL-3.0-or-later',
]);

type Compatibility = 'compatible' | 'warning' | 'incompatible' | 'unknown';

export function analyzeLicense(
  metadata: AnalyzerInput,
  config: AnalyzerConfig
): AnalyzerResult {
  const depLicense = metadata.license;
  const projectLicense = config.license?.projectLicense ?? null;
  const issues: AnalyzerResult['issues'] = [];

  // Check explicit blocklist
  if (depLicense && config.license?.blocked?.includes(depLicense)) {
    return {
      analyzer: 'license',
      score: 0,
      issues: [{
        severity: 'critical',
        message: `License "${depLicense}" is in blocklist`,
      }],
      metadata: { license: depLicense, compatibility: 'incompatible' as Compatibility },
    };
  }

  // Check explicit allowlist
  if (depLicense && config.license?.allowed?.length && config.license.allowed.includes(depLicense)) {
    return {
      analyzer: 'license',
      score: 100,
      issues: [],
      metadata: { license: depLicense, compatibility: 'compatible' as Compatibility },
    };
  }

  // No license
  if (!depLicense) {
    return {
      analyzer: 'license',
      score: 30,
      issues: [{
        severity: 'warning',
        message: 'No license specified',
      }],
      metadata: { license: null, compatibility: 'unknown' as Compatibility },
    };
  }

  // Handle SPDX expressions with OR
  const licenses = parseSpdxOr(depLicense);
  const bestResult = licenses
    .map(l => evaluateLicense(l, projectLicense))
    .sort((a, b) => b.score - a.score)[0];

  if (bestResult) {
    issues.push(...bestResult.issues);
    return {
      analyzer: 'license',
      score: bestResult.score,
      issues,
      metadata: { license: depLicense, compatibility: bestResult.compatibility },
    };
  }

  return {
    analyzer: 'license',
    score: 50,
    issues: [{ severity: 'info', message: `Unrecognized license: "${depLicense}"` }],
    metadata: { license: depLicense, compatibility: 'unknown' as Compatibility },
  };
}

function parseSpdxOr(expression: string): string[] {
  // Handle "(MIT OR Apache-2.0)" style expressions
  const cleaned = expression.replace(/[()]/g, '').trim();
  if (cleaned.includes(' OR ')) {
    return cleaned.split(' OR ').map(s => s.trim());
  }
  return [cleaned];
}

function evaluateLicense(
  depLicense: string,
  projectLicense: string | null
): { score: number; compatibility: Compatibility; issues: AnalyzerResult['issues'] } {
  const issues: AnalyzerResult['issues'] = [];
  const projectIsPermissive = !projectLicense || PERMISSIVE.has(projectLicense);

  if (PERMISSIVE.has(depLicense)) {
    return { score: 100, compatibility: 'compatible', issues: [] };
  }

  if (WEAK_COPYLEFT.has(depLicense)) {
    if (projectIsPermissive) {
      issues.push({
        severity: 'warning',
        message: `Weak copyleft license: ${depLicense}`,
        details: 'May require sharing modifications to this specific library',
      });
      return { score: 50, compatibility: 'warning', issues };
    }
    return { score: 80, compatibility: 'compatible', issues: [] };
  }

  if (STRONG_COPYLEFT.has(depLicense)) {
    if (projectIsPermissive) {
      issues.push({
        severity: 'critical',
        message: `Copyleft license: ${depLicense}`,
        details: 'Incompatible with permissive project license — may require relicensing',
      });
      return { score: 0, compatibility: 'incompatible', issues };
    }
    return { score: 60, compatibility: 'warning', issues: [] };
  }

  // Unknown license
  issues.push({ severity: 'info', message: `Unrecognized license: "${depLicense}"` });
  return { score: 50, compatibility: 'unknown', issues };
}
