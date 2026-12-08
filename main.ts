// Backyard Strikers — main.ts
// The hand-in program (Node 22, standard library only). It copies game/
// and screenshots/ from beside this file into /output and writes
// /output/dossier.json with buildDossier from the vendored make.fun
// library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces: 4 screenshots at most, each at most
// 256 KiB; game/ at most 993 entries and 48 MiB; dossier text 160 KiB.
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
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const line of listRefusals(out)) console.error(`  ${line}`);
  process.exitCode = 1;
}

// Every refusal buildDossier could raise for this output, one line each,
// so a failed local run says exactly what is over a cap. This walks the
// tree the same way buildDossier does: plain files only, sizes and counts.
function listRefusals(dir: string): string[] {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  if (!existsSync(gameDir)) {
    found.push('dossier: game/ is missing (it holds the static game, index.html at its root)');
  } else {
    let entries = 0;
    let bytes = 0;
    const walk = (path: string, rel: string) => {
      for (const e of readdirSync(path, { withFileTypes: true })) {
        const childRel = rel ? `${rel}/${e.name}` : e.name;
        entries += 1;
        if (Buffer.byteLength(childRel) > GAME_PATH_MAX_BYTES) {
          found.push(`dossier cap: game/${childRel} is a path over ${GAME_PATH_MAX_BYTES} bytes`);
        }
        const st = lstatSync(join(path, e.name));
        if (e.isDirectory()) walk(join(path, e.name), childRel);
        else if (e.isFile()) bytes += st.size;
        else found.push(`dossier: game/${childRel} is not a plain file`);
      }
    };
    walk(gameDir, '');
    if (entries > 993) found.push(`dossier cap: game/ has ${entries} entries (max 993)`);
    if (bytes > 50331648) found.push(`dossier cap: game/ comes to ${bytes} bytes (max 50331648)`);
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing');
    else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
    }
  }

  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing (it holds 3 or 4 PNG or JPEG screenshots)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > DOSSIER_MAX_IMAGES) {
      found.push(`dossier cap: screenshots/ has ${shots.length} files (max ${DOSSIER_MAX_IMAGES})`);
    }
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: bad name (letters, digits and . _ -, not starting with . or -)`);
      }
      const path = join(shotsDir, name);
      if (lstatSync(path).size > DOSSIER_MAX_BYTES) {
        found.push(`dossier cap: screenshots/${name} is over ${DOSSIER_MAX_BYTES} bytes`);
      }
      const head = readFileSync(path).subarray(0, 8);
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return found;
}
