import type { AnalyzerResult, AnalyzerInput, AnalyzerConfig } from './types.js';

export function analyzeMaintenance(
  metadata: AnalyzerInput,
  config: AnalyzerConfig
): AnalyzerResult {
  const staleDays = config.maintenance?.staleDays ?? 730;
  const criticalStaleDays = config.maintenance?.criticalStaleDays ?? 1460;
  const issues: AnalyzerResult['issues'] = [];

  // Calculate days since last publish
  const lastPublishDate = metadata.time[metadata.latestVersion];
  let daysSincePublish: number | null = null;
  let score = 100;

  if (lastPublishDate) {
    const publishTime = new Date(lastPublishDate).getTime();
    const now = Date.now();
    daysSincePublish = Math.floor((now - publishTime) / (1000 * 60 * 60 * 24));

    if (daysSincePublish <= 365) {
      score = 100;
    } else if (daysSincePublish <= staleDays) {
      score = Math.round(100 - ((daysSincePublish - 365) / (staleDays - 365)) * 50);
    } else if (daysSincePublish <= criticalStaleDays) {
      score = Math.round(50 - ((daysSincePublish - staleDays) / (criticalStaleDays - staleDays)) * 50);
    } else {
      score = 0;
    }

    if (daysSincePublish > criticalStaleDays) {
      const years = (daysSincePublish / 365).toFixed(1);
      issues.push({
        severity: 'critical',
        message: `Last published ${years} years ago`,
        details: `Last version ${metadata.latestVersion} published on ${lastPublishDate.split('T')[0]}`,
      });
    } else if (daysSincePublish > staleDays) {
      const years = (daysSincePublish / 365).toFixed(1);
      issues.push({
        severity: 'warning',
        message: `Last published ${years} years ago`,
        details: `Last version ${metadata.latestVersion} published on ${lastPublishDate.split('T')[0]}`,
      });
    }
  } else {
    score = 50;
    issues.push({
      severity: 'warning',
      message: 'Unable to determine last publish date',
    });
  }

  // Check maintainer count
  if (metadata.maintainers.length === 1) {
    issues.push({
      severity: 'info',
      message: 'Single maintainer (bus factor risk)',
    });
  }

  return {
    analyzer: 'maintenance',
    score: Math.max(0, Math.min(100, score)),
    issues,
    metadata: {
      lastPublished: lastPublishDate ?? null,
      daysSincePublish,
      maintainerCount: metadata.maintainers.length,
    },
  };
}
