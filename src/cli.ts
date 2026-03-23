#!/usr/bin/env node

import { parseArgs } from 'node:util';
import { runAudit } from './cli/commands/audit.js';
import { runInit } from './cli/commands/init.js';

const VERSION = '0.1.0';

const HELP = `
  @thestacklabs/depguard v${VERSION}
  Audit npm dependencies for health issues

  Usage:
    depguard [options]
    depguard init

  Options:
    --path, -p <path>        Path to package.json (default: ./package.json)
    --json                   Output as JSON for CI/CD
    --no-dev                 Exclude devDependencies
    --include-peer           Include peerDependencies
    --include-optional       Include optionalDependencies
    --concurrency, -c <num>  Max parallel requests (default: 8)
    --threshold <num>        Min score; exit(1) if below (CI gate)
    --sort <field>           Sort by: score, name, size (default: score)
    --filter <severity>      Show: critical, warning, all (default: all)
    --no-unused              Skip unused dependency scanning
    --src <paths>            Source dirs to scan, comma-separated
    --verbose, -v            Show detailed per-dep analysis
    --no-color               Disable colors
    --help, -h               Show help
    --version                Show version

  Examples:
    npx @thestacklabs/depguard
    npx @thestacklabs/depguard --json --threshold 60
    npx @thestacklabs/depguard --no-dev --sort name
    npx @thestacklabs/depguard --src src,lib --verbose
`;

async function main(): Promise<void> {
  // Pre-process --no-* flags into positive flags for parseArgs compatibility
  const negations: Record<string, string> = {
    '--no-dev': '--skip-dev',
    '--no-unused': '--skip-unused',
    '--no-color': '--skip-color',
  };
  const rawArgs = process.argv.slice(2).map(arg => negations[arg] ?? arg);

  const { values, positionals } = parseArgs({
    args: rawArgs,
    allowPositionals: true,
    options: {
      path: { type: 'string', short: 'p', default: './package.json' },
      json: { type: 'boolean', default: false },
      'skip-dev': { type: 'boolean', default: false },
      'include-peer': { type: 'boolean', default: false },
      'include-optional': { type: 'boolean', default: false },
      concurrency: { type: 'string', short: 'c', default: '8' },
      threshold: { type: 'string' },
      sort: { type: 'string', default: 'score' },
      filter: { type: 'string' },
      'skip-unused': { type: 'boolean', default: false },
      src: { type: 'string' },
      verbose: { type: 'boolean', short: 'v', default: false },
      'skip-color': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
      version: { type: 'boolean', default: false },
    },
  });

  if (values.help) {
    console.log(HELP);
    process.exit(0);
  }

  if (values.version) {
    console.log(VERSION);
    process.exit(0);
  }

  if (values['skip-color']) {
    process.env.NO_COLOR = '1';
  }

  // Handle "init" subcommand
  if (positionals[0] === 'init') {
    const code = await runInit();
    process.exit(code);
  }

  // Default: audit
  const code = await runAudit({
    path: values.path as string,
    json: values.json as boolean,
    dev: !values['skip-dev'],
    includePeer: values['include-peer'] as boolean,
    includeOptional: values['include-optional'] as boolean,
    concurrency: parseInt(values.concurrency as string, 10),
    threshold: values.threshold ? parseInt(values.threshold as string, 10) : undefined,
    sort: values.sort as string,
    filter: values.filter as string | undefined,
    skipUnused: values['skip-unused'] as boolean,
    src: values.src ? (values.src as string).split(',') : undefined,
    verbose: values.verbose as boolean,
  });

  process.exit(code);
}

main();
