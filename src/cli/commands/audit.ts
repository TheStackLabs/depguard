import { resolve } from 'node:path';
import { audit } from '../../core/analyzer.js';
import { formatReport } from '../formatter.js';
import { formatJson } from '../json-formatter.js';
import { Spinner } from '../spinner.js';

export interface AuditCommandOptions {
  path: string;
  json: boolean;
  dev: boolean;
  includePeer: boolean;
  includeOptional: boolean;
  concurrency: number;
  threshold?: number;
  sort: string;
  filter?: string;
  skipUnused: boolean;
  src?: string[];
  verbose: boolean;
}

export async function runAudit(options: AuditCommandOptions): Promise<number> {
  const packageJsonPath = resolve(options.path);
  const spinner = new Spinner();

  if (!options.json) {
    spinner.start('Resolving dependencies...');
  }

  try {
    const report = await audit({
      packageJsonPath,
      includeDev: options.dev,
      includePeer: options.includePeer,
      includeOptional: options.includeOptional,
      concurrency: options.concurrency,
      skipUnused: options.skipUnused,
      srcPaths: options.src,
      onProgress: (event) => {
        if (options.json) return;
        switch (event.phase) {
          case 'resolving':
            spinner.update('Resolving dependencies...');
            break;
          case 'fetching':
            spinner.update(`Fetching registry data... ${event.current}/${event.total}`);
            break;
          case 'scanning':
            spinner.update('Scanning source files for unused packages...');
            break;
          case 'analyzing':
            spinner.update(`Analyzing... ${event.current}/${event.total}`);
            break;
        }
      },
    });

    if (!options.json) {
      spinner.stop();
    }

    // Sort
    if (options.sort === 'name') {
      report.dependencies.sort((a, b) => a.name.localeCompare(b.name));
    } else if (options.sort === 'size') {
      report.dependencies.sort((a, b) =>
        (b.details.size.unpackedSizeBytes ?? 0) - (a.details.size.unpackedSizeBytes ?? 0)
      );
    }
    // Default sort by score is done in formatter

    // Output
    if (options.json) {
      console.log(formatJson(report));
    } else {
      console.log(formatReport(report, options.verbose, options.filter));
    }

    // Exit code based on threshold
    if (options.threshold !== undefined && report.summary.overallScore < options.threshold) {
      if (!options.json) {
        console.error(`\n  Score ${report.summary.overallScore} is below threshold ${options.threshold}\n`);
      }
      return 1;
    }

    return 0;
  } catch (err) {
    spinner.stop();
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 2;
  }
}
