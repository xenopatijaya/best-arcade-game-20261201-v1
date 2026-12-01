// PRISM DEFENDER hand-in program (Node 22, standard library only).
// The game is this repository's game/ folder: plain static files a desktop
// browser plays offline (game/index.html plus its ES modules, canvas 2D,
// WebAudio synth, no library and no network request). This program copies
// game/ and screenshots/ beside this file into /output and writes
// /output/dossier.json with buildDossier from the vendored make.fun library,
// which is the summary the judge reads. Outside the grader,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The scorer's caps for this bounty. Only the text cap shapes the dossier
// bytes; the rest refuse an entry the scorer would refuse anyway (over 4
// screenshots or one over 256 KiB, over 993 entries or 48 MiB under game/,
// a game/ path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(describeRefusals(outputDir, caps, err));
  process.exitCode = 1;
}

// ---- refusal reporting (this entry's own implementation) ----
// buildDossier stops at the first problem it meets. The grader keeps a run's
// output away from the entrant, so a local run is where a refusal must be
// readable: this walks the copied tree and names every cap or rule the entry
// breaks, with the measured number beside the limit, before repeating
// buildDossier's own first refusal.

function describeRefusals(dir: string, limits: DossierCaps, first: Error): string {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  let gameEntries = 0;
  let gameBytes = 0;
  let indexBytes = -1;
  const walk = (abs: string, rel: string): void => {
    let names;
    try {
      names = readdirSync(abs, { withFileTypes: true });
    } catch {
      problems.push(`game/${rel} cannot be read`);
      return;
    }
    for (const entry of names) {
      const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      const childAbs = join(abs, entry.name);
      gameEntries += 1;
      if (Buffer.byteLength(childRel) > (limits.game_path_max_bytes ?? 1000)) {
        problems.push(`game/${childRel}: path over ${limits.game_path_max_bytes} bytes`);
      }
      const st = lstatSync(childAbs);
      if (st.isDirectory()) walk(childAbs, childRel);
      else if (st.isFile()) {
        gameBytes += st.size;
        if (childRel === 'index.html') indexBytes = st.size;
      } else {
        problems.push(`game/${childRel}: not a plain file or directory (links are refused)`);
      }
    }
  };

  if (!existsSync(gameDir)) {
    problems.push('game/ is missing (it holds index.html and the game files)');
  } else {
    walk(gameDir, '');
    if (gameEntries > (limits.game_max_files ?? 993)) {
      problems.push(`game/ holds ${gameEntries} files and directories (max ${limits.game_max_files})`);
    }
    if (gameBytes > (limits.game_max_bytes ?? 50331648)) {
      problems.push(`game/ files total ${gameBytes} bytes (max ${limits.game_max_bytes})`);
    }
    if (indexBytes < 0) problems.push('game/index.html is missing (the page a browser opens)');
    else if (indexBytes > 1048576) problems.push(`game/index.html is ${indexBytes} bytes (max 1048576)`);
  }

  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing (it holds 3 or 4 PNG or JPEG screenshots)');
  } else {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    const maxShots = limits.screenshots?.max ?? 4;
    const maxShotBytes = limits.screenshots?.max_bytes ?? 262144;
    if (shots.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) problems.push(`screenshots/ holds ${shots.length} files (max ${maxShots}): ${shots.join(', ')}`);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`screenshots/${name}: names are letters, digits and . _ -, 1-128 characters`);
      }
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > maxShotBytes) problems.push(`screenshots/${name} is ${size} bytes (max ${maxShotBytes})`);
    }
  }

  const head = problems.length > 0
    ? [`main.ts: dossier.json not written — this entry breaks ${problems.length} rule${problems.length === 1 ? '' : 's'}:`,
      ...problems.map((p) => `  - ${p}`)]
    : ['main.ts: dossier.json not written.'];
  return [...head, `buildDossier stopped at: ${first.message}`].join('\n');
}
