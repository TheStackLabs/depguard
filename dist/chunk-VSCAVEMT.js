// src/core/registry.ts
var DEFAULT_REGISTRY = "https://registry.npmjs.org";
var DEFAULT_CONCURRENCY = 8;
var DEFAULT_TIMEOUT = 1e4;
var DEFAULT_RETRIES = 2;
var RegistryClient = class {
  registryUrl;
  concurrency;
  timeout;
  retries;
  constructor(options) {
    this.registryUrl = options?.registryUrl ?? DEFAULT_REGISTRY;
    this.concurrency = options?.concurrency ?? DEFAULT_CONCURRENCY;
    this.timeout = options?.timeout ?? DEFAULT_TIMEOUT;
    this.retries = options?.retries ?? DEFAULT_RETRIES;
  }
  async fetchPackage(name) {
    const url = `${this.registryUrl}/${encodeURIComponent(name).replace("%40", "@")}`;
    const data = await this.fetchWithRetry(url);
    return this.parseMetadata(name, data);
  }
  async fetchMany(names, onProgress) {
    const results = /* @__PURE__ */ new Map();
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
            error: err instanceof Error ? err.message : String(err)
          });
        }
        onProgress?.(name, i + 1, total);
      }
    };
    const workers = Array.from({ length: Math.min(this.concurrency, names.length) }, () => pool());
    await Promise.all(workers);
    return results;
  }
  async fetchWithRetry(url, attempt = 0) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeout);
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: controller.signal
      });
      clearTimeout(timer);
      if (response.status === 404) {
        throw new Error("Package not found on registry");
      }
      if (response.status === 429 || response.status >= 500) {
        if (attempt < this.retries) {
          const retryAfter = response.headers.get("Retry-After");
          const delay = retryAfter ? parseInt(retryAfter, 10) * 1e3 : Math.pow(2, attempt) * 500;
          await sleep(delay);
          return this.fetchWithRetry(url, attempt + 1);
        }
        throw new Error(`Registry returned ${response.status}`);
      }
      if (!response.ok) {
        throw new Error(`Registry returned ${response.status}`);
      }
      return await response.json();
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        if (attempt < this.retries) {
          await sleep(Math.pow(2, attempt) * 500);
          return this.fetchWithRetry(url, attempt + 1);
        }
        throw new Error("Request timed out");
      }
      throw err;
    }
  }
  parseMetadata(name, data) {
    const distTags = data["dist-tags"];
    const latestVersion = distTags?.latest ?? "";
    const versions = data.versions;
    const latestData = versions?.[latestVersion] ?? {};
    const time = data.time ?? {};
    const deprecated = latestData.deprecated;
    const dist = latestData.dist ?? {};
    const deps = latestData.dependencies ?? {};
    let license = null;
    const rawLicense = latestData.license ?? data.license;
    if (typeof rawLicense === "string") {
      license = rawLicense;
    } else if (rawLicense && typeof rawLicense === "object" && "type" in rawLicense) {
      license = rawLicense.type;
    }
    let repository = null;
    const rawRepo = latestData.repository ?? data.repository;
    if (rawRepo && typeof rawRepo === "object") {
      const repo = rawRepo;
      if (typeof repo.url === "string") {
        repository = {
          type: repo.type ?? "git",
          url: repo.url
        };
      }
    }
    const maintainers = data.maintainers ?? [];
    return {
      name,
      license,
      repository,
      time,
      latestVersion,
      deprecated: deprecated ?? false,
      maintainers,
      dist: {
        unpackedSize: dist.unpackedSize,
        fileCount: dist.fileCount
      },
      dependencies: deps,
      dependencyCount: Object.keys(deps).length
    };
  }
};
function sleep(ms) {
  return new Promise((resolve2) => setTimeout(resolve2, ms));
}

// src/analyzers/deprecation.ts
function analyzeDeprecation(metadata) {
  if (metadata.deprecated) {
    return {
      analyzer: "deprecation",
      score: 0,
      issues: [{
        severity: "critical",
        message: `DEPRECATED: ${metadata.deprecated}`
      }],
      metadata: { isDeprecated: true, message: metadata.deprecated }
    };
  }
  return {
    analyzer: "deprecation",
    score: 100,
    issues: [],
    metadata: { isDeprecated: false, message: null }
  };
}

// src/analyzers/maintenance.ts
function analyzeMaintenance(metadata, config) {
  const staleDays = config.maintenance?.staleDays ?? 730;
  const criticalStaleDays = config.maintenance?.criticalStaleDays ?? 1460;
  const issues = [];
  const lastPublishDate = metadata.time[metadata.latestVersion];
  let daysSincePublish = null;
  let score = 100;
  if (lastPublishDate) {
    const publishTime = new Date(lastPublishDate).getTime();
    const now = Date.now();
    daysSincePublish = Math.floor((now - publishTime) / (1e3 * 60 * 60 * 24));
    if (daysSincePublish <= 365) {
      score = 100;
    } else if (daysSincePublish <= staleDays) {
      score = Math.round(100 - (daysSincePublish - 365) / (staleDays - 365) * 50);
    } else if (daysSincePublish <= criticalStaleDays) {
      score = Math.round(50 - (daysSincePublish - staleDays) / (criticalStaleDays - staleDays) * 50);
    } else {
      score = 0;
    }
    if (daysSincePublish > criticalStaleDays) {
      const years = (daysSincePublish / 365).toFixed(1);
      issues.push({
        severity: "critical",
        message: `Last published ${years} years ago`,
        details: `Last version ${metadata.latestVersion} published on ${lastPublishDate.split("T")[0]}`
      });
    } else if (daysSincePublish > staleDays) {
      const years = (daysSincePublish / 365).toFixed(1);
      issues.push({
        severity: "warning",
        message: `Last published ${years} years ago`,
        details: `Last version ${metadata.latestVersion} published on ${lastPublishDate.split("T")[0]}`
      });
    }
  } else {
    score = 50;
    issues.push({
      severity: "warning",
      message: "Unable to determine last publish date"
    });
  }
  if (metadata.maintainers.length === 1) {
    issues.push({
      severity: "info",
      message: "Single maintainer (bus factor risk)"
    });
  }
  return {
    analyzer: "maintenance",
    score: Math.max(0, Math.min(100, score)),
    issues,
    metadata: {
      lastPublished: lastPublishDate ?? null,
      daysSincePublish,
      maintainerCount: metadata.maintainers.length
    }
  };
}

// src/analyzers/license.ts
var PERMISSIVE = /* @__PURE__ */ new Set([
  "MIT",
  "ISC",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "Apache-2.0",
  "0BSD",
  "Unlicense",
  "CC0-1.0",
  "BlueOak-1.0.0"
]);
var WEAK_COPYLEFT = /* @__PURE__ */ new Set([
  "LGPL-2.1",
  "LGPL-2.1-only",
  "LGPL-2.1-or-later",
  "LGPL-3.0",
  "LGPL-3.0-only",
  "LGPL-3.0-or-later",
  "MPL-2.0",
  "EPL-1.0",
  "EPL-2.0"
]);
var STRONG_COPYLEFT = /* @__PURE__ */ new Set([
  "GPL-2.0",
  "GPL-2.0-only",
  "GPL-2.0-or-later",
  "GPL-3.0",
  "GPL-3.0-only",
  "GPL-3.0-or-later",
  "AGPL-3.0",
  "AGPL-3.0-only",
  "AGPL-3.0-or-later"
]);
function analyzeLicense(metadata, config) {
  const depLicense = metadata.license;
  const projectLicense = config.license?.projectLicense ?? null;
  const issues = [];
  if (depLicense && config.license?.blocked?.includes(depLicense)) {
    return {
      analyzer: "license",
      score: 0,
      issues: [{
        severity: "critical",
        message: `License "${depLicense}" is in blocklist`
      }],
      metadata: { license: depLicense, compatibility: "incompatible" }
    };
  }
  if (depLicense && config.license?.allowed?.length && config.license.allowed.includes(depLicense)) {
    return {
      analyzer: "license",
      score: 100,
      issues: [],
      metadata: { license: depLicense, compatibility: "compatible" }
    };
  }
  if (!depLicense) {
    return {
      analyzer: "license",
      score: 30,
      issues: [{
        severity: "warning",
        message: "No license specified"
      }],
      metadata: { license: null, compatibility: "unknown" }
    };
  }
  const licenses = parseSpdxOr(depLicense);
  const bestResult = licenses.map((l) => evaluateLicense(l, projectLicense)).sort((a, b) => b.score - a.score)[0];
  if (bestResult) {
    issues.push(...bestResult.issues);
    return {
      analyzer: "license",
      score: bestResult.score,
      issues,
      metadata: { license: depLicense, compatibility: bestResult.compatibility }
    };
  }
  return {
    analyzer: "license",
    score: 50,
    issues: [{ severity: "info", message: `Unrecognized license: "${depLicense}"` }],
    metadata: { license: depLicense, compatibility: "unknown" }
  };
}
function parseSpdxOr(expression) {
  const cleaned = expression.replace(/[()]/g, "").trim();
  if (cleaned.includes(" OR ")) {
    return cleaned.split(" OR ").map((s) => s.trim());
  }
  return [cleaned];
}
function evaluateLicense(depLicense, projectLicense) {
  const issues = [];
  const projectIsPermissive = !projectLicense || PERMISSIVE.has(projectLicense);
  if (PERMISSIVE.has(depLicense)) {
    return { score: 100, compatibility: "compatible", issues: [] };
  }
  if (WEAK_COPYLEFT.has(depLicense)) {
    if (projectIsPermissive) {
      issues.push({
        severity: "warning",
        message: `Weak copyleft license: ${depLicense}`,
        details: "May require sharing modifications to this specific library"
      });
      return { score: 50, compatibility: "warning", issues };
    }
    return { score: 80, compatibility: "compatible", issues: [] };
  }
  if (STRONG_COPYLEFT.has(depLicense)) {
    if (projectIsPermissive) {
      issues.push({
        severity: "critical",
        message: `Copyleft license: ${depLicense}`,
        details: "Incompatible with permissive project license \u2014 may require relicensing"
      });
      return { score: 0, compatibility: "incompatible", issues };
    }
    return { score: 60, compatibility: "warning", issues: [] };
  }
  issues.push({ severity: "info", message: `Unrecognized license: "${depLicense}"` });
  return { score: 50, compatibility: "unknown", issues };
}

// src/analyzers/size.ts
function analyzeSize(metadata, config) {
  const maxSize = config.size?.maxUnpackedSize ?? 2e6;
  const maxDeps = config.size?.maxDependencies ?? 30;
  const issues = [];
  let sizeScore = 100;
  const unpackedSize = metadata.dist.unpackedSize;
  if (unpackedSize != null) {
    if (unpackedSize > maxSize) {
      sizeScore = 0;
      issues.push({
        severity: "critical",
        message: `Unpacked size: ${formatBytes(unpackedSize)}`,
        details: `Exceeds ${formatBytes(maxSize)} threshold`
      });
    } else if (unpackedSize > maxSize / 4) {
      sizeScore = Math.round(100 - (unpackedSize - maxSize / 4) / (maxSize * 0.75) * 100);
      issues.push({
        severity: "warning",
        message: `Unpacked size: ${formatBytes(unpackedSize)}`
      });
    }
  }
  let depScore = 100;
  const depCount = metadata.dependencyCount;
  if (depCount > maxDeps) {
    depScore = 0;
    issues.push({
      severity: "critical",
      message: `${depCount} direct dependencies`,
      details: `Exceeds ${maxDeps} threshold`
    });
  } else if (depCount > maxDeps / 2) {
    depScore = Math.round(100 - (depCount - maxDeps / 2) / (maxDeps / 2) * 100);
    issues.push({
      severity: "warning",
      message: `${depCount} direct dependencies`
    });
  } else if (depCount > 5) {
    issues.push({
      severity: "info",
      message: `${depCount} direct dependencies`
    });
  }
  const score = Math.max(0, Math.min(100, Math.round(sizeScore * 0.6 + depScore * 0.4)));
  return {
    analyzer: "size",
    score,
    issues,
    metadata: {
      unpackedSizeBytes: unpackedSize ?? null,
      fileCount: metadata.dist.fileCount ?? null,
      directDependencies: depCount
    }
  };
}
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// src/analyzers/unused.ts
import { readFile, readdir, stat } from "fs/promises";
import { join, extname } from "path";

// src/config/defaults.ts
var DEFAULT_CONFIG = {
  include: {
    dev: true,
    peer: false,
    optional: false
  },
  weights: {
    maintenance: 0.3,
    license: 0.2,
    size: 0.1,
    deprecation: 0.2,
    unused: 0.2
  },
  thresholds: {
    maintenance: {
      staleDays: 730,
      criticalStaleDays: 1460
    },
    size: {
      maxUnpackedSize: 2e6,
      maxDependencies: 30
    },
    license: {
      allowed: [],
      blocked: []
    }
  },
  unused: {
    srcPaths: ["src", "lib", "app", "pages", "components", "."],
    ignore: []
  },
  ignore: [],
  registry: {
    url: "https://registry.npmjs.org",
    concurrency: 8,
    timeout: 1e4
  }
};
var IMPLICIT_USE_PATTERNS = [
  "@types/",
  "typescript",
  "tsup",
  "esbuild",
  "webpack",
  "vite",
  "rollup",
  "eslint",
  "prettier",
  "stylelint",
  "vitest",
  "jest",
  "mocha",
  "nyc",
  "c8",
  "husky",
  "lint-staged",
  "commitlint",
  "ts-node",
  "tsx",
  "nodemon"
];

// src/analyzers/unused.ts
var SOURCE_EXTENSIONS = /* @__PURE__ */ new Set([".js", ".ts", ".jsx", ".tsx", ".mjs", ".cjs"]);
var MAX_DEPTH = 10;
var IMPORT_PATTERNS = [
  /import\s+.*?\s+from\s+['"]([^'"./][^'"]*)['"]/g,
  // import x from 'pkg'
  /import\s+['"]([^'"./][^'"]*)['"]/g,
  // import 'pkg' (side-effect)
  /require\s*\(\s*['"]([^'"./][^'"]*)['"]\s*\)/g,
  // require('pkg')
  /import\s*\(\s*['"]([^'"./][^'"]*)['"]\s*\)/g
  // import('pkg') dynamic
];
async function scanUsedPackages(projectRoot, srcPaths, scripts) {
  const usedPackages = /* @__PURE__ */ new Set();
  for (const srcPath of srcPaths) {
    const fullPath = join(projectRoot, srcPath);
    try {
      await scanDirectory(fullPath, usedPackages, 0);
    } catch {
    }
  }
  if (scripts) {
    for (const script of Object.values(scripts)) {
      const words = script.split(/\s+/);
      for (const word of words) {
        const cleaned = word.replace(/^(npx|yarn|pnpm\s+exec)\s+/, "");
        if (cleaned && !cleaned.startsWith("-") && !cleaned.startsWith("/") && !cleaned.startsWith(".")) {
          usedPackages.add(normalizePackageName(cleaned));
        }
      }
    }
  }
  return usedPackages;
}
async function scanDirectory(dir, used, depth) {
  if (depth > MAX_DEPTH) return;
  let entries;
  try {
    entries = await readdir(dir);
  } catch {
    return;
  }
  const promises = [];
  for (const entry of entries) {
    if (entry === "node_modules" || entry === ".git" || entry === "dist" || entry === "build" || entry === "coverage" || entry === ".next" || entry === ".nuxt") {
      continue;
    }
    const fullPath = join(dir, entry);
    promises.push(processEntry(fullPath, entry, used, depth));
  }
  await Promise.all(promises);
}
async function processEntry(fullPath, entry, used, depth) {
  const info = await stat(fullPath);
  if (info.isDirectory()) {
    await scanDirectory(fullPath, used, depth + 1);
  } else if (SOURCE_EXTENSIONS.has(extname(entry))) {
    await scanFile(fullPath, used);
  }
}
async function scanFile(filePath, used) {
  let content;
  try {
    content = await readFile(filePath, "utf-8");
  } catch {
    return;
  }
  for (const pattern of IMPORT_PATTERNS) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(content)) !== null) {
      const rawName = match[1];
      used.add(normalizePackageName(rawName));
    }
  }
}
function normalizePackageName(raw) {
  if (raw.startsWith("@")) {
    const parts = raw.split("/");
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : raw;
  }
  return raw.split("/")[0];
}
function isImplicitlyUsed(name, userIgnore) {
  if (userIgnore.includes(name)) return true;
  for (const pattern of IMPLICIT_USE_PATTERNS) {
    if (pattern.endsWith("/")) {
      if (name.startsWith(pattern)) return true;
    } else {
      if (name === pattern) return true;
      if (name.startsWith(`${pattern}-`)) return true;
    }
  }
  return false;
}
function analyzeUnused(packageName, isUsed) {
  if (isUsed) {
    return {
      analyzer: "unused",
      score: 100,
      issues: [],
      metadata: { isUsed: true }
    };
  }
  return {
    analyzer: "unused",
    score: 0,
    issues: [{
      severity: "critical",
      message: `Package "${packageName}" is installed but never imported`,
      details: "Consider removing it to reduce bundle size and attack surface"
    }],
    metadata: { isUsed: false }
  };
}

// src/core/analyzer.ts
import { dirname as dirname3, resolve } from "path";

// src/config/loader.ts
import { readFile as readFile2 } from "fs/promises";
import { join as join2, dirname } from "path";
async function loadConfig(packageJsonPath, configPath) {
  let userConfig = {};
  if (configPath) {
    const raw = await readFile2(configPath, "utf-8");
    userConfig = JSON.parse(raw);
  } else {
    const dir = dirname(packageJsonPath);
    try {
      const raw = await readFile2(join2(dir, ".depguardrc.json"), "utf-8");
      userConfig = JSON.parse(raw);
    } catch {
      try {
        const raw = await readFile2(packageJsonPath, "utf-8");
        const pkg = JSON.parse(raw);
        if (pkg["depguard"]) {
          userConfig = pkg["depguard"];
        }
      } catch {
      }
    }
  }
  return mergeConfig(userConfig);
}
function mergeConfig(user) {
  return {
    include: { ...DEFAULT_CONFIG.include, ...user.include },
    weights: { ...DEFAULT_CONFIG.weights, ...user.weights },
    thresholds: {
      maintenance: { ...DEFAULT_CONFIG.thresholds.maintenance, ...user.thresholds?.maintenance },
      size: { ...DEFAULT_CONFIG.thresholds.size, ...user.thresholds?.size },
      license: { ...DEFAULT_CONFIG.thresholds.license, ...user.thresholds?.license }
    },
    unused: { ...DEFAULT_CONFIG.unused, ...user.unused },
    ignore: user.ignore ?? DEFAULT_CONFIG.ignore,
    registry: { ...DEFAULT_CONFIG.registry, ...user.registry }
  };
}

// src/core/resolver.ts
import { readFile as readFile3 } from "fs/promises";
import { join as join3, dirname as dirname2 } from "path";
async function readPackageJson(path) {
  const raw = await readFile3(path, "utf-8");
  return JSON.parse(raw);
}
async function resolveDependencies(options) {
  const pkg = await readPackageJson(options.packageJsonPath);
  const dir = dirname2(options.packageJsonPath);
  const entries = [];
  const lockfileVersions = await readLockfile(dir);
  const addDeps = (deps, type) => {
    if (!deps) return;
    for (const [name, versionRange] of Object.entries(deps)) {
      entries.push({
        name,
        versionRange,
        resolvedVersion: lockfileVersions.get(name),
        dependencyType: type
      });
    }
  };
  addDeps(pkg.dependencies, "production");
  if (options.includeDev !== false) {
    addDeps(pkg.devDependencies, "dev");
  }
  if (options.includePeer) {
    addDeps(pkg.peerDependencies, "peer");
  }
  if (options.includeOptional) {
    addDeps(pkg.optionalDependencies, "optional");
  }
  return entries;
}
async function readLockfile(dir) {
  const versions = /* @__PURE__ */ new Map();
  try {
    const raw = await readFile3(join3(dir, "package-lock.json"), "utf-8");
    const lock = JSON.parse(raw);
    const packages = lock.packages;
    if (packages) {
      for (const [key, val] of Object.entries(packages)) {
        if (!key.startsWith("node_modules/")) continue;
        const name = key.replace("node_modules/", "");
        if (name.includes("node_modules/")) continue;
        if (val.version) {
          versions.set(name, val.version);
        }
      }
      return versions;
    }
    const deps = lock.dependencies;
    if (deps) {
      for (const [name, val] of Object.entries(deps)) {
        if (val.version) {
          versions.set(name, val.version);
        }
      }
    }
    return versions;
  } catch {
    return versions;
  }
}

// src/core/scorer.ts
function computeScore(results, weights) {
  const score = (results.maintenance?.score ?? 100) * weights.maintenance + (results.license?.score ?? 100) * weights.license + (results.size?.score ?? 100) * weights.size + (results.deprecation?.score ?? 100) * weights.deprecation + (results.unused?.score ?? 100) * weights.unused;
  return Math.max(0, Math.min(100, Math.round(score)));
}
function scoreToGrade(score) {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "F";
}
function computeOverallScore(scores) {
  if (scores.length === 0) return 100;
  const sum = scores.reduce((a, b) => a + b, 0);
  return Math.round(sum / scores.length);
}

// src/core/analyzer.ts
async function audit(options) {
  const packageJsonPath = resolve(options?.packageJsonPath ?? "./package.json");
  const projectRoot = dirname3(packageJsonPath);
  const resolvedConfig = await loadConfig(packageJsonPath);
  applyOptionsToConfig(resolvedConfig, options);
  const pkg = await readPackageJson(packageJsonPath);
  options?.onProgress?.({ phase: "resolving", current: 0, total: 0 });
  const deps = await resolveDependencies({
    packageJsonPath,
    includeDev: resolvedConfig.include.dev,
    includePeer: resolvedConfig.include.peer,
    includeOptional: resolvedConfig.include.optional
  });
  const filteredDeps = deps.filter((d) => !resolvedConfig.ignore.includes(d.name));
  const client = new RegistryClient({
    registryUrl: resolvedConfig.registry.url,
    concurrency: resolvedConfig.registry.concurrency,
    timeout: resolvedConfig.registry.timeout
  });
  const packageNames = filteredDeps.map((d) => d.name);
  const registryData = await client.fetchMany(packageNames, (name, current, total2) => {
    options?.onProgress?.({ phase: "fetching", current, total: total2, packageName: name });
  });
  let usedPackages = /* @__PURE__ */ new Set();
  if (!options?.skipUnused) {
    options?.onProgress?.({ phase: "scanning", current: 0, total: 1 });
    usedPackages = await scanUsedPackages(
      projectRoot,
      resolvedConfig.unused.srcPaths,
      pkg.scripts
    );
    options?.onProgress?.({ phase: "scanning", current: 1, total: 1 });
  }
  const depReports = [];
  const total = filteredDeps.length;
  for (let i = 0; i < filteredDeps.length; i++) {
    const dep = filteredDeps[i];
    const data = registryData.get(dep.name);
    options?.onProgress?.({ phase: "analyzing", current: i + 1, total, packageName: dep.name });
    if (!data || "error" in data) {
      depReports.push(createErrorReport(dep, data?.error ?? "Unknown error"));
      continue;
    }
    const report = analyzeDependency(dep, data, pkg.license ?? null, resolvedConfig, usedPackages, options?.skipUnused);
    depReports.push(report);
  }
  const scores = depReports.map((d) => d.score);
  const overallScore = computeOverallScore(scores);
  return {
    projectName: pkg.name ?? "unknown",
    projectVersion: pkg.version ?? "0.0.0",
    projectLicense: pkg.license ?? null,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    summary: {
      totalDependencies: depReports.length,
      healthyCount: depReports.filter((d) => d.score >= 70).length,
      warningCount: depReports.filter((d) => d.score >= 40 && d.score < 70).length,
      criticalCount: depReports.filter((d) => d.score < 40).length,
      unusedCount: depReports.filter((d) => !d.details.unused.isUsed).length,
      overallScore
    },
    dependencies: depReports
  };
}
function analyzeDependency(dep, metadata, projectLicense, config, usedPackages, skipUnused) {
  const analyzerConfig = {
    maintenance: config.thresholds.maintenance,
    size: config.thresholds.size,
    license: {
      projectLicense,
      allowed: config.thresholds.license.allowed,
      blocked: config.thresholds.license.blocked
    }
  };
  const deprecationResult = analyzeDeprecation(metadata);
  const maintenanceResult = analyzeMaintenance(metadata, analyzerConfig);
  const licenseResult = analyzeLicense(metadata, analyzerConfig);
  const sizeResult = analyzeSize(metadata, analyzerConfig);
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
    unused: unusedResult
  };
  const score = computeScore(results, config.weights);
  const grade = scoreToGrade(score);
  const allIssues = [
    ...deprecationResult.issues,
    ...maintenanceResult.issues,
    ...licenseResult.issues,
    ...sizeResult.issues,
    ...unusedResult.issues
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
        lastPublished: maintenanceResult.metadata.lastPublished ?? null,
        daysSincePublish: maintenanceResult.metadata.daysSincePublish ?? null,
        maintainerCount: maintenanceResult.metadata.maintainerCount,
        score: maintenanceResult.score
      },
      license: {
        license: licenseResult.metadata.license,
        compatibility: licenseResult.metadata.compatibility,
        score: licenseResult.score
      },
      size: {
        unpackedSizeBytes: sizeResult.metadata.unpackedSizeBytes,
        fileCount: sizeResult.metadata.fileCount,
        directDependencies: sizeResult.metadata.directDependencies,
        score: sizeResult.score
      },
      deprecation: {
        isDeprecated: deprecationResult.metadata.isDeprecated,
        message: deprecationResult.metadata.message ?? null,
        score: deprecationResult.score
      },
      unused: {
        isUsed,
        score: unusedResult.score
      }
    }
  };
}
function createErrorReport(dep, error) {
  return {
    name: dep.name,
    version: dep.resolvedVersion ?? dep.versionRange,
    dependencyType: dep.dependencyType,
    score: 50,
    grade: "D",
    issues: [{
      severity: "warning",
      message: `Could not fetch registry data: ${error}`
    }],
    details: {
      maintenance: { lastPublished: null, daysSincePublish: null, maintainerCount: 0, score: 50 },
      license: { license: null, compatibility: "unknown", score: 50 },
      size: { unpackedSizeBytes: null, fileCount: null, directDependencies: 0, score: 50 },
      deprecation: { isDeprecated: false, message: null, score: 100 },
      unused: { isUsed: true, score: 100 }
    }
  };
}
function applyOptionsToConfig(config, options) {
  if (options?.includeDev !== void 0) config.include.dev = options.includeDev;
  if (options?.includePeer !== void 0) config.include.peer = options.includePeer;
  if (options?.includeOptional !== void 0) config.include.optional = options.includeOptional;
  if (options?.concurrency !== void 0) config.registry.concurrency = options.concurrency;
  if (options?.srcPaths) config.unused.srcPaths = options.srcPaths;
}

export {
  DEFAULT_CONFIG,
  RegistryClient,
  analyzeDeprecation,
  analyzeMaintenance,
  analyzeLicense,
  analyzeSize,
  scanUsedPackages,
  analyzeUnused,
  audit
};
//# sourceMappingURL=chunk-VSCAVEMT.js.map