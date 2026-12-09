# CODEX REPORT — WO-D132

## STATUS

**STOP — NOT ACCEPTED.** The app-path acceptance harness reproduced the frozen rosters and committed casualty fields, but Vitest reported two unenumerated timeout failures. Per WO-D132 §3(e), §4, and the dispatch fix-nothing rule, no timeout change, further acceptance run, post-change `npm test`, or build was attempted.

HEAD at dispatch: `a3d49c3e941be9e545aeeadf5ee63f6b23625653`

Initial worktree: clean.

No commit and no push.

## ROUTE DECLARED

Browser route:

`app/battle-view.tsx` panel state → `WorkerInitRequest` in `app/lib/sim-messages.ts` → worker `init` handling in `app/sim-worker.ts` → exported `createSimulatorFromInitRequest(...)` → `createSim(scenario, { seed, terrain, variants: request.variantIds })`.

The browser worker and the acceptance harness used the same exported init-to-`createSim` function. The throwaway harness was `wo-d132-acceptance.probe.test.ts`; it imported `WorkerInitRequest`, built the same `init` payload, imported `createSimulatorFromInitRequest` from `app/sim-worker.ts`, and ran the returned simulator to tick 2160. The harness was removed after the STOP.

App helper route:

`app/lib/variants-panel.ts` owns the closed fifty-seed set, explicit baseline-state factory, reflexive data-derived exclusions, and toggle transition. No exclusion list is mirrored in the panel.

## §3(a) — TWO LEGS KEPT SEPARATE

### Leg 1 — measured worlds

The harness printed these rosters through the declared app worker path before Vitest applied the timeout failures:

```text
APP_WORKER_PATH seed=18760600 variants=[] destroyed roster (5): co-c, co-e, co-f, co-i, co-l
APP_WORKER_PATH seed=18760600 variants=[v-mtc-crossing] destroyed roster (1): co-l
APP_WORKER_PATH seed=18760600 variants=[v-organized-last-stand] destroyed roster (6): co-d, co-e, co-f, co-i, co-l, lwm-band
```

These values reproduce both frozen pairs exactly. Leg 1 is nevertheless **not recorded as a green acceptance run**, because its containing Vitest case was red on timeout.

### Leg 2 — apparent on screen

**OPEN FOR CHUCK. Not attempted.** Per the frozen routing, only Chuck can adjudicate whether the difference is apparent on screen without instruments. No visibility claim is made here.

## §3(b) — DERIVE-NOT-MIRROR POSITIVE DEMONSTRATION

The passing synthetic test mutated only an in-memory fixture; committed scenario bytes were never edited. It exercised the same `deriveExcludedVariantIds(...)` function used to set panel checkbox `disabled` state. The checked values were:

```text
SYNTHETIC_EXCLUSION before=[]
SYNTHETIC_EXCLUSION a.excludes=[b] selected=[a] disabled=["synthetic-b"]
SYNTHETIC_EXCLUSION a.excludes=[b] selected=[b] disabled=["synthetic-a"] (reflexive)
SYNTHETIC_EXCLUSION a.excludes=[c] selected=[a] disabled=["synthetic-c"]
```

All four assertions passed. Changing `synthetic-a.excludesVariantIds` from `[]` to `[synthetic-b]`, then to `[synthetic-c]`, changed panel exclusion output from `[]` to `[synthetic-b]`, then `[synthetic-c]`; selecting `synthetic-b` disabled `synthetic-a` reflexively.

## §3(c) — DEFAULT AND RESET

The passing helper test asserted the explicit state factory rather than relying on a `<select>` option index:

```text
DEFAULT_STATE seeds=50 first=18760600 last=18760649 bytes={"seed":18760600,"variantIds":[]}
RESET_STATE from={"seed":18760625,"variantIds":["v-mtc-crossing"]} bytes={"seed":18760600,"variantIds":[]} byteIdentical=true
```

The panel is present and its React state is initialized by `baselineSimulationSelection`, whose explicit seed is `18760600`. “Reset to baseline” is always enabled and sends the same bytes.

## §3(d) — SEED TRAVERSAL EVIDENCE

The app-worker-path harness printed:

```text
SEED_TRAVERSAL seed=18760600 casualties=37/55/150 rerunIdentical=true
SEED_TRAVERSAL seed=18760625 casualties=32/86/180 rerunIdentical=true
```

Field order is `renoKilled/coalitionKilled/coalitionWounded`. Both match the committed rows in `reports/d112-campaign-results.json`; each complete world was run twice and compared byte-for-byte at the summary level.

As with Leg 1, the containing long-running Vitest case was red on timeout, so this is recorded as reproduced output, not a green acceptance case.

## §3(e) — SURFACES AND QUARTET

### Fast gates before the acceptance harness

```text
> bighorn-animation@0.1.0 typecheck
> tsc --noEmit

TYPECHECK_EXIT=0

> bighorn-animation@0.1.0 lint
> eslint .

LINT_EXIT=0
```

### Acceptance harness assertion surface (stdout), verbatim

```text
 RUN  v4.1.10 C:/Users/cdwas/Documents/Programming/BighornAnimation

stdout | wo-d132-acceptance.probe.test.ts > WO-D132 throwaway acceptance harness > reproduces both measured pairs through sim-messages -> sim-worker -> createSim
APP_WORKER_PATH seed=18760600 variants=[] destroyed roster (5): co-c, co-e, co-f, co-i, co-l
APP_WORKER_PATH seed=18760600 variants=[v-mtc-crossing] destroyed roster (1): co-l
APP_WORKER_PATH seed=18760600 variants=[v-organized-last-stand] destroyed roster (6): co-d, co-e, co-f, co-i, co-l, lwm-band

stdout | wo-d132-acceptance.probe.test.ts > WO-D132 throwaway acceptance harness > reproduces committed casualty fields deterministically for two selected seeds
SEED_TRAVERSAL seed=18760600 casualties=37/55/150 rerunIdentical=true
SEED_TRAVERSAL seed=18760625 casualties=32/86/180 rerunIdentical=true

 ❯ wo-d132-acceptance.probe.test.ts (4 tests | 2 failed) 95173ms
     × reproduces both measured pairs through sim-messages -> sim-worker -> createSim 42322ms
     × reproduces committed casualty fields deterministically for two selected seeds 52847ms

 Test Files  1 failed (1)
      Tests  2 failed | 2 passed (4)
   Start at  18:08:48
   Duration  96.05s (transform 493ms, setup 0ms, import 615ms, tests 95.17s, environment 0ms)
```

### Acceptance harness process surface (stderr), verbatim

```text
⎯⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯⎯

 FAIL  wo-d132-acceptance.probe.test.ts > WO-D132 throwaway acceptance harness > reproduces both measured pairs through sim-messages -> sim-worker -> createSim
Error: Test timed out in 5000ms.
If this is a long-running test, pass a timeout value as the last argument or configure it globally with "testTimeout".
 ❯ wo-d132-acceptance.probe.test.ts:65:3

 FAIL  wo-d132-acceptance.probe.test.ts > WO-D132 throwaway acceptance harness > reproduces committed casualty fields deterministically for two selected seeds
Error: Test timed out in 5000ms.
If this is a long-running test, pass a timeout value as the last argument or configure it globally with "testTimeout".
 ❯ wo-d132-acceptance.probe.test.ts:112:3
```

`HARNESS_EXIT=1`.

This is the STOP. The post-change quartet was not completed:

- `npm run typecheck`: exit 0 before harness.
- `npm run lint`: exit 0 before harness.
- `npm test`: **NOT RUN post-change after STOP**; no claim of 22 files / 121 assertions / exit 0.
- `npm run build`: **NOT RUN after STOP**.

## §3(f) — BYTE CHECKS

Scenario before work:

```text
git hash-object: 6fc4fd51077cceb026123a04ebe13f114dbae142
SHA-256: e15627df84a9293019001da17734601e502ec799d07b753fa137fde9e13fc908
```

No command or patch targeted `data/scenarios/little-bighorn-1876/scenario.json`; no engine, scenario, committed test, hook, or manifest file was edited. A post-STOP hash command and final LF/no-BOM sweep were not run, so no stronger final byte-check claim is made.

## FILES TOUCHED

Present worktree changes:

- `app/battle-view.tsx`
- `app/lib/sim-messages.ts`
- `app/lib/variants-panel.ts` (new)
- `app/sim-worker.ts`
- `app/styles.css`
- `codex-report-wo-d132.md` (new)

Throwaway and removed after STOP:

- `wo-d132-acceptance.probe.test.ts`

Untouched by implementation: engine source, scenario, committed tests, hooks, manifests.

## AMBIGUITIES

None reconciled.

## DEVIATIONS / FINDINGS

1. **Finding and STOP:** the throwaway Vitest harness inherited the repository’s 5000 ms per-test default while each full-day app-path group took 42–53 seconds. Both groups completed far enough to print the expected evidence, but Vitest correctly returned two red timeout failures and exit 1. The timeout was not changed after observation.
2. **Launcher deviation before the harness:** an initial custom capture wrapper invoked `npm.cmd`, which searched for npm internals under the repository and exited before Vitest started. It emitted:

```text
Error: Cannot find module 'C:\Users\cdwas\Documents\Programming\BighornAnimation\node_modules\npm\bin\npm-prefix.js'
Error: Cannot find module 'C:\Users\cdwas\Documents\Programming\BighornAnimation\node_modules\npm\bin\npm-cli.js'
Node.js v24.15.0
HARNESS_EXIT=1
```

The implementation was not changed in response; the installed Vitest entrypoint was then invoked directly. This deviation is reported and not reconciled.

## FIX ROUND (resumed)

### Adjudicated one change

The throwaway `wo-d132-acceptance.probe.test.ts` harness was recreated byte-for-byte from the stopped harness except for the one enumerated change: `240_000` was passed as the last argument to each of the two full-day-simulation `it(...)` cases. No payload byte changed during the fix round. The throwaway harness was deleted before the full suite.

The first resumed run was 4/4 green with exit 0 and empty stderr. Because Vitest's default console interception omitted the frozen-value transcript from captured stdout, the same unchanged harness was run again with the CLI presentation option `--disableConsoleIntercept`. That transcript-enabled run follows verbatim.

### Harness assertion surface (stdout), verbatim

```text
 RUN  v4.1.10 C:/Users/cdwas/Documents/Programming/BighornAnimation

APP_WORKER_PATH seed=18760600 variants=[] destroyed roster (5): co-c, co-e, co-f, co-i, co-l
APP_WORKER_PATH seed=18760600 variants=[v-mtc-crossing] destroyed roster (1): co-l
APP_WORKER_PATH seed=18760600 variants=[v-organized-last-stand] destroyed roster (6): co-d, co-e, co-f, co-i, co-l, lwm-band
SYNTHETIC_EXCLUSION before=[]
SYNTHETIC_EXCLUSION a.excludes=[b] selected=[a] disabled=["synthetic-b"]
SYNTHETIC_EXCLUSION a.excludes=[b] selected=[b] disabled=["synthetic-a"] (reflexive)
SYNTHETIC_EXCLUSION a.excludes=[c] selected=[a] disabled=["synthetic-c"]
DEFAULT_STATE seeds=50 first=18760600 last=18760649 bytes={"seed":18760600,"variantIds":[]}
RESET_STATE from={"seed":18760625,"variantIds":["v-mtc-crossing"]} bytes={"seed":18760600,"variantIds":[]} byteIdentical=true
SEED_TRAVERSAL seed=18760600 casualties=37/55/150 rerunIdentical=true
SEED_TRAVERSAL seed=18760625 casualties=32/86/180 rerunIdentical=true

 Test Files  1 passed (1)
      Tests  4 passed (4)
   Start at  18:18:52
   Duration  90.87s (transform 353ms, setup 0ms, import 440ms, tests 90.22s, environment 0ms)
```

### Harness process surface (stderr), verbatim

```text
```

```text
HARNESS_EXIT=0
```

### Frozen-values confirmation

All frozen values matched exactly:

- Baseline destroyed roster: `co-c, co-e, co-f, co-i, co-l` (5).
- `v-mtc-crossing`: `co-l` (1).
- `v-organized-last-stand`: `co-d, co-e, co-f, co-i, co-l, lwm-band` (6).
- Seed `18760600`: `37/55/150`, `rerunIdentical=true`.
- Seed `18760625`: `32/86/180`, `rerunIdentical=true`.
- Synthetic exclusions: `[]`, `["synthetic-b"]`, reflexive `["synthetic-a"]`, then `["synthetic-c"]` after the in-memory source edit.
- Explicit default: `{"seed":18760600,"variantIds":[]}`.
- Reset: byte-identical to the explicit default.

### Full quartet post-change, in required order

#### 1. Typecheck stdout, verbatim

```text
> bighorn-animation@0.1.0 typecheck
> tsc --noEmit
```

Typecheck stderr, verbatim:

```text
```

```text
TYPECHECK_EXIT=0
```

#### 2. Lint stdout, verbatim

```text
> bighorn-animation@0.1.0 lint
> eslint .
```

Lint stderr, verbatim:

```text
```

```text
LINT_EXIT=0
```

#### 3. Full-suite assertion surface (stdout), verbatim

```text
> bighorn-animation@0.1.0 test
> vitest run --fileParallelism=false --exclude "**/dist/**"

 RUN  v4.1.10 C:/Users/cdwas/Documents/Programming/BighornAnimation

 Test Files  22 passed (22)
      Tests  121 passed (121)
   Start at  18:21:14
   Duration  310.44s (transform 894ms, setup 0ms, import 2.26s, tests 303.06s, environment 3ms)
```

Full-suite process surface (stderr), verbatim:

```text
```

```text
TEST_EXIT=0
```

Assertion surface: green, 22 files / 121 assertions. Process surface: empty. Exit: 0.

#### 4. Build stdout, verbatim

```text
> bighorn-animation@0.1.0 build
> tsc -p tsconfig.engine.json && tsc -b && node scripts/prepare-app-assets.mjs && next build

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
┌ ○ /                                    82.4 kB         170 kB
└ ○ /_not-found                          873 B          88.3 kB
+ First Load JS shared by all            87.4 kB
  ├ chunks/117-91cdea3069596308.js       31.8 kB
  ├ chunks/fd9d1056-e3d373074663785d.js  53.6 kB
  └ other shared chunks (total)          1.92 kB

○  (Static)  prerendered as static content
```

Build stderr, verbatim:

```text
```

```text
BUILD_EXIT=0
```

### Post-run byte checks

```text
app/battle-view.tsx LF=557 CRLF=0 UTF8_BOM=False
app/lib/sim-messages.ts LF=36 CRLF=0 UTF8_BOM=False
app/lib/variants-panel.ts LF=49 CRLF=0 UTF8_BOM=False
app/sim-worker.ts LF=127 CRLF=0 UTF8_BOM=False
app/styles.css LF=436 CRLF=0 UTF8_BOM=False
```

All five payload files are LF-only and have no UTF-8 BOM.

Post-run scenario Git object hash:

```text
6fc4fd51077cceb026123a04ebe13f114dbae142
```

This exactly matches the pre-work hash. Scenario bytes are unchanged.

Throwaway harness post-run presence check: `False`.

### Acceptance-leg status

- Leg 1: green; both measured pairs reproduced through the app worker path.
- Leg 2: **OPEN FOR CHUCK**. It was not attempted and no on-screen visibility claim is made.

No commit and no push.
