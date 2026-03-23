import type { Issue } from '../types/report.js';

export interface AnalyzerResult {
  analyzer: string;
  score: number;
  issues: Issue[];
  metadata: Record<string, unknown>;
}

export interface Analyzer {
  name: string;
  analyze(metadata: AnalyzerInput, config: AnalyzerConfig): AnalyzerResult;
}

export interface AnalyzerInput {
  name: string;
  license: string | null;
  repository: { type: string; url: string } | null;
  time: Record<string, string>;
  latestVersion: string;
  deprecated: string | false;
  maintainers: Array<{ name: string; email?: string }>;
  dist: {
    unpackedSize?: number;
    fileCount?: number;
  };
  dependencies: Record<string, string>;
  dependencyCount: number;
}

export interface AnalyzerConfig {
  maintenance?: {
    staleDays?: number;
    criticalStaleDays?: number;
  };
  size?: {
    maxUnpackedSize?: number;
    maxDependencies?: number;
  };
  license?: {
    projectLicense?: string | null;
    allowed?: string[];
    blocked?: string[];
  };
  unused?: {
    isUsed?: boolean;
  };
}
