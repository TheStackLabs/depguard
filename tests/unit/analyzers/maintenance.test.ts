import { describe, it, expect } from 'vitest';
import { analyzeMaintenance } from '../../../src/analyzers/maintenance.js';
import type { AnalyzerInput } from '../../../src/analyzers/types.js';

function makeInput(daysAgo: number, maintainers = 2): AnalyzerInput {
  const date = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  return {
    name: 'test-pkg',
    license: 'MIT',
    repository: null,
    time: { '1.0.0': date.toISOString() },
    latestVersion: '1.0.0',
    deprecated: false,
    maintainers: Array.from({ length: maintainers }, (_, i) => ({ name: `user${i}` })),
    dist: {},
    dependencies: {},
    dependencyCount: 0,
  };
}

describe('analyzeMaintenance', () => {
  it('scores 100 for recently published package', () => {
    const result = analyzeMaintenance(makeInput(30), {});
    expect(result.score).toBe(100);
  });

  it('scores 100 for package published 365 days ago', () => {
    const result = analyzeMaintenance(makeInput(365), {});
    expect(result.score).toBe(100);
  });

  it('scores between 50-100 for stale package (1.5 years)', () => {
    const result = analyzeMaintenance(makeInput(548), {}); // ~1.5 years
    expect(result.score).toBeGreaterThan(50);
    expect(result.score).toBeLessThan(100);
  });

  it('scores between 0-50 for very stale package (3 years)', () => {
    const result = analyzeMaintenance(makeInput(1095), {}); // ~3 years
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThan(50);
  });

  it('scores 0 for package published 5+ years ago', () => {
    const result = analyzeMaintenance(makeInput(1825), {}); // 5 years
    expect(result.score).toBe(0);
    expect(result.issues.some(i => i.severity === 'critical')).toBe(true);
  });

  it('flags single maintainer as info', () => {
    const result = analyzeMaintenance(makeInput(30, 1), {});
    expect(result.issues.some(i => i.severity === 'info' && i.message.includes('Single maintainer'))).toBe(true);
  });

  it('does not flag multiple maintainers', () => {
    const result = analyzeMaintenance(makeInput(30, 3), {});
    expect(result.issues.some(i => i.message.includes('maintainer'))).toBe(false);
  });
});
