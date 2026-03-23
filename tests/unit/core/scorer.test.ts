import { describe, it, expect } from 'vitest';
import { computeScore, scoreToGrade, computeOverallScore } from '../../../src/core/scorer.js';

const defaultWeights = {
  maintenance: 0.30,
  license: 0.20,
  size: 0.10,
  deprecation: 0.20,
  unused: 0.20,
};

describe('computeScore', () => {
  it('returns 100 for perfect scores', () => {
    const results = {
      maintenance: { analyzer: 'maintenance', score: 100, issues: [], metadata: {} },
      license: { analyzer: 'license', score: 100, issues: [], metadata: {} },
      size: { analyzer: 'size', score: 100, issues: [], metadata: {} },
      deprecation: { analyzer: 'deprecation', score: 100, issues: [], metadata: {} },
      unused: { analyzer: 'unused', score: 100, issues: [], metadata: {} },
    };
    expect(computeScore(results, defaultWeights)).toBe(100);
  });

  it('returns 0 for all zero scores', () => {
    const results = {
      maintenance: { analyzer: 'maintenance', score: 0, issues: [], metadata: {} },
      license: { analyzer: 'license', score: 0, issues: [], metadata: {} },
      size: { analyzer: 'size', score: 0, issues: [], metadata: {} },
      deprecation: { analyzer: 'deprecation', score: 0, issues: [], metadata: {} },
      unused: { analyzer: 'unused', score: 0, issues: [], metadata: {} },
    };
    expect(computeScore(results, defaultWeights)).toBe(0);
  });

  it('applies weights correctly', () => {
    const results = {
      maintenance: { analyzer: 'maintenance', score: 50, issues: [], metadata: {} },
      license: { analyzer: 'license', score: 100, issues: [], metadata: {} },
      size: { analyzer: 'size', score: 100, issues: [], metadata: {} },
      deprecation: { analyzer: 'deprecation', score: 0, issues: [], metadata: {} },
      unused: { analyzer: 'unused', score: 100, issues: [], metadata: {} },
    };
    // 50*0.3 + 100*0.2 + 100*0.1 + 0*0.2 + 100*0.2 = 15 + 20 + 10 + 0 + 20 = 65
    expect(computeScore(results, defaultWeights)).toBe(65);
  });
});

describe('scoreToGrade', () => {
  it('returns A for 90+', () => expect(scoreToGrade(95)).toBe('A'));
  it('returns B for 75-89', () => expect(scoreToGrade(80)).toBe('B'));
  it('returns C for 60-74', () => expect(scoreToGrade(65)).toBe('C'));
  it('returns D for 40-59', () => expect(scoreToGrade(45)).toBe('D'));
  it('returns F for below 40', () => expect(scoreToGrade(20)).toBe('F'));
});

describe('computeOverallScore', () => {
  it('returns 100 for empty array', () => {
    expect(computeOverallScore([])).toBe(100);
  });

  it('returns average of scores', () => {
    expect(computeOverallScore([100, 50, 0])).toBe(50);
  });
});
