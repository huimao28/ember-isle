// Ember Isle — the hand-in program (Node 22, standard library only). It copies the
// playable game (game/) and its screenshots (screenshots/) from beside this file
// into the output directory and writes dossier.json there with the vendored make.fun
// library — the summary the judge reads. Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The grader runs it twice in a sandbox; both runs must write the same bytes.
import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps for this bounty: the dossier text budget, at most four
// screenshots of at most 256 KiB, and the game tree's file count and size.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    const problems = listProblems(out);
    console.error(
      `main.ts: no dossier.json written: buildDossier refuses this entry (${problems.length} reason${problems.length === 1 ? '' : 's'}):\n` +
        problems.map((line) => `  ${line}`).join('\n') +
        `\n(buildDossier stopped at the first it met: ${err.message})`,
    );
    process.exitCode = 1;
  } else {
    throw err;
  }
}

// Every plain problem in the entry directory, one line each: what buildDossier
// would refuse, so a local run names them all instead of stopping at the first.
function listProblems(dir: string): string[] {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir)) {
    found.push('dossier: game/ is missing (the playable game, its index.html at its root)');
  } else {
    let entries = 0;
    let bytes = 0;
    let hasIndex = false;
    const stack = [gameDir];
    while (stack.length > 0) {
      const current = stack.pop()!;
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        const path = join(current, entry.name);
        const rel = path.slice(gameDir.length + 1);
        entries += 1;
        if (Buffer.byteLength(rel) > 1000) found.push(`dossier cap: game/${rel} is a path over 1000 bytes`);
        if (entry.isDirectory()) stack.push(path);
        else if (entry.isFile()) {
          bytes += lstatSync(path).size;
          if (rel === 'index.html') hasIndex = true;
        } else {
          found.push(`dossier: game/${rel} is a symbolic link or special file (game/ holds plain files only)`);
        }
      }
    }
    if (entries > 993) found.push(`dossier cap: game/ has ${entries} files and directories (max 993)`);
    if (bytes > 50331648) found.push(`dossier cap: game/'s files come to ${bytes} bytes (max 50331648)`);
    if (!hasIndex) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  }
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing (it holds your PNG or JPEG screenshots)');
  } else {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > 262144) found.push(`dossier cap: screenshots/${name} is ${size} bytes (max 262144)`);
    }
  }
  return found;
}
