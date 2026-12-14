# D140 rebuilt export verification

**Blocked on the D140 browser check.** Local run on 2026-12-13 at `0c8a6af65e03336e498c252595bda445109d84e3` with uncommitted D140 changes, Node v24.15.0 and npm 11.12.1. All commands ran sequentially from `C:\Users\cdwas\Documents\Programming\BighornAnimation`. Full combined stdout and stderr are in `C:\Users\cdwas\AppData\Local\Temp\d140-verify-5d090d5b`. `run.txt` records commands, UTC times, exit codes and absolute log paths.

| Command | Exit | Result | Log |
|---|---:|---|---|
| `npm.cmd run typecheck` | 0 | Passed | 01-typecheck.log |
| `npm.cmd run lint` | 0 | Passed | 02-lint.log |
| `npm.cmd run build` | 0 | 4/4 static pages generated, 50/50 D112 rows verified offline | 03-build.log |
| `npm.cmd test` | 0 | 192/192 passed in 26/26 files, 449.93 s | 04-test.log |
| `node scripts/d140-visual.mjs` | 1 | 0/2 viewports completed | 05-d140.log |
| `node scripts/d139-visual.mjs --existing` | 0 | 8/8 binding passes, 1 informational pass and 1 warning | 06-existing.log |
| `node scripts/d139-visual.mjs --card` | 0 | 8/8 passed, 0 skipped or filtered | 07-card.log |

Vitest ran with 0 failed, 0 skipped and 0 operator filters. The package excludes generated `**/dist/**`. Both D140 files ran, covering 5 index and 9 playback cases. The worker drops the already processed tick-zero keyframe from its in-memory save before replay. Opening state hashes matched direct simulation across ticks 0–11 for seed 18760600 on baseline and C Company split with local terrain. This is a worker-only workaround. The engine is unchanged and general save/load parity remains unverified.

## Browser evidence

All browser runs used the fresh export. The SHA-256 of `out/index.html` changed from `b559a69b…` to `25e1c1d7…`. Exported and public D139 JSON matched the build digest `d6ccb91595d91d408cd37b416ff99dc6c191fa9ff14bbc6484059c634334ad69`. Evidence directories below are under `C:\Users\cdwas\AppData\Local\Temp`.

- **D140** — `d140-eCZcxY\results.json` and 4 app PNGs. At 1280×800 and 1600×1000, each run checked 29 baseline decisions and 33 focus stops. The first seek settled at tick 0. Both failed strict equality at `scripts/d140-visual.mjs:229–230` because the actual request also contained `requestId: 1`. Neither trace recorded a worker or page error. Later jumps, engagement and observation navigation, tooltip clearing, variant changes, stale replies and reset were never reached. Both sizes need a rerun after the driver accounts for request identity.
- **Existing grader** — `d139-P21Yat\driver.json` and `.claude\visual-qa\` under that directory with `visual-qa.result.json` and 5 PNGs in `shots\`. All 10 checks ran with no browser console messages. The isolated grader logged a missing Git repository and unknown HEAD. The wrapper recorded the checkout revision.
- **D134** was the only informational warning. At 21:00, seed 18760600 showed 5 destroyed on baseline and 1 on MTC. Organized last stand showed 5 (`co-e`, `co-f`, `co-i`, `co-l`, `lwm-band`). The grader’s stored headless reference includes `co-d` for 6. Cause unknown. This remains a v1 disclosure with parity deferred to v2. No new D134 headless comparison ran.
- **Report card** — `d139-5YN5yC\driver.json` and 73 app PNGs. Desktop, compact, phone, narrow, 200% zoom equivalent and recovery from missing, malformed and wrong-digest data passed. No unexpected console messages or errors. At 1280×800 and 21:00, baseline and organized last stand each had 14/14 reachable targets, scrollTop 0 and identical 638 px client and scroll heights.

## Preservation

`git diff --exit-code HEAD -- engine data docs pipeline src reports public .claude scripts tests "codex-report*.md"` and `git diff --check` both exited 0. See `08-protected.log` and `09-whitespace.log` for output, including five Git line-ending notices. The 545 SHA-256 entries in `before.txt` and `after.txt` matched, including untracked D140 code, tests and driver. Only this report was added to the project during verification. No commit or push.

## D140 verification after the request identity and POV changes

The following checks ran on the rebuilt export on 2026-12-13 in the checkout above. The earlier failure and 192-test run remain recorded above. This rerun used the two browser drivers and did not repeat Vitest. D140 used a separate local port while the two D139 modes ran one at a time.

| Command | Exit | Passed | Failed | Skipped or filtered | Full log in `C:\Users\cdwas\AppData\Local\Temp\d140-recheck-6bc271f4` |
|---|---:|---|---|---|---|
| `npm.cmd run build` | 0 | 4/4 pages and 50/50 rows | 0 | n/a | `01-build.log` |
| `node scripts/d140-visual.mjs` | 0 | 2/2 viewports, 72 groups and 90 focus stops | 0 | 0 | `02-d140.log` |
| `node scripts/d139-visual.mjs --existing` | 0 | 8/8 required and 1 optional | 0 required, 1 informational warning | 0 | `03-existing.log` |
| `node scripts/d139-visual.mjs --card` | 0 | 8/8 cases | 0 | 0 | `04-card.log` |
| `git diff --exit-code HEAD -- engine data docs pipeline src reports public .claude scripts tests "codex-report*.md"` | 0 | Protected paths | 0 | n/a | `05-protected.log` |
| `git diff --check` | 0 | Whitespace | 0 | n/a | `06-whitespace.log` |

### Commands and full output

`npm.cmd run build` (exit 0) `C:\Users\cdwas\AppData\Local\Temp\d140-recheck-6bc271f4\01-build.log`

```text

> bighorn-animation@0.1.0 build
> tsc -p tsconfig.engine.json && tsc -b && node scripts/prepare-app-assets.mjs && next build

D139 --check PASS: 50/50 D112 saved rows checked offline, 0 mismatches
gate passes C1=0 C2=0 C3=0 C4=50 together=0; five destroyed=27 F4=25; selected=18760600
inputDigest=3893841a9a9cc154e510a58a850e5bfb8b63a89d70d359af679ecfed3bf691ed
payloadSha256=d6ccb91595d91d408cd37b416ff99dc6c191fa9ff14bbc6484059c634334ad69
  ▲ Next.js 14.2.35

   Creating an optimized production build ...
 ✓ Compiled successfully
   Linting and checking validity of types ...
   Collecting page data ...
   Generating static pages (0/4) ...
   Generating static pages (1/4)
   Generating static pages (2/4)
   Generating static pages (3/4)
 ✓ Generating static pages (4/4)
   Finalizing page optimization ...
   Collecting build traces ...

Route (app)                              Size     First Load JS
┌ ○ /                                    91.8 kB         179 kB
└ ○ /_not-found                          873 B          88.3 kB
+ First Load JS shared by all            87.4 kB
  ├ chunks/117-e5b45da0e1ed7add.js       31.8 kB
  ├ chunks/fd9d1056-b925f4f8f8cbb8e7.js  53.6 kB
  └ other shared chunks (total)          1.92 kB


○  (Static)  prerendered as static content
```

`node scripts/d140-visual.mjs` (exit 0) `C:\Users\cdwas\AppData\Local\Temp\d140-recheck-6bc271f4\02-d140.log`

```text
Evidence C:\Users\cdwas\AppData\Local\Temp\d140-GxOcOe
PASS 1280 800 36 check groups 45 focus stops
PASS 1600 1000 36 check groups 45 focus stops
```

`node scripts/d139-visual.mjs --existing` (exit 0) `C:\Users\cdwas\AppData\Local\Temp\d140-recheck-6bc271f4\03-existing.log`

```text
{
  revision: '0c8a6af65e03336e498c252595bda445109d84e3',
  mode: '--existing',
  temp: 'C:\\Users\\cdwas\\AppData\\Local\\Temp\\d139-JULsjL'
}
VISUAL-QA PASS  (HEAD unknown)
  [PASS] F1a-map-tools-reachable — 1600x1000: Reset view=ok, Falls=ok, Legend=ok | 1280x800: Reset view=ok, Falls=ok, Legend=ok
  [PASS] F1b-panel-controls-reachable — 1600x1000: all ok | 1280x800: all ok
  [PASS] F1c-legend-reachable — clickable=true legendVisible=true
  [PASS] F2-roster-present — baseline=true mtc=true laststand=true
  [PASS] F2-parity-baseline-mtc — baseline=[co-c,co-e,co-f,co-i,co-l](5) mtc=[co-l](1) — must equal headless
  [PASS] F2-legibility-count-falls — baseline 5 > mtc 1
  [PASS] F2-variants-distinct — laststand=[co-e,co-f,co-i,co-l,lwm-band] distinct from baseline & mtc
  [warn] F2-laststand-vs-headless (WO-D134) — UI=[co-e,co-f,co-i,co-l,lwm-band](5) headless=[co-d,co-e,co-f,co-i,co-l,lwm-band](6) — UI/headless divergence on co-d; cause UNCONFIRMED, see WO-D134
  [PASS] C-zero-load-errors — error/pageerror at load = 0
  [PASS] T3-no-passive-on-wheel — passive-listener messages on wheel = 0 (optional)
screenshots: 5 in shots/
fatal: not a git repository (or any of the parent directories): .git
Evidence: C:\Users\cdwas\AppData\Local\Temp\d139-JULsjL
```

`node scripts/d139-visual.mjs --card` (exit 0) `C:\Users\cdwas\AppData\Local\Temp\d140-recheck-6bc271f4\04-card.log`

```text
{
  revision: '0c8a6af65e03336e498c252595bda445109d84e3',
  mode: '--card',
  temp: 'C:\\Users\\cdwas\\AppData\\Local\\Temp\\d139-RqW6SU'
}
PASS desktop
PASS compact
PASS phone
PASS narrow
PASS zoom-equivalent-200
PASS missing
PASS malformed
PASS wrong-digest
Evidence: C:\Users\cdwas\AppData\Local\Temp\d139-RqW6SU
```

`git diff --exit-code HEAD -- engine data docs pipeline src reports public .claude scripts tests "codex-report*.md"` (exit 0) `C:\Users\cdwas\AppData\Local\Temp\d140-recheck-6bc271f4\05-protected.log`

```text
(no output)
```

`git diff --check` (exit 0) `C:\Users\cdwas\AppData\Local\Temp\d140-recheck-6bc271f4\06-whitespace.log`

```text
warning: in the working copy of 'app/battle-map.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/battle-view.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/lib/decision-index.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/lib/sim-messages.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/styles.css', LF will be replaced by CRLF the next time Git touches it
```

### Findings and evidence

Both viewports passed, resolving the earlier browser verification block. The driver already matched worker request IDs. I added ArrowUp and Enter from Reno back to Cooke at the tied 14:35 timestamp, verified visible keyboard focus and saved an extra screenshot per size. The original click during playback remains covered. No wait durations or assertions were relaxed.

- 1280x800 passed 36 groups and 45 focus stops. All 34 moves (15 seeks and 19 advances) matched exactly one state reply by run ID, request ID and tick. 12 PNGs.
- 1600x1000 passed 36 groups and 45 focus stops. All 36 moves (15 seeks and 21 advances) matched exactly one state reply by run ID, request ID and tick. 12 PNGs.

Both runs verified the order and content of 29 decisions, 75 engagements and 12 observations, plus keyboard navigation across categories. Tick 1415 displayed 14:47:30. Observations and engagements preserved the point of view. Each run cleared stationary engagement and unit tooltips on keyboard seeks. Leader, picture mode and variant changes at the same tick also cleared stale details. Fresh pointer movement restored tooltips. The first variant produced 77 engagements. All five cumulative variant checks passed. Releasing the obsolete seed response left controls pending. The current baseline reply restored all three original lists at tick 1390.

There were no D140 page or worker errors. The original grader recorded no console messages. It ran outside Git, so its own revision lookup reported unknown HEAD. The wrapper recorded the correct revision. D134 remains informational for v1. At 21:00, the organized last stand roster had five destroyed versus six in the stored headless reference, which also has `co-d`. The cause remains unknown. No new headless comparison ran. Baseline and organized last stand at 1280x800 each had 14/14 reachable controls with scrollTop 0 and 638 px client and scroll heights. Report-card fault recovery passed with no unexpected console or page errors.

- D140 JSON and 24 PNGs including keyboard, stale and reset states are at `C:\Users\cdwas\AppData\Local\Temp\d140-GxOcOe\results.json` and `C:\Users\cdwas\AppData\Local\Temp\d140-GxOcOe\*.png`.
- Existing grader evidence is at `C:\Users\cdwas\AppData\Local\Temp\d139-JULsjL\driver.json`, `C:\Users\cdwas\AppData\Local\Temp\d139-JULsjL\.claude\visual-qa\visual-qa.result.json` and `C:\Users\cdwas\AppData\Local\Temp\d139-JULsjL\.claude\visual-qa\shots\*.png` (5 PNGs).
- Report card evidence is at `C:\Users\cdwas\AppData\Local\Temp\d139-RqW6SU\driver.json` and `C:\Users\cdwas\AppData\Local\Temp\d139-RqW6SU\*.png` (73 PNGs).
- `C:\Users\cdwas\AppData\Local\Temp\d140-recheck-6bc271f4\run.txt` records UTC times, commands, exit statuses and full log paths. `C:\Users\cdwas\AppData\Local\Temp\d140-recheck-6bc271f4\trace-check.log` records the independent JSON review (exit 0).

The rebuilt index SHA-256 is `528d15bca12a47ddf5110353ee2a8b3173cd1c033b14e03596f55123324f66c6`. Exported and public report JSON both matched the build digest. Of 556 nonignored files listed by Git, the SHA-256 manifests `before.txt` and `browser-end.txt` in the log directory differ only for `scripts/d140-visual.mjs`. The original report is preserved above. No production, engine, data, test or existing grader changes were made during verification. No commit or push.

## Supplemental verification of stationary tooltips and rerun drawing

### Commands and full output

`node --check scripts/d140-visual.mjs` (exit 0). Passed, no test cases or filters.
`C:\Users\cdwas\AppData\Local\Temp\d140-supplement-69903b52\01-syntax.log`

```text
(no output)
```

`npx.cmd eslint scripts/d140-visual.mjs` (exit 0). Passed, no test cases or filters.
`C:\Users\cdwas\AppData\Local\Temp\d140-supplement-69903b52\02-eslint.log`

```text
(no output)
```

`node scripts/d140-visual.mjs` (exit 0). 2/2 viewports, 76/76 groups and 94/94 focus stops, 0 failed, 0 skipped, 0 filtered.
`C:\Users\cdwas\AppData\Local\Temp\d140-supplement-69903b52\03-d140.log`

```text
Evidence C:\Users\cdwas\AppData\Local\Temp\d140-05CPS3
PASS 1280 800 38 check groups 47 focus stops
PASS 1600 1000 38 check groups 47 focus stops
```

`git diff --check` (exit 0). Passed, no test cases or filters.
`C:\Users\cdwas\AppData\Local\Temp\d140-supplement-69903b52\04-whitespace.log`

```text
warning: in the working copy of 'app/battle-map.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/battle-view.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/lib/decision-index.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/lib/sim-messages.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/styles.css', LF will be replaced by CRLF the next time Git touches it
```

### Results

Both viewports passed on the existing export. At tick 1415 (14:47:30), the driver hovered a unit and an engagement separately. For each marker it changed the observer by keyboard and returned to the original observer, then separately switched from split to reality and back with the keyboard. Each direction required a new populated draw. Neither tooltip appeared after either redraw, and the map recorded no pointer movement or exit during any of the eight round trips. Fresh hover restored the requested details after each return.

For the first variant, the worker observer recorded the canvas draw count when it received the matching ready reply. Each new draw resets its marker list. The driver required a higher draw count and fresh unit markers at the retained clock before checking for stale engagement details and recovering a unit tooltip.

| Viewport | Round trips | Draw count at run 2 ready | Populated draw | Unit marker rectangles | Matched moves | PNGs |
|---|---:|---:|---:|---:|---:|---:|
| 1280x800 | 4/4 | 26 | 27 | 17 | 37/37 | 17 |
| 1600x1000 | 4/4 | 24 | 25 | 17 | 34/34 | 17 |

No browser or worker errors were recorded. No sleeps were added. All 32 export files retained their SHA-256 hashes. The only project changes in this supplement were `scripts/d140-visual.mjs` and this appended report. No rebuild or other suite ran. Prior failures, the 192-test result and D139/D134 evidence remain above.

### Evidence

- `C:\Users\cdwas\AppData\Local\Temp\d140-05CPS3\results.json` contains the start, away and return counters, rerun draw metrics and worker traces.
- `C:\Users\cdwas\AppData\Local\Temp\d140-05CPS3\*-return.png` and `C:\Users\cdwas\AppData\Local\Temp\d140-05CPS3\*-rerun-redraw.png` show the new checks. All 34 PNGs are in `C:\Users\cdwas\AppData\Local\Temp\d140-05CPS3`.
- `C:\Users\cdwas\AppData\Local\Temp\d140-supplement-69903b52\run.txt` records command times and exits. The same folder contains `trace-check.log` and the `before.txt` and `after.txt` hash manifests.
