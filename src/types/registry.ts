export interface RegistryClientOptions {
  registryUrl?: string;
  concurrency?: number;
  timeout?: number;
  retries?: number;
}

export interface PackageMetadata {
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

export interface RegistryError {
  name: string;
  error: string;
  statusCode?: number;
}
