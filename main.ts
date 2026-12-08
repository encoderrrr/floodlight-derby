// main.ts — Floodlight Derby hand-in for make.fun.
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json with the kit's buildDossier library.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

for (const part of ['game', 'screenshots']) {
  if (!existsSync(join(repoRoot, part))) {
    throw new Error(`Floodlight Derby hand-in: ${part}/ is missing from the repository.`);
  }
}
mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
const shotCount = readdirSync(join(outputDir, 'screenshots')).length;

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(
  `Floodlight Derby handed in: ${shotCount} screenshots, dossier.json is ${dossier.length} bytes.`,
);
