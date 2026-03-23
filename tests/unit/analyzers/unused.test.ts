import { describe, it, expect } from 'vitest';
import { analyzeUnused, normalizePackageName, isImplicitlyUsed } from '../../../src/analyzers/unused.js';

describe('normalizePackageName', () => {
  it('returns simple package name as-is', () => {
    expect(normalizePackageName('lodash')).toBe('lodash');
  });

  it('strips subpath from package name', () => {
    expect(normalizePackageName('lodash/get')).toBe('lodash');
  });

  it('handles scoped packages', () => {
    expect(normalizePackageName('@scope/pkg')).toBe('@scope/pkg');
  });

  it('strips subpath from scoped packages', () => {
    expect(normalizePackageName('@scope/pkg/sub/path')).toBe('@scope/pkg');
  });
});

describe('isImplicitlyUsed', () => {
  it('returns true for @types packages', () => {
    expect(isImplicitlyUsed('@types/node', [])).toBe(true);
  });

  it('returns true for typescript', () => {
    expect(isImplicitlyUsed('typescript', [])).toBe(true);
  });

  it('returns true for eslint', () => {
    expect(isImplicitlyUsed('eslint', [])).toBe(true);
  });

  it('returns true for eslint plugins', () => {
    expect(isImplicitlyUsed('eslint-plugin-react', [])).toBe(true);
  });

  it('returns true for user ignore list', () => {
    expect(isImplicitlyUsed('my-custom-tool', ['my-custom-tool'])).toBe(true);
  });

  it('returns false for regular packages', () => {
    expect(isImplicitlyUsed('express', [])).toBe(false);
  });
});

describe('analyzeUnused', () => {
  it('scores 100 for used package', () => {
    const result = analyzeUnused('express', true);
    expect(result.score).toBe(100);
    expect(result.issues).toHaveLength(0);
  });

  it('scores 0 for unused package', () => {
    const result = analyzeUnused('left-pad', false);
    expect(result.score).toBe(0);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].severity).toBe('critical');
    expect(result.issues[0].message).toContain('never imported');
  });
});
