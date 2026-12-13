import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { afterAll, describe, expect, it, vi } from 'vitest';
import {
  canonicalizeTextBytes,
  checkAccuracy,
  isTextProvenanceInput,
  readInputs,
} from '../scripts/d139-accuracy.mjs';

interface PinFile {
  schemaVersion: number;
  scenarioId: string;
  scenarioHash: string;
  selectedSeed: number;
  inputDigest: string;
  payloadSha256: string;
}

interface PayloadProvenance {
  criteriaHash: string;
  inputDigest: string;
  inputHashes: Record<string, string>;
}

interface SavedPayload {
  provenance: PayloadProvenance;
}

interface ArchiveHeader {
  criteriaHash: string;
}

const repoRoot = process.cwd();
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const pinBytes = readFileSync(resolve(repoRoot, 'app/lib/accuracy-pin.json'));
const pin: PinFile = JSON.parse(pinBytes.toString('utf8'));
const payloadBytes = readFileSync(resolve(repoRoot, 'public/accuracy/d139.json'));
const saved: SavedPayload = JSON.parse(payloadBytes.toString('utf8'));
const archive: ArchiveHeader = JSON.parse(readFileSync(resolve(repoRoot, 'reports/d112-campaign-results.json'), 'utf8'));

const trackedInputPaths = Object.keys(saved.provenance.inputHashes);
const textInputPaths = trackedInputPaths.filter(path => isTextProvenanceInput(path));
const binaryInputPaths = trackedInputPaths.filter(path => !isTextProvenanceInput(path));
const crlfProneTsFiles = [
  'engine/src/combat-config.ts',
  'engine/src/combat.ts',
  'engine/src/movement.ts',
  'engine/src/orders.ts',
];

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function writeRel(root: string, relPath: string, bytes: Uint8Array) {
  const target = resolve(root, relPath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, bytes);
}

function copyRel(root: string, relPath: string) {
  const target = resolve(root, relPath);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(resolve(repoRoot, relPath), target);
}

function materializeCheckout(mode: 'lf' | 'crlf', options: { useBrotliOnly?: boolean } = {}): string {
  const dir = createTempDir(`d139-${mode}-`);
  for (const relPath of textInputPaths) {
    const lf = canonicalizeTextBytes(readFileSync(resolve(repoRoot, relPath)), relPath);
    const out = mode === 'crlf'
      ? Buffer.from(lf.toString('utf8').replaceAll('\n', '\r\n'), 'utf8')
      : lf;
    writeRel(dir, relPath, out);
  }
  for (const relPath of binaryInputPaths) {
    if (options.useBrotliOnly) {
      copyRel(dir, relPath + '.br');
    } else if (existsSync(resolve(repoRoot, relPath))) {
      copyRel(dir, relPath);
    } else {
      writeRel(dir, relPath, brotliDecompressSync(readFileSync(resolve(repoRoot, relPath + '.br'))));
    }
  }
  // Generated JSON artifacts are pinned by exact bytes and kept LF via .gitattributes.
  writeRel(dir, 'app/lib/accuracy-pin.json', pinBytes);
  writeRel(dir, 'public/accuracy/d139.json', payloadBytes);
  return dir;
}

async function runCheckQuiet(rootDir: string) {
  const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    await checkAccuracy(rootDir);
  } finally {
    logSpy.mockRestore();
  }
}

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('D139 text canonicalization and binary classification', () => {
  it('canonicalizes only CRLF to LF for valid UTF-8 text inputs', () => {
    const lf = Buffer.from('alpha\nbeta\ngamma\n', 'utf8');
    const crlf = Buffer.from('alpha\r\nbeta\r\ngamma\r\n', 'utf8');
    const mixed = Buffer.from('alpha\r\nbeta\ngamma\r\n', 'utf8');
    expect(canonicalizeTextBytes(lf, 'sample.ts').equals(lf)).toBe(true);
    expect(canonicalizeTextBytes(crlf, 'sample.ts').equals(lf)).toBe(true);
    expect(canonicalizeTextBytes(mixed, 'sample.ts').equals(lf)).toBe(true);

    // Standalone bare CR and UTF-8 BOM are preserved so mutations are not masked.
    const bareCr = Buffer.from('alpha\rbeta\n', 'utf8');
    expect(canonicalizeTextBytes(bareCr, 'sample.ts').equals(bareCr)).toBe(true);
    const withBom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), crlf]);
    expect(canonicalizeTextBytes(withBom, 'sample.ts').equals(
      Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), lf]),
    )).toBe(true);

    // Invalid UTF-8 sequences must fail fast instead of silently substituting U+FFFD.
    expect(() => canonicalizeTextBytes(Buffer.from([0xff, 0xfe, 0x0d, 0x0a]), 'bad.ts'))
      .toThrow(/bad\.ts: invalid UTF-8/);
  });

  it('classifies known UTF-8 text inputs separately from binary terrain rasters', () => {
    expect(textInputPaths.length).toBeGreaterThan(30);
    expect(binaryInputPaths).toEqual([
      'data/terrain/little-bighorn-1876/cover-kind-core.u8',
      'data/terrain/little-bighorn-1876/elevation-core.i16',
      'data/terrain/little-bighorn-1876/elevation-full.i16',
      'data/terrain/little-bighorn-1876/movement-cost-core.f32',
      'data/terrain/little-bighorn-1876/slope-core.u8',
      'data/terrain/little-bighorn-1876/slope-full.u8',
    ]);
    for (const relPath of binaryInputPaths) {
      expect(isTextProvenanceInput(relPath)).toBe(false);
    }
    expect(isTextProvenanceInput('data/terrain/little-bighorn-1876/manifest.json')).toBe(true);
    expect(isTextProvenanceInput('data/calibration/baseline-seed-criteria.json')).toBe(true);
    expect(isTextProvenanceInput('scripts/d139-accuracy.mjs')).toBe(true);
    expect(isTextProvenanceInput('engine/src/combat.ts')).toBe(true);
  });
});

describe('D139 narrow .gitattributes LF enforcement', () => {
  it('enforces LF only on the generated accuracy JSON artifacts', () => {
    const attrsBytes = readFileSync(resolve(repoRoot, '.gitattributes'));
    const attrsText = attrsBytes.toString('utf8').replaceAll('\r\n', '\n');
    expect(attrsText.includes('\r')).toBe(false);
    expect(attrsText.endsWith('\n')).toBe(true);

    const out = execFileSync(
      'git',
      [
        'check-attr',
        'text',
        'eol',
        '--',
        'app/lib/accuracy-pin.json',
        'public/accuracy/d139.json',
        'data/calibration/baseline-seed-criteria.json',
        'engine/src/combat.ts',
        'data/terrain/little-bighorn-1876/slope-core.u8',
      ],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    expect(out).toContain('app/lib/accuracy-pin.json: text: set');
    expect(out).toContain('app/lib/accuracy-pin.json: eol: lf');
    expect(out).toContain('public/accuracy/d139.json: text: set');
    expect(out).toContain('public/accuracy/d139.json: eol: lf');
    expect(out).toContain('data/calibration/baseline-seed-criteria.json: text: unspecified');
    expect(out).toContain('data/calibration/baseline-seed-criteria.json: eol: unspecified');
    expect(out).toContain('engine/src/combat.ts: text: unspecified');
    expect(out).toContain('engine/src/combat.ts: eol: unspecified');
    expect(out).toContain('data/terrain/little-bighorn-1876/slope-core.u8: text: unspecified');
    expect(out).toContain('data/terrain/little-bighorn-1876/slope-core.u8: eol: unspecified');

    // Generated artifacts on disk must be exact LF and match pinned payloadSha256.
    expect(pinBytes.includes(13)).toBe(false);
    expect(payloadBytes.includes(13)).toBe(false);
    expect(sha256(payloadBytes)).toBe(pin.payloadSha256);
  });

  it('preserves exact LF artifact bytes during a real git core.autocrlf=true checkout', () => {
    const gitDir = createTempDir('d139-git-autocrlf-');
    const git = (args: string[]) => execFileSync('git', args, { cwd: gitDir, stdio: 'pipe' });

    git(['init']);
    git(['config', 'core.autocrlf', 'false']);

    const attrsLf = readFileSync(resolve(repoRoot, '.gitattributes'), 'utf8').replaceAll('\r\n', '\n');
    writeRel(gitDir, '.gitattributes', Buffer.from(attrsLf));
    writeRel(gitDir, 'app/lib/accuracy-pin.json', pinBytes);
    writeRel(gitDir, 'public/accuracy/d139.json', payloadBytes);
    const combatLf = canonicalizeTextBytes(readFileSync(resolve(repoRoot, 'engine/src/combat.ts')), 'engine/src/combat.ts');
    writeRel(gitDir, 'engine/src/combat.ts', combatLf);

    git(['add', '.gitattributes', 'app/lib/accuracy-pin.json', 'public/accuracy/d139.json', 'engine/src/combat.ts']);
    // Force a fresh working-tree checkout under core.autocrlf=true.
    for (const rel of ['.gitattributes', 'app/lib/accuracy-pin.json', 'public/accuracy/d139.json', 'engine/src/combat.ts']) {
      rmSync(resolve(gitDir, rel));
    }
    git(['-c', 'core.autocrlf=true', 'checkout-index', '--all']);

    const checkedAttrs = readFileSync(resolve(gitDir, '.gitattributes'), 'utf8');
    const checkedPin = readFileSync(resolve(gitDir, 'app/lib/accuracy-pin.json'));
    const checkedPayload = readFileSync(resolve(gitDir, 'public/accuracy/d139.json'));
    const checkedCombat = readFileSync(resolve(gitDir, 'engine/src/combat.ts'));

    expect(checkedAttrs).toBe(attrsLf.replaceAll('\n', '\r\n'));
    expect(checkedPin.equals(pinBytes)).toBe(true);
    expect(checkedPayload.equals(payloadBytes)).toBe(true);
    expect(sha256(checkedPayload)).toBe(pin.payloadSha256);
    expect(checkedCombat.includes(Buffer.from('\r\n'))).toBe(true);
    expect(canonicalizeTextBytes(checkedCombat, 'engine/src/combat.ts').equals(combatLf)).toBe(true);
  });
});

describe('D139 clean-LF and CRLF checkout portability', () => {
  it('passes offline check on a clean-LF checkout with brotli-only terrain grids', async () => {
    // Confirm the four working-tree CRLF TS files match their clean-LF Git HEAD blobs.
    for (const relPath of crlfProneTsFiles) {
      const headBlob = execFileSync('git', ['show', `HEAD:${relPath}`], { cwd: repoRoot });
      expect(saved.provenance.inputHashes[relPath]).toBe(sha256(headBlob));
    }

    const lfDir = materializeCheckout('lf', { useBrotliOnly: true });
    for (const relPath of textInputPaths) {
      expect(readFileSync(resolve(lfDir, relPath)).includes(13)).toBe(false);
    }

    const inputs = await readInputs(lfDir);
    expect(inputs.provenance.inputHashes).toEqual(saved.provenance.inputHashes);
    expect(inputs.provenance.inputDigest).toBe(pin.inputDigest);
    expect(inputs.provenance.criteriaHash).toBe(archive.criteriaHash);
    await expect(runCheckQuiet(lfDir)).resolves.toBeUndefined();
  });

  it('passes offline check on a CRLF checkout with exact binary rasters and LF artifacts', async () => {
    const crlfDir = materializeCheckout('crlf');
    for (const relPath of textInputPaths) {
      expect(readFileSync(resolve(crlfDir, relPath)).includes(Buffer.from('\r\n'))).toBe(true);
    }
    // Verify binary rasters retain literal CRLF byte pairs untouched.
    expect(readFileSync(resolve(crlfDir, 'data/terrain/little-bighorn-1876/slope-core.u8'))
      .includes(Buffer.from('\r\n'))).toBe(true);

    const inputs = await readInputs(crlfDir);
    expect(inputs.provenance.inputHashes).toEqual(saved.provenance.inputHashes);
    expect(inputs.provenance.inputDigest).toBe(pin.inputDigest);
    expect(inputs.provenance.criteriaHash).toBe(archive.criteriaHash);
    await expect(runCheckQuiet(crlfDir)).resolves.toBeUndefined();
  });

  it('rejects real text content edits in both LF and CRLF checkouts', async () => {
    for (const mode of ['lf', 'crlf'] as const) {
      const dir = materializeCheckout(mode);
      const target = resolve(dir, 'engine/src/combat.ts');
      writeFileSync(target, Buffer.concat([readFileSync(target), Buffer.from('// drift\n', 'utf8')]));
      await expect(runCheckQuiet(dir)).rejects.toThrow(/engine\/src\/combat\.ts/);
    }
  });

  it('rejects bare CR and UTF-8 BOM mutations in text inputs', async () => {
    const bareCrDir = materializeCheckout('lf');
    const combatPath = resolve(bareCrDir, 'engine/src/combat.ts');
    const combatText = readFileSync(combatPath, 'utf8');
    writeFileSync(combatPath, Buffer.from(combatText.replace('\n', '\r'), 'utf8'));
    await expect(runCheckQuiet(bareCrDir)).rejects.toThrow(/engine\/src\/combat\.ts/);

    const bomDir = materializeCheckout('crlf');
    const ordersPath = resolve(bomDir, 'engine/src/orders.ts');
    writeFileSync(ordersPath, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), readFileSync(ordersPath)]));
    await expect(runCheckQuiet(bomDir)).rejects.toThrow(/engine\/src\/orders\.ts/);
  });

  it('rejects criteria content edits and preserves archive criteriaHash identity', async () => {
    const dir = materializeCheckout('crlf');
    const criteriaTarget = resolve(dir, 'data/calibration/baseline-seed-criteria.json');
    const mutated = readFileSync(criteriaTarget, 'utf8') + '\r\n';
    writeFileSync(criteriaTarget, Buffer.from(mutated, 'utf8'));
    await expect(runCheckQuiet(dir)).rejects.toThrow(/criteriaHash/);
  });

  it('rejects generator script edits', async () => {
    const dir = materializeCheckout('lf');
    const scriptTarget = resolve(dir, 'scripts/d139-accuracy.mjs');
    writeFileSync(scriptTarget, Buffer.concat([readFileSync(scriptTarget), Buffer.from('// edit\n', 'utf8')]));
    await expect(runCheckQuiet(dir)).rejects.toThrow(/scripts\/d139-accuracy\.mjs/);
  });

  it('preserves exact binary terrain bytes by rejecting a CRLF-to-LF mutation in slope-core.u8', async () => {
    const dir = materializeCheckout('lf');
    const slopePath = resolve(dir, 'data/terrain/little-bighorn-1876/slope-core.u8');
    const raw = readFileSync(slopePath);
    const crlfIndex = raw.indexOf(Buffer.from('\r\n'));
    expect(crlfIndex).toBeGreaterThan(-1);
    const stripped = Buffer.concat([raw.subarray(0, crlfIndex), raw.subarray(crlfIndex + 1)]);
    writeFileSync(slopePath, stripped);
    await expect(runCheckQuiet(dir)).rejects.toThrow(/data\/terrain\/little-bighorn-1876\/slope-core\.u8/);
  });

  it('protects exact generated artifact bytes by rejecting CRLF in d139.json and accuracy-pin.json', async () => {
    const payloadCrlfDir = materializeCheckout('lf');
    writeRel(
      payloadCrlfDir,
      'public/accuracy/d139.json',
      Buffer.from(payloadBytes.toString('utf8').replaceAll('\n', '\r\n'), 'utf8'),
    );
    await expect(runCheckQuiet(payloadCrlfDir)).rejects.toThrow(/public\/accuracy\/d139\.json SHA-256/);

    const pinCrlfDir = materializeCheckout('lf');
    writeRel(
      pinCrlfDir,
      'app/lib/accuracy-pin.json',
      Buffer.from(pinBytes.toString('utf8').replaceAll('\n', '\r\n'), 'utf8'),
    );
    await expect(runCheckQuiet(pinCrlfDir)).rejects.toThrow(/app\/lib\/accuracy-pin\.json canonical LF bytes/);
  });
});
