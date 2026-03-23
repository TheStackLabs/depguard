import { dirname, resolve } from 'node:path';
import type { PkgHealthConfig } from '../types/config.js';
import type { PackageMetadata } from '../types/registry.js';
import type { AuditReport, DependencyReport } from '../types/report.js';
import type { AnalyzerConfig } from '../analyzers/types.js';
import { loadConfig, type ResolvedConfig } from '../config/loader.js';
import { resolveDependencies, readPackageJson, type DependencyEntry } from './resolver.js';
import { RegistryClient } from './registry.js';
import { computeScore, scoreToGrade, computeOverallScore } from './scorer.js';
import { analyzeDeprecation } from '../analyzers/deprecation.js';
import { analyzeMaintenance } from '../analyzers/maintenance.js';
import { analyzeLicense } from '../analyzers/license.js';
import { analyzeSize } from '../analyzers/size.js';
import { analyzeUnused, scanUsedPackages, isImplicitlyUsed } from '../analyzers/unused.js';

export interface AuditOptions {
  packageJsonPath?: string;
  config?: PkgHealthConfig;
  includeDev?: boolean;
  includePeer?: boolean;
  includeOptional?: boolean;
  concurrency?: number;
  skipUnused?: boolean;
  srcPaths?: string[];
  onProgress?: (event: ProgressEvent) => void;
}

export interface ProgressEvent {
  phase: 'resolving' | 'fetching' | 'scanning' | 'analyzing' | 'scoring';
  current: number;
  total: number;
  packageName?: string;
}

export async function audit(options?: AuditOptions): Promise<AuditReport> {
  const packageJsonPath = resolve(options?.packageJsonPath ?? './package.json');
  const projectRoot = dirname(packageJsonPath);

  // Load config
  const resolvedConfig = await loadConfig(packageJsonPath);
  applyOptionsToConfig(resolvedConfig, options);

  // Read package.json
  const pkg = await readPackageJson(packageJsonPath);

  // Phase 1: Resolve dependencies
  options?.onProgress?.({ phase: 'resolving', current: 0, total: 0 });
  const deps = await resolveDependencies({
    packageJsonPath,
    includeDev: resolvedConfig.include.dev,
    includePeer: resolvedConfig.include.peer,
    includeOptional: resolvedConfig.include.optional,
  });

  // Filter ignored packages
  const filteredDeps = deps.filter(d => !resolvedConfig.ignore.includes(d.name));

  // Phase 2: Fetch registry data
  const client = new RegistryClient({
    registryUrl: resolvedConfig.registry.url,
    concurrency: resolvedConfig.registry.concurrency,
    timeout: resolvedConfig.registry.timeout,
  });

  const packageNames = filteredDeps.map(d => d.name);
  const registryData = await client.fetchMany(packageNames, (name, current, total) => {
    options?.onProgress?.({ phase: 'fetching', current, total, packageName: name });
  });

  // Phase 3: Scan for unused packages
  let usedPackages = new Set<string>();
  if (!options?.skipUnused) {
    options?.onProgress?.({ phase: 'scanning', current: 0, total: 1 });
    usedPackages = await scanUsedPackages(
      projectRoot,
      resolvedConfig.unused.srcPaths,
      pkg.scripts
    );
    options?.onProgress?.({ phase: 'scanning', current: 1, total: 1 });
  }

  // Phase 4: Analyze each dependency
  const depReports: DependencyReport[] = [];
  const total = filteredDeps.length;

  for (let i = 0; i < filteredDeps.length; i++) {
    const dep = filteredDeps[i];
    const data = registryData.get(dep.name);
    options?.onProgress?.({ phase: 'analyzing', current: i + 1, total, packageName: dep.name });

    if (!data || 'error' in data) {
      // Registry fetch failed — generate a partial report
      depReports.push(createErrorReport(dep, data?.error ?? 'Unknown error'));
      continue;
    }

    const report = analyzeDependency(dep, data, pkg.license ?? null, resolvedConfig, usedPackages, options?.skipUnused);
    depReports.push(report);
  }

  // Compute overall score
  const scores = depReports.map(d => d.score);
  const overallScore = computeOverallScore(scores);

  return {
    projectName: pkg.name ?? 'unknown',
    projectVersion: pkg.version ?? '0.0.0',
    projectLicense: pkg.license ?? null,
    generatedAt: new Date().toISOString(),
    summary: {
      totalDependencies: depReports.length,
      healthyCount: depReports.filter(d => d.score >= 70).length,
      warningCount: depReports.filter(d => d.score >= 40 && d.score < 70).length,
      criticalCount: depReports.filter(d => d.score < 40).length,
      unusedCount: depReports.filter(d => !d.details.unused.isUsed).length,
      overallScore,
    },
    dependencies: depReports,
  };
}

function analyzeDependency(
  dep: DependencyEntry,
  metadata: PackageMetadata,
  projectLicense: string | null,
  config: ResolvedConfig,
  usedPackages: Set<string>,
  skipUnused?: boolean
): DependencyReport {
  const analyzerConfig: AnalyzerConfig = {
    maintenance: config.thresholds.maintenance,
    size: config.thresholds.size,
    license: {
      projectLicense,
      allowed: config.thresholds.license.allowed,
      blocked: config.thresholds.license.blocked,
    },
  };

  const deprecationResult = analyzeDeprecation(metadata);
  const maintenanceResult = analyzeMaintenance(metadata, analyzerConfig);
  const licenseResult = analyzeLicense(metadata, analyzerConfig);
  const sizeResult = analyzeSize(metadata, analyzerConfig);

  // Determine if package is used
  let isUsed = true;
  if (!skipUnused) {
    isUsed = usedPackages.has(dep.name) || isImplicitlyUsed(dep.name, config.unused.ignore);
  }
  const unusedResult = analyzeUnused(dep.name, isUsed);

  const results = {
    maintenance: maintenanceResult,
    license: licenseResult,
    size: sizeResult,
    deprecation: deprecationResult,
    unused: unusedResult,
  };

  const score = computeScore(results, config.weights);
  const grade = scoreToGrade(score);

  const allIssues = [
    ...deprecationResult.issues,
    ...maintenanceResult.issues,
    ...licenseResult.issues,
    ...sizeResult.issues,
    ...unusedResult.issues,
  ];

  return {
    name: dep.name,
    version: dep.resolvedVersion ?? dep.versionRange,
    dependencyType: dep.dependencyType,
    score,
    grade,
    issues: allIssues,
    details: {
      maintenance: {
        lastPublished: (maintenanceResult.metadata.lastPublished as string) ?? null,
        daysSincePublish: (maintenanceResult.metadata.daysSincePublish as number) ?? null,
        maintainerCount: maintenanceResult.metadata.maintainerCount as number,
        score: maintenanceResult.score,
      },
      license: {
        license: licenseResult.metadata.license as string | null,
        compatibility: licenseResult.metadata.compatibility as 'compatible' | 'warning' | 'incompatible' | 'unknown',
        score: licenseResult.score,
      },
      size: {
        unpackedSizeBytes: sizeResult.metadata.unpackedSizeBytes as number | null,
        fileCount: sizeResult.metadata.fileCount as number | null,
        directDependencies: sizeResult.metadata.directDependencies as number,
        score: sizeResult.score,
      },
      deprecation: {
        isDeprecated: deprecationResult.metadata.isDeprecated as boolean,
        message: (deprecationResult.metadata.message as string) ?? null,
        score: deprecationResult.score,
      },
      unused: {
        isUsed,
        score: unusedResult.score,
      },
    },
  };
}

function createErrorReport(dep: DependencyEntry, error: string): DependencyReport {
  return {
    name: dep.name,
    version: dep.resolvedVersion ?? dep.versionRange,
    dependencyType: dep.dependencyType,
    score: 50,
    grade: 'D',
    issues: [{
      severity: 'warning',
      message: `Could not fetch registry data: ${error}`,
    }],
    details: {
      maintenance: { lastPublished: null, daysSincePublish: null, maintainerCount: 0, score: 50 },
      license: { license: null, compatibility: 'unknown', score: 50 },
      size: { unpackedSizeBytes: null, fileCount: null, directDependencies: 0, score: 50 },
      deprecation: { isDeprecated: false, message: null, score: 100 },
      unused: { isUsed: true, score: 100 },
    },
  };
}

function applyOptionsToConfig(config: ResolvedConfig, options?: AuditOptions): void {
  if (options?.includeDev !== undefined) config.include.dev = options.includeDev;
  if (options?.includePeer !== undefined) config.include.peer = options.includePeer;
  if (options?.includeOptional !== undefined) config.include.optional = options.includeOptional;
  if (options?.concurrency !== undefined) config.registry.concurrency = options.concurrency;
  if (options?.srcPaths) config.unused.srcPaths = options.srcPaths;
}
