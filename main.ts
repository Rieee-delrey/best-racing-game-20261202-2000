// Dustline Grand Prix — entrypoint.
//
// This program assembles the submission artefact for the make.fun
// racing-game bounty. It lives at the root of the entry repository, next
// to the game/ and screenshots/ trees, and when run it:
//
//   1. checks the entry is complete enough to judge (a game page to open
//      and at least one screenshot to show),
//   2. asks the vendored helper in vendor/ to build the judge dossier
//      from those two trees,
//   3. copies game/ and screenshots/ into the output directory and writes
//      dossier.json beside them.
//
// The output directory comes from MAKEFUN_OUTPUT_DIR when that variable is
// set, and is /output otherwise. Two runs over the same entry write
// byte-identical output: the dossier is canonical JSON and the trees are
// copied byte for byte. A game tree that breaks a cap fails with a clear
// message instead of writing a bad dossier.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// The bounty gate's caps, as published in the kit: the most text the
// dossier may carry, the screenshot allowance, and the game-tree limits.
// buildDossier reads only the keys it needs from this object.
const GATE_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// The directory this file lives in is the entry root: game/ and
// screenshots/ sit beside it, wherever the program is invoked from.
const ENTRY_DIR = dirname(fileURLToPath(import.meta.url));
const GAME_DIR = join(ENTRY_DIR, 'game');
const SHOTS_DIR = join(ENTRY_DIR, 'screenshots');

// Where the artefact goes: the environment's choice, or /output.
function outputDir(): string {
  return process.env.MAKEFUN_OUTPUT_DIR || '/output';
}

// A short, human-readable form of whatever went wrong, for the log.
function describeFailure(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

// Picture files the dossier accepts as screenshots: PNG or JPEG, and not
// a hidden file.
function looksLikeShot(name: string): boolean {
  if (name.startsWith('.')) return false;
  const lower = name.toLowerCase();
  return lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg');
}

// How many files a directory tree holds, counting recursively. Used only
// for the summary line printed on success.
function countFiles(dir: string): number {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    total += statSync(path).isDirectory() ? countFiles(path) : 1;
  }
  return total;
}

// What the pre-flight found: the screenshots on hand, or the reason the
// entry is not ready to be judged.
interface Preflight {
  ok: boolean;
  shots: number;
  problem: string;
}

// The checks that run before any dossier is built: the game must have its
// page, and the entry must hold at least one screenshot, or there is
// nothing for the judge to open or to look at.
function preflight(): Preflight {
  if (!existsSync(join(GAME_DIR, 'index.html'))) {
    return { ok: false, shots: 0, problem: 'game/index.html is missing: the game has no page to open' };
  }
  if (!existsSync(SHOTS_DIR)) {
    return { ok: false, shots: 0, problem: 'screenshots/ is missing: the entry has no screenshots' };
  }
  const shots = readdirSync(SHOTS_DIR).filter(looksLikeShot).length;
  if (shots === 0) {
    return { ok: false, shots: 0, problem: 'screenshots/ holds no PNG or JPEG picture: the entry has nothing to show' };
  }
  return { ok: true, shots, problem: '' };
}

// Build the dossier, then lay out the artefact. Returns the process exit
// code: 0 on success, 1 when the entry is incomplete, cannot be turned
// into a dossier, or the output cannot be written.
function run(): number {
  const out = outputDir();

  const check = preflight();
  if (!check.ok) {
    console.error(`entry incomplete: ${check.problem}`);
    return 1;
  }

  // The dossier is built before anything is written, so a game tree that
  // breaks a cap fails here with a clear message and no bad dossier ever
  // reaches the output directory.
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(ENTRY_DIR, GATE_CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`dossier rejected: ${describeFailure(err)}`);
    } else {
      console.error(`dossier failed: ${describeFailure(err)}`);
    }
    return 1;
  }

  try {
    mkdirSync(out, { recursive: true });
    cpSync(GAME_DIR, join(out, 'game'), { recursive: true });
    cpSync(SHOTS_DIR, join(out, 'screenshots'), { recursive: true });
    writeFileSync(join(out, 'dossier.json'), dossier);
  } catch (err) {
    console.error(`output failed: ${describeFailure(err)}`);
    return 1;
  }

  const gameFiles = countFiles(join(out, 'game'));
  console.log(`wrote ${out}/dossier.json (${dossier.length} bytes) with ${check.shots} screenshot(s) and ${gameFiles} game file(s)`);
  return 0;
}

process.exitCode = run();
