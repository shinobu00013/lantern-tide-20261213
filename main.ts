// Lantern Tide entrypoint. The grader runs `node main.ts` (Node 22) with a
// read-only copy of this repository; the program hands over the playable
// game, its screenshots, and a dossier describing both.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts     (local run; /output by default)
//
// Everything is copied byte-for-byte from beside this file, then
// vendor/makefun-game.ts builds out/dossier.json under the competition's
// caps. The output is deterministic: two runs over the same commit write
// identical dossier bytes.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The scorer's caps for this competition: at most 4 screenshots of at most
// 256 KiB each, a bounded game tree, and a dossier text budget.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

try {
  writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exit(1);
  }
  throw err;
}

console.log("Lantern Tide: game/, screenshots/ and dossier.json written to", out);
