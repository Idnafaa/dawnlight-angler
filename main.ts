// Dawnlight Angler — entry program (Node 22+, standard library only).
//
// The game itself is the static site in game/ (index.html plus ES modules under
// game/src/, no libraries, no network requests, all art and sound procedural).
// This program hands it in: it copies game/ and screenshots/ from beside this
// file into the output directory and writes dossier.json there with the
// vendored make.fun library, under the scorer's caps.
//
//   node serve.ts                                  play it at http://localhost:8080
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts    rehearse the hand-in

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: text_max_bytes shapes the dossier bytes; the rest refuse
// an entry the scorer would refuse anyway (a fifth screenshot, one over
// 256 KiB, a game tree over 993 entries / 48 MiB / 1000-byte paths), so a
// local run fails exactly where the grader would.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots')))
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written (${dossier.length} bytes) to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error('Run locally with MAKEFUN_OUTPUT_DIR set and read the refusal before submitting.');
  process.exitCode = 1;
}

// Layout of this entry:
//   game/index.html        the page a browser opens (offline, 1280×720 canvas)
//   game/src/main.js       simulation: cast, bite, fight, shop, journal, day clock
//   game/src/render.js     every pixel: lake, light, dock, angler, fish, HUD, panels
//   game/src/data.js       fourteen species, bait, upgrades, weather, day phases
//   game/src/audio.js      procedural WebAudio: water, birds, reel, jingles
//   screenshots/           four 1280×720 renders; the first by name is the cover
//   vendor/makefun-game.ts the kit library, copied unchanged
//   shots.json             how each screenshot pose is staged (?shot=…)
