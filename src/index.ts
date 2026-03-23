// Main API
export { audit } from './core/analyzer.js';
export type { AuditOptions, ProgressEvent } from './core/analyzer.js';

// Report types
export type {
  AuditReport,
  DependencyReport,
  Issue,
  Grade,
  Severity,
  DependencyType,
} from './types/report.js';

// Config types
export type { PkgHealthConfig } from './types/config.js';

// Registry client (for advanced usage)
export { RegistryClient } from './core/registry.js';
export type { PackageMetadata, RegistryClientOptions } from './types/registry.js';

// Individual analyzers (for custom usage)
export { analyzeDeprecation } from './analyzers/deprecation.js';
export { analyzeMaintenance } from './analyzers/maintenance.js';
export { analyzeLicense } from './analyzers/license.js';
export { analyzeSize } from './analyzers/size.js';
export { analyzeUnused, scanUsedPackages } from './analyzers/unused.js';
