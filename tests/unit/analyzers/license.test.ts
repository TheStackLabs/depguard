import { describe, it, expect } from 'vitest';
import { analyzeLicense } from '../../../src/analyzers/license.js';
import type { AnalyzerInput, AnalyzerConfig } from '../../../src/analyzers/types.js';

function makeInput(license: string | null): AnalyzerInput {
  return {
    name: 'test-pkg',
    license,
    repository: null,
    time: { '1.0.0': new Date().toISOString() },
    latestVersion: '1.0.0',
    deprecated: false,
    maintainers: [{ name: 'test' }],
    dist: {},
    dependencies: {},
    dependencyCount: 0,
  };
}

function makeConfig(projectLicense: string | null = 'MIT'): AnalyzerConfig {
  return { license: { projectLicense, allowed: [], blocked: [] } };
}

describe('analyzeLicense', () => {
  it('scores 100 for MIT dep in MIT project', () => {
    const result = analyzeLicense(makeInput('MIT'), makeConfig('MIT'));
    expect(result.score).toBe(100);
  });

  it('scores 100 for ISC dep', () => {
    const result = analyzeLicense(makeInput('ISC'), makeConfig());
    expect(result.score).toBe(100);
  });

  it('scores 100 for Apache-2.0 dep', () => {
    const result = analyzeLicense(makeInput('Apache-2.0'), makeConfig());
    expect(result.score).toBe(100);
  });

  it('scores 0 for GPL-3.0 dep in MIT project', () => {
    const result = analyzeLicense(makeInput('GPL-3.0'), makeConfig('MIT'));
    expect(result.score).toBe(0);
    expect(result.issues.some(i => i.severity === 'critical')).toBe(true);
  });

  it('scores 50 for LGPL dep in MIT project', () => {
    const result = analyzeLicense(makeInput('LGPL-3.0'), makeConfig('MIT'));
    expect(result.score).toBe(50);
    expect(result.issues.some(i => i.severity === 'warning')).toBe(true);
  });

  it('scores 30 for missing license', () => {
    const result = analyzeLicense(makeInput(null), makeConfig());
    expect(result.score).toBe(30);
  });

  it('handles SPDX OR expressions', () => {
    const result = analyzeLicense(makeInput('(MIT OR Apache-2.0)'), makeConfig());
    expect(result.score).toBe(100);
  });

  it('picks best license from OR expression', () => {
    const result = analyzeLicense(makeInput('(GPL-3.0 OR MIT)'), makeConfig('MIT'));
    expect(result.score).toBe(100); // MIT is permissive
  });

  it('scores 0 for blocked license', () => {
    const config: AnalyzerConfig = { license: { projectLicense: 'MIT', blocked: ['WTFPL'], allowed: [] } };
    const result = analyzeLicense(makeInput('WTFPL'), config);
    expect(result.score).toBe(0);
  });

  it('scores 100 for explicitly allowed license', () => {
    const config: AnalyzerConfig = { license: { projectLicense: 'MIT', allowed: ['Custom-1.0'], blocked: [] } };
    const result = analyzeLicense(makeInput('Custom-1.0'), config);
    expect(result.score).toBe(100);
  });
});
