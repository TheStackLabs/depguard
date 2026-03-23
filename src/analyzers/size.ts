import type { AnalyzerResult, AnalyzerInput, AnalyzerConfig } from './types.js';

export function analyzeSize(
  metadata: AnalyzerInput,
  config: AnalyzerConfig
): AnalyzerResult {
  const maxSize = config.size?.maxUnpackedSize ?? 2_000_000;
  const maxDeps = config.size?.maxDependencies ?? 30;
  const issues: AnalyzerResult['issues'] = [];

  // Size score
  let sizeScore = 100;
  const unpackedSize = metadata.dist.unpackedSize;
  if (unpackedSize != null) {
    if (unpackedSize > maxSize) {
      sizeScore = 0;
      issues.push({
        severity: 'critical',
        message: `Unpacked size: ${formatBytes(unpackedSize)}`,
        details: `Exceeds ${formatBytes(maxSize)} threshold`,
      });
    } else if (unpackedSize > maxSize / 4) {
      sizeScore = Math.round(100 - ((unpackedSize - maxSize / 4) / (maxSize * 0.75)) * 100);
      issues.push({
        severity: 'warning',
        message: `Unpacked size: ${formatBytes(unpackedSize)}`,
      });
    }
  }

  // Dependency count score
  let depScore = 100;
  const depCount = metadata.dependencyCount;
  if (depCount > maxDeps) {
    depScore = 0;
    issues.push({
      severity: 'critical',
      message: `${depCount} direct dependencies`,
      details: `Exceeds ${maxDeps} threshold`,
    });
  } else if (depCount > maxDeps / 2) {
    depScore = Math.round(100 - ((depCount - maxDeps / 2) / (maxDeps / 2)) * 100);
    issues.push({
      severity: 'warning',
      message: `${depCount} direct dependencies`,
    });
  } else if (depCount > 5) {
    issues.push({
      severity: 'info',
      message: `${depCount} direct dependencies`,
    });
  }

  // Weighted: 60% size, 40% dep count
  const score = Math.max(0, Math.min(100, Math.round(sizeScore * 0.6 + depScore * 0.4)));

  return {
    analyzer: 'size',
    score,
    issues,
    metadata: {
      unpackedSizeBytes: unpackedSize ?? null,
      fileCount: metadata.dist.fileCount ?? null,
      directDependencies: depCount,
    },
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
