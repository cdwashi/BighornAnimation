// Run with node scripts/d142-navigation.mjs against the same out/ as D140.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';

// A unit glyph can win hover at an encounter's center. Try real pointer moves
// from the centers out, leaving focus on D140's keyboard target throughout.
async function engagementPosition(page, map) {
  const { left, top, points } = await map.evaluate(canvas => {
    const { left, top } = canvas.getBoundingClientRect();
    const reachable = (x, y) => document.elementFromPoint(left + x, top + y) === canvas;
    const points = [];
    for (const center of window.qa.points.engagement) {
      if (!reachable(center.x, center.y)) continue;
      points.push({ ...center, distance: 0 });
      for (let x = Math.ceil(center.x - 10); x <= center.x + 10; x++) {
        for (let y = Math.ceil(center.y - 10); y <= center.y + 10; y++) {
          const distance = Math.hypot(x - center.x, y - center.y);
          if (distance > 0 && distance <= 10 && reachable(x, y)) points.push({ x, y, distance });
        }
      }
    }
    return { left, top, points: points.sort((a, b) => a.distance - b.distance) };
  });

  await page.mouse.move(0, 0);
  const tooltip = page.locator('.unit-tooltip[data-engagement-id]:visible');
  for (const { x, y, distance } of points) {
    await page.mouse.move(left + x, top + y);
    // Allow the pointer handler's React update to paint before reading the hit.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const ids = await tooltip.evaluateAll(nodes => nodes.map(node => node.dataset.engagementId));
    if (ids.length === 1 && ids[0]) {
      console.log('D142 engagement hover', { ...page.viewportSize(), engagementId: ids[0], x, y, distance });
      return { x, y };
    }
  }
  assert.fail('No engagement hover within 10px of a reachable center (' + points.length + ' probes)');
}

// Pin the whole grader (allow CRLF checkouts). Adapt one expression in memory
// so D140 still performs its own hover, tooltip wait and all subsequent checks.
const grader = new URL('./d140-visual.mjs', import.meta.url);
const source = (await readFile(grader, 'utf8')).replaceAll('\r\n', '\n');
assert.equal(createHash('sha256').update(source).digest('hex'),
  'da9951ce67336478fd91fa43413e2781bbc91e18c7256b826d4572f0c0b7261a',
  'Unexpected D140 source. Review the navigation adapter before running.');
const selection = 'const position = await map.evaluate((canvas, kind) => {';
assert.equal(source.split(selection).length, 2, 'Expected one D140 hover position selection');
const adapted = source.replace(selection,
  "const position = kind === 'engagement' ? await engagementPosition(page, map) : await map.evaluate((canvas, kind) => {");
const hook = registerHooks({
  load(url, context, nextLoad) {
    if (url !== grader.href) return nextLoad(url, context);
    return { format: 'module', source: adapted + '\n' + engagementPosition.toString(), shortCircuit: true };
  },
});
try {
  await import(grader.href);
} finally {
  hook.deregister();
}
