// Run with node scripts/d143-regression.mjs [out] after rebuilding out/.
// Dry run (no Chromium): node scripts/d143-regression.mjs --check-patches
//
// D143 changes Belief ghost markers to a neutral dashed ring (r=6, ink #5b5446)
// and scopes encounter dots to their pane. The frozen D142 grader pins the
// pre-D143 drawing, so run it unchanged in memory with the pre-registered
// WO-D143 adaptations A1-A5 and nothing else.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';

const checkOnly = process.argv.includes('--check-patches');

// Pin the whole grader (allow CRLF checkouts). This is the scripts/d142-visual.mjs
// blob in commit 4b144df, hashed after CRLF -> LF normalisation.
const grader = new URL('./d142-visual.mjs', import.meta.url);
const source = (await readFile(grader, 'utf8')).replaceAll('\r\n', '\n');
const digest = createHash('sha256').update(source).digest('hex');
assert.equal(digest, '3d106484f78d266db52aa5d0c5828cd33d306b673c6d800da161571881acacad',
  'Unexpected D142 source. Review the D143 regression adapter before running.');

const patches = [
  {
    id: 'A1',
    note: 'observe(): capture the dashed r=6 Belief ghost ring as shape ghost',
    target: '      if (box?.w === 10 && box.h === 10) {\n',
    replacement: '      if (circle?.r === 6 && this.getLineDash().length) {\n' +
      "        frame.markers.push({ ...marker, shape: 'ghost', x: circle.x, y: circle.y });\n" +
      '      } else if (box?.w === 10 && box.h === 10) {\n',
  },
  {
    id: 'A2',
    note: 'inspectMap(): ghost rings use the neutral ink, not the side colour',
    target: 'assert.equal(marker.color, scenario.sides.find(s => s.id === source.sideId).color, unit.id);',
    replacement: "assert.equal(marker.color, marker.ghost ? '#5b5446' : " +
      'scenario.sides.find(s => s.id === source.sideId).color, unit.id);',
  },
  {
    id: 'A3',
    note: 'inspectMap(): ghost rings replace the square, diamond and terminal shapes',
    target: "assert.equal(marker.shape, unit.endState === 'DESTROYED' ? 'terminal' :",
    replacement: "assert.equal(marker.shape, marker.ghost ? 'ghost' : unit.endState === 'DESTROYED' ? 'terminal' :",
  },
  {
    id: 'A4',
    note: 'evalHitsAt(): ghost glyph hit area is the r=6 ring',
    target: "          case 'terminal': return Math.hypot(dx, dy) <= 5;\n",
    replacement: "          case 'terminal': return Math.hypot(dx, dy) <= 5;\n" +
      "          case 'ghost': return Math.hypot(dx, dy) <= 6;\n",
  },
  {
    id: 'A5',
    note: 'drop the White Bull Split 1415 call (superseded by d143-visual WB1-WB7)',
    target: '    await whiteBullSplit1415();\n',
    replacement: '',
  },
];

let adapted = source;
const applied = [];
for (const { id, note, target, replacement } of patches) {
  assert.equal(adapted.split(target).length, 2, id + ': expected exactly one D142 selection');
  adapted = adapted.replace(target, () => replacement);
  assert.equal(adapted.split(target).length, replacement.includes(target) ? 2 : 1,
    id + ': selection still present after replacement');
  if (replacement) assert.equal(adapted.split(replacement).length, 2, id + ': replacement not applied once');
  applied.push({ id, note });
}
assert.equal(adapted.split('whiteBullSplit1415();').length, 1, 'A5: whiteBullSplit1415 is still called');
assert.equal(adapted.split('async function whiteBullSplit1415()').length, 2, 'A5: definition must remain');

if (checkOnly) {
  const syntax = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: adapted, encoding: 'utf8' });
  console.log('D142 source sha256 (LF)', digest, 'OK');
  for (const { id, note } of applied) console.log('PATCH', id, 'applied once:', note);
  console.log('Adapted source', source.length, '->', adapted.length, 'chars');
  if (syntax.status !== 0) {
    console.error(syntax.stderr || syntax.stdout);
    console.error('FAIL adapted D142 source does not parse');
    process.exit(1);
  }
  console.log('PASS adapted D142 source parses (node --check, module); Chromium not launched');
} else {
  const hook = registerHooks({
    load(url, context, nextLoad) {
      if (url !== grader.href) return nextLoad(url, context);
      return { format: 'module', source: adapted, shortCircuit: true };
    },
  });
  try {
    await import(grader.href);
  } finally {
    hook.deregister();
  }
}
