interface PkgHealthConfig {
    include?: {
        dev?: boolean;
        peer?: boolean;
        optional?: boolean;
    };
    weights?: {
        maintenance?: number;
        license?: number;
        size?: number;
        deprecation?: number;
        unused?: number;
    };
    thresholds?: {
        maintenance?: {
            staleDays?: number;
            criticalStaleDays?: number;
        };
        size?: {
            maxUnpackedSize?: number;
            maxDependencies?: number;
        };
        license?: {
            allowed?: string[];
            blocked?: string[];
        };
    };
    unused?: {
        srcPaths?: string[];
        ignore?: string[];
    };
    ignore?: string[];
    registry?: {
        url?: string;
        concurrency?: number;
        timeout?: number;
    };
}

type Grade = 'A' | 'B' | 'C' | 'D' | 'F';
type Severity = 'critical' | 'warning' | 'info';
type DependencyType = 'production' | 'dev' | 'peer' | 'optional';
interface Issue {
    severity: Severity;
    message: string;
    details?: string;
}
interface MaintenanceDetails {
    lastPublished: string | null;
    daysSincePublish: number | null;
    maintainerCount: number;
    score: number;
}
interface LicenseDetails {
    license: string | null;
    compatibility: 'compatible' | 'warning' | 'incompatible' | 'unknown';
    score: number;
}
interface SizeDetails {
    unpackedSizeBytes: number | null;
    fileCount: number | null;
    directDependencies: number;
    score: number;
}
interface DeprecationDetails {
    isDeprecated: boolean;
    message: string | null;
    score: number;
}
interface UnusedDetails {
    isUsed: boolean;
    score: number;
}
interface DependencyReport {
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
interface AuditReport {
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

interface AuditOptions {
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
interface ProgressEvent {
    phase: 'resolving' | 'fetching' | 'scanning' | 'analyzing' | 'scoring';
    current: number;
    total: number;
    packageName?: string;
}
declare function audit(options?: AuditOptions): Promise<AuditReport>;

interface RegistryClientOptions {
    registryUrl?: string;
    concurrency?: number;
    timeout?: number;
    retries?: number;
}
interface PackageMetadata {
    name: string;
    license: string | null;
    repository: {
        type: string;
        url: string;
    } | null;
    time: Record<string, string>;
    latestVersion: string;
    deprecated: string | false;
    maintainers: Array<{
        name: string;
        email?: string;
    }>;
    dist: {
        unpackedSize?: number;
        fileCount?: number;
    };
    dependencies: Record<string, string>;
    dependencyCount: number;
}
interface RegistryError {
    name: string;
    error: string;
    statusCode?: number;
}

declare class RegistryClient {
    private registryUrl;
    private concurrency;
    private timeout;
    private retries;
    constructor(options?: RegistryClientOptions);
    fetchPackage(name: string): Promise<PackageMetadata>;
    fetchMany(names: string[], onProgress?: (name: string, index: number, total: number) => void): Promise<Map<string, PackageMetadata | RegistryError>>;
    private fetchWithRetry;
    private parseMetadata;
}

interface AnalyzerResult {
    analyzer: string;
    score: number;
    issues: Issue[];
    metadata: Record<string, unknown>;
}
interface AnalyzerInput {
    name: string;
    license: string | null;
    repository: {
        type: string;
        url: string;
    } | null;
    time: Record<string, string>;
    latestVersion: string;
    deprecated: string | false;
    maintainers: Array<{
        name: string;
        email?: string;
    }>;
    dist: {
        unpackedSize?: number;
        fileCount?: number;
    };
    dependencies: Record<string, string>;
    dependencyCount: number;
}
interface AnalyzerConfig {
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

declare function analyzeDeprecation(metadata: AnalyzerInput): AnalyzerResult;

declare function analyzeMaintenance(metadata: AnalyzerInput, config: AnalyzerConfig): AnalyzerResult;

declare function analyzeLicense(metadata: AnalyzerInput, config: AnalyzerConfig): AnalyzerResult;

declare function analyzeSize(metadata: AnalyzerInput, config: AnalyzerConfig): AnalyzerResult;

declare function scanUsedPackages(projectRoot: string, srcPaths: string[], scripts: Record<string, string> | undefined): Promise<Set<string>>;
declare function analyzeUnused(packageName: string, isUsed: boolean): AnalyzerResult;

export { type AuditOptions, type AuditReport, type DependencyReport, type DependencyType, type Grade, type Issue, type PackageMetadata, type PkgHealthConfig, type ProgressEvent, RegistryClient, type RegistryClientOptions, type Severity, analyzeDeprecation, analyzeLicense, analyzeMaintenance, analyzeSize, analyzeUnused, audit, scanUsedPackages };
