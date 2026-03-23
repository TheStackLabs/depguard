export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';
export type Severity = 'critical' | 'warning' | 'info';
export type DependencyType = 'production' | 'dev' | 'peer' | 'optional';

export interface Issue {
  severity: Severity;
  message: string;
  details?: string;
}

export interface MaintenanceDetails {
  lastPublished: string | null;
  daysSincePublish: number | null;
  maintainerCount: number;
  score: number;
}

export interface LicenseDetails {
  license: string | null;
  compatibility: 'compatible' | 'warning' | 'incompatible' | 'unknown';
  score: number;
}

export interface SizeDetails {
  unpackedSizeBytes: number | null;
  fileCount: number | null;
  directDependencies: number;
  score: number;
}

export interface DeprecationDetails {
  isDeprecated: boolean;
  message: string | null;
  score: number;
}

export interface UnusedDetails {
  isUsed: boolean;
  score: number;
}

export interface DependencyReport {
  name: string;
  version: string;
  dependencyType: DependencyType;
  score: number;
  grade: Grade;
  issues: Issue[];
  details: {
    maintenance: MaintenanceDetails;
    license: LicenseDetails;
    size: SizeDetails;
    deprecation: DeprecationDetails;
    unused: UnusedDetails;
  };
}

export interface AuditReport {
  projectName: string;
  projectVersion: string;
  projectLicense: string | null;
  generatedAt: string;
  summary: {
    totalDependencies: number;
    healthyCount: number;
    warningCount: number;
    criticalCount: number;
    unusedCount: number;
    overallScore: number;
  };
  dependencies: DependencyReport[];
}
