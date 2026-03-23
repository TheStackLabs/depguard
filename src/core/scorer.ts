import type { AnalyzerResult } from '../analyzers/types.js';
import type { Grade } from '../types/report.js';

export interface Weights {
  maintenance: number;
  license: number;
  size: number;
  deprecation: number;
  unused: number;
}

export function computeScore(
  results: Record<string, AnalyzerResult>,
  weights: Weights
): number {
  const score =
    (results.maintenance?.score ?? 100) * weights.maintenance +
    (results.license?.score ?? 100) * weights.license +
    (results.size?.score ?? 100) * weights.size +
    (results.deprecation?.score ?? 100) * weights.deprecation +
    (results.unused?.score ?? 100) * weights.unused;

  return Math.max(0, Math.min(100, Math.round(score)));
}

export function scoreToGrade(score: number): Grade {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

export function computeOverallScore(scores: number[]): number {
  if (scores.length === 0) return 100;
  const sum = scores.reduce((a, b) => a + b, 0);
  return Math.round(sum / scores.length);
}
