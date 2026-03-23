import { describe, it, expect } from 'vitest';
import { analyzeSize } from '../../../src/analyzers/size.js';
import type { AnalyzerInput } from '../../../src/analyzers/types.js';

function makeInput(unpackedSize?: number, depCount = 0): AnalyzerInput {
  return {
    name: 'test-pkg',
    license: 'MIT',
    repository: null,
    time: { '1.0.0': new Date().toISOString() },
    latestVersion: '1.0.0',
    deprecated: false,
    maintainers: [{ name: 'test' }],
    dist: { unpackedSize },
    dependencies: Object.fromEntries(
      Array.from({ length: depCount }, (_, i) => [`dep-${i}`, '1.0.0'])
    ),
    dependencyCount: depCount,
  };
}

describe('analyzeSize', () => {
  it('scores high for small package with few deps', () => {
    const result = analyzeSize(makeInput(50_000, 2), {});
    expect(result.score).toBeGreaterThanOrEqual(90);
  });

  it('scores low for large package', () => {
    const result = analyzeSize(makeInput(5_000_000, 2), {});
    expect(result.score).toBeLessThanOrEqual(40);
    expect(result.issues.some(i => i.severity === 'critical')).toBe(true);
  });

  it('scores low for many dependencies', () => {
    const result = analyzeSize(makeInput(50_000, 35), {});
    expect(result.score).toBeLessThanOrEqual(60);
  });

  it('handles missing size data gracefully', () => {
    const result = analyzeSize(makeInput(undefined, 3), {});
    expect(result.score).toBeGreaterThan(0);
  });

  it('respects custom thresholds', () => {
    const result = analyzeSize(makeInput(100_000, 5), {
      size: { maxUnpackedSize: 50_000, maxDependencies: 3 },
    });
    expect(result.score).toBeLessThan(50);
  });
});
