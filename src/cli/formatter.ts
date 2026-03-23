import type { AuditReport, DependencyReport } from '../types/report.js';
import { bold, dim, red, green, yellow, cyan, gray, gradeColor, severityColor } from './colors.js';

export function formatReport(report: AuditReport, verbose: boolean, filter?: string): string {
  const lines: string[] = [];

  // Header
  lines.push('');
  lines.push(bold(`  depguard — ${report.projectName}@${report.projectVersion}`));
  lines.push('');

  // Summary box
  const scoreColor = report.summary.overallScore >= 70 ? green
    : report.summary.overallScore >= 40 ? yellow : red;
  lines.push(bold('  Overall Health Score: ') + scoreColor(bold(`${report.summary.overallScore}/100`)));
  lines.push(
    `  ${green(`Healthy: ${report.summary.healthyCount}`)}  |  ` +
    `${yellow(`Warning: ${report.summary.warningCount}`)}  |  ` +
    `${red(`Critical: ${report.summary.criticalCount}`)}` +
    (report.summary.unusedCount > 0 ? `  |  ${cyan(`Unused: ${report.summary.unusedCount}`)}` : '')
  );
  lines.push('');

  // Sort dependencies by score (worst first)
  const sorted = [...report.dependencies].sort((a, b) => a.score - b.score);

  // Filter
  let deps = sorted;
  if (filter === 'critical') {
    deps = sorted.filter(d => d.score < 40);
  } else if (filter === 'warning') {
    deps = sorted.filter(d => d.score < 70);
  }

  if (deps.length === 0) {
    lines.push(green('  All dependencies are healthy!'));
    lines.push('');
    return lines.join('\n');
  }

  // Critical section
  const critical = deps.filter(d => d.score < 40);
  if (critical.length > 0) {
    lines.push(red(bold(`  CRITICAL (${critical.length})`)));
    lines.push(dim('  ' + '─'.repeat(60)));
    for (const dep of critical) {
      lines.push(formatDep(dep, verbose));
    }
    lines.push('');
  }

  // Warning section
  const warnings = deps.filter(d => d.score >= 40 && d.score < 70);
  if (warnings.length > 0) {
    lines.push(yellow(bold(`  WARNINGS (${warnings.length})`)));
    lines.push(dim('  ' + '─'.repeat(60)));
    for (const dep of warnings) {
      lines.push(formatDep(dep, verbose));
    }
    lines.push('');
  }

  // Healthy (only in verbose mode)
  if (verbose) {
    const healthy = deps.filter(d => d.score >= 70);
    if (healthy.length > 0) {
      lines.push(green(bold(`  HEALTHY (${healthy.length})`)));
      lines.push(dim('  ' + '─'.repeat(60)));
      for (const dep of healthy) {
        lines.push(formatDep(dep, verbose));
      }
      lines.push('');
    }
  }

  // Footer
  lines.push(dim(`  ${report.summary.totalDependencies} dependencies analyzed at ${new Date(report.generatedAt).toLocaleTimeString()}`));
  lines.push('');

  return lines.join('\n');
}

function formatDep(dep: DependencyReport, verbose: boolean): string {
  const lines: string[] = [];
  const color = gradeColor(dep.grade);
  const typeTag = dep.dependencyType === 'dev' ? dim(' [dev]') : '';

  lines.push(`  ${color(bold(dep.grade))} ${bold(dep.name)}@${dep.version}${typeTag}  ${dim(`score: ${dep.score}`)}`);

  for (const issue of dep.issues) {
    const ic = severityColor(issue.severity);
    const prefix = issue.severity === 'critical' ? '!' : issue.severity === 'warning' ? '~' : '-';
    lines.push(`    ${ic(prefix)} ${issue.message}`);
  }

  if (verbose) {
    lines.push(gray(`    maintenance: ${dep.details.maintenance.score}  license: ${dep.details.license.score}  size: ${dep.details.size.score}  deprecated: ${dep.details.deprecation.score}  unused: ${dep.details.unused.score}`));
  }

  return lines.join('\n');
}
