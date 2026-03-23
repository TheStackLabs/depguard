# Contributing to depguard

Thanks for your interest in contributing! This guide will help you get started.

## Getting Started

1. **Fork and clone the repo**

```bash
git clone https://github.com/thestacklabs/depguard.git
cd depguard
```

2. **Install dependencies**

```bash
npm install
```

3. **Build the project**

```bash
npm run build
```

4. **Run tests**

```bash
npm test
```

## Development Workflow

### Project Structure

```
src/
├── index.ts              # Public API exports
├── cli.ts                # CLI entry point
├── cli/                  # CLI formatting and commands
├── core/
│   ├── analyzer.ts       # Main orchestrator
│   ├── registry.ts       # npm registry HTTP client
│   ├── resolver.ts       # package.json + lockfile parser
│   └── scorer.ts         # Health score computation
├── analyzers/
│   ├── deprecation.ts    # Deprecated package detection
│   ├── maintenance.ts    # Stale package detection
│   ├── license.ts        # License compatibility checks
│   ├── size.ts           # Bundle size analysis
│   ├── unused.ts         # Unused dependency scanner
│   └── types.ts          # Shared analyzer interface
├── config/               # Config loading and defaults
└── types/                # TypeScript type definitions
```

### Scripts

| Command | Description |
|---------|-------------|
| `npm run build` | Build with tsup |
| `npm run dev` | Build in watch mode |
| `npm test` | Run all tests once |
| `npm run test:watch` | Run tests in watch mode |
| `npm run lint` | Type-check with TypeScript |

### Making Changes

1. Create a new branch from `main`:
   ```bash
   git checkout -b feature/your-feature
   ```

2. Make your changes

3. Write or update tests for your changes

4. Make sure everything passes:
   ```bash
   npm run lint && npm test && npm run build
   ```

5. Submit a pull request

## Adding a New Analyzer

One of the most impactful contributions is adding new analyzers. Here's how:

1. **Create the analyzer** in `src/analyzers/your-analyzer.ts`:

```typescript
import type { AnalyzerResult, AnalyzerInput, AnalyzerConfig } from './types.js';

export function analyzeYourThing(
  metadata: AnalyzerInput,
  config: AnalyzerConfig
): AnalyzerResult {
  const issues: AnalyzerResult['issues'] = [];
  let score = 100;

  // Your analysis logic here

  return {
    analyzer: 'your-analyzer',
    score,
    issues,
    metadata: { /* analyzer-specific data */ },
  };
}
```

2. **Add tests** in `tests/unit/analyzers/your-analyzer.test.ts`

3. **Wire it into the orchestrator** in `src/core/analyzer.ts`

4. **Add a weight** in `src/config/defaults.ts` (make sure all weights still sum to 1.0)

5. **Update types** in `src/types/report.ts` if needed

## Contributing Domain Lists

If you want to improve detection accuracy (e.g., adding more license identifiers or implicit-use package patterns):

- **License identifiers**: Edit the `PERMISSIVE`, `WEAK_COPYLEFT`, and `STRONG_COPYLEFT` sets in `src/analyzers/license.ts`
- **Implicit-use packages**: Edit `IMPLICIT_USE_PATTERNS` in `src/config/defaults.ts` for packages that shouldn't be flagged as unused (build tools, linters, etc.)

## Guidelines

### Code Style

- **TypeScript** — All code is TypeScript with strict mode enabled
- **ESM only** — Use `.js` extensions in imports (TypeScript resolves them)
- **Zero runtime dependencies** — Do not add runtime dependencies. Use Node.js built-ins only. Dev dependencies are fine.
- **Keep it simple** — Avoid over-engineering. Straightforward code is preferred over clever abstractions.

### Tests

- Every analyzer should have unit tests covering:
  - Best case (score 100)
  - Worst case (score 0)
  - Boundary conditions
  - Edge cases
- Use the `makeInput()` helper pattern to create test fixtures
- Tests should be fast and deterministic — no network calls

### Commits

- Use clear, descriptive commit messages
- Keep commits focused — one logical change per commit
- Reference issues when applicable: `fix #42`

### Pull Requests

- Keep PRs focused on a single change
- Include a clear description of what and why
- Make sure all tests pass and the build succeeds
- Update the README if you add user-facing features

## Reporting Issues

When reporting a bug, please include:

- Node.js version (`node --version`)
- depguard version (`depguard --version`)
- Steps to reproduce
- Expected vs actual behavior
- Relevant package.json snippet (if applicable)

## Feature Requests

Open an issue describing:

- The problem you're trying to solve
- Your proposed solution
- Alternative approaches you've considered

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
