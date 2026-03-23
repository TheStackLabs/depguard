#!/usr/bin/env node
import {
  DEFAULT_CONFIG,
  audit
} from "./chunk-VSCAVEMT.js";

// src/cli.ts
import { parseArgs } from "util";

// src/cli/commands/audit.ts
import { resolve } from "path";

// src/cli/colors.ts
var enabled = process.env.NO_COLOR === void 0 && process.stdout.isTTY !== false;
function wrap(code, resetCode) {
  if (!enabled) return (text) => text;
  return (text) => `\x1B[${code}m${text}\x1B[${resetCode}m`;
}
var bold = wrap(1, 22);
var dim = wrap(2, 22);
var red = wrap(31, 39);
var green = wrap(32, 39);
var yellow = wrap(33, 39);
var blue = wrap(34, 39);
var cyan = wrap(36, 39);
var gray = wrap(90, 39);
function gradeColor(grade) {
  switch (grade) {
    case "A":
      return green;
    case "B":
      return blue;
    case "C":
      return yellow;
    case "D":
      return red;
    case "F":
      return red;
    default:
      return gray;
  }
}
function severityColor(severity) {
  switch (severity) {
    case "critical":
      return red;
    case "warning":
      return yellow;
    case "info":
      return gray;
    default:
      return gray;
  }
}

// src/cli/formatter.ts
function formatReport(report, verbose, filter) {
  const lines = [];
  lines.push("");
  lines.push(bold(`  depguard \u2014 ${report.projectName}@${report.projectVersion}`));
  lines.push("");
  const scoreColor = report.summary.overallScore >= 70 ? green : report.summary.overallScore >= 40 ? yellow : red;
  lines.push(bold("  Overall Health Score: ") + scoreColor(bold(`${report.summary.overallScore}/100`)));
  lines.push(
    `  ${green(`Healthy: ${report.summary.healthyCount}`)}  |  ${yellow(`Warning: ${report.summary.warningCount}`)}  |  ${red(`Critical: ${report.summary.criticalCount}`)}` + (report.summary.unusedCount > 0 ? `  |  ${cyan(`Unused: ${report.summary.unusedCount}`)}` : "")
  );
  lines.push("");
  const sorted = [...report.dependencies].sort((a, b) => a.score - b.score);
  let deps = sorted;
  if (filter === "critical") {
    deps = sorted.filter((d) => d.score < 40);
  } else if (filter === "warning") {
    deps = sorted.filter((d) => d.score < 70);
  }
  if (deps.length === 0) {
    lines.push(green("  All dependencies are healthy!"));
    lines.push("");
    return lines.join("\n");
  }
  const critical = deps.filter((d) => d.score < 40);
  if (critical.length > 0) {
    lines.push(red(bold(`  CRITICAL (${critical.length})`)));
    lines.push(dim("  " + "\u2500".repeat(60)));
    for (const dep of critical) {
      lines.push(formatDep(dep, verbose));
    }
    lines.push("");
  }
  const warnings = deps.filter((d) => d.score >= 40 && d.score < 70);
  if (warnings.length > 0) {
    lines.push(yellow(bold(`  WARNINGS (${warnings.length})`)));
    lines.push(dim("  " + "\u2500".repeat(60)));
    for (const dep of warnings) {
      lines.push(formatDep(dep, verbose));
    }
    lines.push("");
  }
  if (verbose) {
    const healthy = deps.filter((d) => d.score >= 70);
    if (healthy.length > 0) {
      lines.push(green(bold(`  HEALTHY (${healthy.length})`)));
      lines.push(dim("  " + "\u2500".repeat(60)));
      for (const dep of healthy) {
        lines.push(formatDep(dep, verbose));
      }
      lines.push("");
    }
  }
  lines.push(dim(`  ${report.summary.totalDependencies} dependencies analyzed at ${new Date(report.generatedAt).toLocaleTimeString()}`));
  lines.push("");
  return lines.join("\n");
}
function formatDep(dep, verbose) {
  const lines = [];
  const color = gradeColor(dep.grade);
  const typeTag = dep.dependencyType === "dev" ? dim(" [dev]") : "";
  lines.push(`  ${color(bold(dep.grade))} ${bold(dep.name)}@${dep.version}${typeTag}  ${dim(`score: ${dep.score}`)}`);
  for (const issue of dep.issues) {
    const ic = severityColor(issue.severity);
    const prefix = issue.severity === "critical" ? "!" : issue.severity === "warning" ? "~" : "-";
    lines.push(`    ${ic(prefix)} ${issue.message}`);
  }
  if (verbose) {
    lines.push(gray(`    maintenance: ${dep.details.maintenance.score}  license: ${dep.details.license.score}  size: ${dep.details.size.score}  deprecated: ${dep.details.deprecation.score}  unused: ${dep.details.unused.score}`));
  }
  return lines.join("\n");
}

// src/cli/json-formatter.ts
function formatJson(report) {
  return JSON.stringify(report, null, 2);
}

// src/cli/spinner.ts
var FRAMES = ["\u280B", "\u2819", "\u2839", "\u2838", "\u283C", "\u2834", "\u2826", "\u2827", "\u2807", "\u280F"];
var Spinner = class {
  frame = 0;
  timer = null;
  message = "";
  start(message) {
    this.message = message;
    if (!process.stdout.isTTY) {
      process.stdout.write(`${message}
`);
      return;
    }
    this.timer = setInterval(() => {
      const frame = FRAMES[this.frame % FRAMES.length];
      process.stdout.write(`\r${frame} ${this.message}`);
      this.frame++;
    }, 80);
  }
  update(message) {
    this.message = message;
  }
  stop(finalMessage) {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (process.stdout.isTTY) {
      process.stdout.write(`\r${"".padEnd(this.message.length + 4)}\r`);
    }
    if (finalMessage) {
      process.stdout.write(`${finalMessage}
`);
    }
  }
};

// src/cli/commands/audit.ts
async function runAudit(options) {
  const packageJsonPath = resolve(options.path);
  const spinner = new Spinner();
  if (!options.json) {
    spinner.start("Resolving dependencies...");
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
          case "resolving":
            spinner.update("Resolving dependencies...");
            break;
          case "fetching":
            spinner.update(`Fetching registry data... ${event.current}/${event.total}`);
            break;
          case "scanning":
            spinner.update("Scanning source files for unused packages...");
            break;
          case "analyzing":
            spinner.update(`Analyzing... ${event.current}/${event.total}`);
            break;
        }
      }
    });
    if (!options.json) {
      spinner.stop();
    }
    if (options.sort === "name") {
      report.dependencies.sort((a, b) => a.name.localeCompare(b.name));
    } else if (options.sort === "size") {
      report.dependencies.sort(
        (a, b) => (b.details.size.unpackedSizeBytes ?? 0) - (a.details.size.unpackedSizeBytes ?? 0)
      );
    }
    if (options.json) {
      console.log(formatJson(report));
    } else {
      console.log(formatReport(report, options.verbose, options.filter));
    }
    if (options.threshold !== void 0 && report.summary.overallScore < options.threshold) {
      if (!options.json) {
        console.error(`
  Score ${report.summary.overallScore} is below threshold ${options.threshold}
`);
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

// src/cli/commands/init.ts
import { writeFile } from "fs/promises";
import { resolve as resolve2 } from "path";
async function runInit() {
  const configPath = resolve2(".depguardrc.json");
  const config = {
    include: DEFAULT_CONFIG.include,
    weights: DEFAULT_CONFIG.weights,
    thresholds: DEFAULT_CONFIG.thresholds,
    unused: DEFAULT_CONFIG.unused,
    ignore: []
  };
  try {
    await writeFile(configPath, JSON.stringify(config, null, 2) + "\n");
    console.log(`Created ${configPath}`);
    return 0;
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 2;
  }
}

// src/cli.ts
var VERSION = "0.1.0";
var HELP = `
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
async function main() {
  const negations = {
    "--no-dev": "--skip-dev",
    "--no-unused": "--skip-unused",
    "--no-color": "--skip-color"
  };
  const rawArgs = process.argv.slice(2).map((arg) => negations[arg] ?? arg);
  const { values, positionals } = parseArgs({
    args: rawArgs,
    allowPositionals: true,
    options: {
      path: { type: "string", short: "p", default: "./package.json" },
      json: { type: "boolean", default: false },
      "skip-dev": { type: "boolean", default: false },
      "include-peer": { type: "boolean", default: false },
      "include-optional": { type: "boolean", default: false },
      concurrency: { type: "string", short: "c", default: "8" },
      threshold: { type: "string" },
      sort: { type: "string", default: "score" },
      filter: { type: "string" },
      "skip-unused": { type: "boolean", default: false },
      src: { type: "string" },
      verbose: { type: "boolean", short: "v", default: false },
      "skip-color": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", default: false }
    }
  });
  if (values.help) {
    console.log(HELP);
    process.exit(0);
  }
  if (values.version) {
    console.log(VERSION);
    process.exit(0);
  }
  if (values["skip-color"]) {
    process.env.NO_COLOR = "1";
  }
  if (positionals[0] === "init") {
    const code2 = await runInit();
    process.exit(code2);
  }
  const code = await runAudit({
    path: values.path,
    json: values.json,
    dev: !values["skip-dev"],
    includePeer: values["include-peer"],
    includeOptional: values["include-optional"],
    concurrency: parseInt(values.concurrency, 10),
    threshold: values.threshold ? parseInt(values.threshold, 10) : void 0,
    sort: values.sort,
    filter: values.filter,
    skipUnused: values["skip-unused"],
    src: values.src ? values.src.split(",") : void 0,
    verbose: values.verbose
  });
  process.exit(code);
}
main();
//# sourceMappingURL=cli.js.map