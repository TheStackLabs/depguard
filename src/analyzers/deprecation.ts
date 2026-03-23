import type { AnalyzerResult, AnalyzerInput } from './types.js';

export function analyzeDeprecation(metadata: AnalyzerInput): AnalyzerResult {
  if (metadata.deprecated) {
    return {
      analyzer: 'deprecation',
      score: 0,
      issues: [{
        severity: 'critical',
        message: `DEPRECATED: ${metadata.deprecated}`,
      }],
      metadata: { isDeprecated: true, message: metadata.deprecated },
    };
  }

  return {
    analyzer: 'deprecation',
    score: 100,
    issues: [],
    metadata: { isDeprecated: false, message: null },
  };
}
