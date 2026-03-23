import type { PackageMetadata, RegistryClientOptions, RegistryError } from '../types/registry.js';

const DEFAULT_REGISTRY = 'https://registry.npmjs.org';
const DEFAULT_CONCURRENCY = 8;
const DEFAULT_TIMEOUT = 10_000;
const DEFAULT_RETRIES = 2;

export class RegistryClient {
  private registryUrl: string;
  private concurrency: number;
  private timeout: number;
  private retries: number;

  constructor(options?: RegistryClientOptions) {
    this.registryUrl = options?.registryUrl ?? DEFAULT_REGISTRY;
    this.concurrency = options?.concurrency ?? DEFAULT_CONCURRENCY;
    this.timeout = options?.timeout ?? DEFAULT_TIMEOUT;
    this.retries = options?.retries ?? DEFAULT_RETRIES;
  }

  async fetchPackage(name: string): Promise<PackageMetadata> {
    const url = `${this.registryUrl}/${encodeURIComponent(name).replace('%40', '@')}`;
    const data = await this.fetchWithRetry(url);
    return this.parseMetadata(name, data);
  }

  async fetchMany(
    names: string[],
    onProgress?: (name: string, index: number, total: number) => void
  ): Promise<Map<string, PackageMetadata | RegistryError>> {
    const results = new Map<string, PackageMetadata | RegistryError>();
    let index = 0;
    const total = names.length;

    const pool = async () => {
      while (true) {
        const i = index++;
        if (i >= names.length) break;
        const name = names[i];
        try {
          const metadata = await this.fetchPackage(name);
          results.set(name, metadata);
        } catch (err) {
          results.set(name, {
            name,
            error: err instanceof Error ? err.message : String(err),
          });
        }
        onProgress?.(name, i + 1, total);
      }
    };

    const workers = Array.from({ length: Math.min(this.concurrency, names.length) }, () => pool());
    await Promise.all(workers);
    return results;
  }

  private async fetchWithRetry(url: string, attempt = 0): Promise<Record<string, unknown>> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeout);

      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (response.status === 404) {
        throw new Error('Package not found on registry');
      }

      if (response.status === 429 || response.status >= 500) {
        if (attempt < this.retries) {
          const retryAfter = response.headers.get('Retry-After');
          const delay = retryAfter
            ? parseInt(retryAfter, 10) * 1000
            : Math.pow(2, attempt) * 500;
          await sleep(delay);
          return this.fetchWithRetry(url, attempt + 1);
        }
        throw new Error(`Registry returned ${response.status}`);
      }

      if (!response.ok) {
        throw new Error(`Registry returned ${response.status}`);
      }

      return await response.json() as Record<string, unknown>;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        if (attempt < this.retries) {
          await sleep(Math.pow(2, attempt) * 500);
          return this.fetchWithRetry(url, attempt + 1);
        }
        throw new Error('Request timed out');
      }
      throw err;
    }
  }

  private parseMetadata(name: string, data: Record<string, unknown>): PackageMetadata {
    const distTags = data['dist-tags'] as Record<string, string> | undefined;
    const latestVersion = distTags?.latest ?? '';

    const versions = data.versions as Record<string, Record<string, unknown>> | undefined;
    const latestData = versions?.[latestVersion] ?? {};

    const time = (data.time as Record<string, string>) ?? {};
    const deprecated = latestData.deprecated as string | undefined;

    const dist = (latestData.dist as Record<string, unknown>) ?? {};
    const deps = (latestData.dependencies as Record<string, string>) ?? {};

    let license: string | null = null;
    const rawLicense = latestData.license ?? data.license;
    if (typeof rawLicense === 'string') {
      license = rawLicense;
    } else if (rawLicense && typeof rawLicense === 'object' && 'type' in (rawLicense as Record<string, unknown>)) {
      license = (rawLicense as Record<string, string>).type;
    }

    let repository: { type: string; url: string } | null = null;
    const rawRepo = latestData.repository ?? data.repository;
    if (rawRepo && typeof rawRepo === 'object') {
      const repo = rawRepo as Record<string, unknown>;
      if (typeof repo.url === 'string') {
        repository = {
          type: (repo.type as string) ?? 'git',
          url: repo.url,
        };
      }
    }

    const maintainers = (data.maintainers as Array<{ name: string; email?: string }>) ?? [];

    return {
      name,
      license,
      repository,
      time,
      latestVersion,
      deprecated: deprecated ?? false,
      maintainers,
      dist: {
        unpackedSize: dist.unpackedSize as number | undefined,
        fileCount: dist.fileCount as number | undefined,
      },
      dependencies: deps,
      dependencyCount: Object.keys(deps).length,
    };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
