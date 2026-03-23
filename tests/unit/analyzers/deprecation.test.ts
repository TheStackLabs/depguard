import { describe, it, expect } from 'vitest';
import { analyzeDeprecation } from '../../../src/analyzers/deprecation.js';
import type { AnalyzerInput } from '../../../src/analyzers/types.js';

function makeInput(overrides: Partial<AnalyzerInput> = {}): AnalyzerInput {
  return {
    name: 'test-pkg',
    license: 'MIT',
    repository: null,
    time: { '1.0.0': new Date().toISOString() },
    latestVersion: '1.0.0',
    deprecated: false,
    maintainers: [{ name: 'test' }],
    dist: {},
    dependencies: {},
    dependencyCount: 0,
    ...overrides,
  };
}

describe('analyzeDeprecation', () => {
  it('returns score 100 for non-deprecated package', () => {
    const result = analyzeDeprecation(makeInput());
    expect(result.score).toBe(100);
    expect(result.issues).toHaveLength(0);
  });

  it('returns score 0 for deprecated package', () => {
    const result = analyzeDeprecation(makeInput({ deprecated: 'Use other-pkg instead' }));
    expect(result.score).toBe(0);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].severity).toBe('critical');
    expect(result.issues[0].message).toContain('DEPRECATED');
    expect(result.issues[0].message).toContain('Use other-pkg instead');
  });
});
