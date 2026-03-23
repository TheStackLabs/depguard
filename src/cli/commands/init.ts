import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { DEFAULT_CONFIG } from '../../config/defaults.js';

export async function runInit(): Promise<number> {
  const configPath = resolve('.depguardrc.json');

  const config = {
    include: DEFAULT_CONFIG.include,
    weights: DEFAULT_CONFIG.weights,
    thresholds: DEFAULT_CONFIG.thresholds,
    unused: DEFAULT_CONFIG.unused,
    ignore: [],
  };

  try {
    await writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
    console.log(`Created ${configPath}`);
    return 0;
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 2;
  }
}
