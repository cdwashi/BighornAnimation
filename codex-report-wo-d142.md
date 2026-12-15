# D142 hover priority, map framing and company identity verification

**Verified and independently adjudicated. Uncommitted, pending Chuck's explicit word to commit and push.** On 2026-12-14 the closeout run in the repo checkout passed all 10 gates: typecheck, lint, a 4/4-page build, 246/246 tests in 30 files, five browser runs and the preservation checks. The adjudicator returned ACCEPT-WITH-FINDINGS with 0 code defects. D142 sits on top of `d09859263e1cfad0e79c0a4075564d3de7227be0`.

An earlier run the same day passed on an isolated export. Five existing files changed after that snapshot was taken: `tests/d142-map.test.ts`, `docs/V2-BACKLOG.md`, `docs/IMPLEMENTATION_HISTORY.md`, `docs/Memory.md` and `docs/WO-D133.md`. This report was also added. The closeout run covered the checkout with those changes in place.

This report was written after the fact from the source and the saved artifacts. Checks rerun while writing it are marked as such. The closeout section is taken from that run's saved logs. Its gates were not rerun for this report. E denotes `C:\Users\cdwas\PandaCode Chats\chat-e2fcc0d5\.pandacode`, and C denotes `C:\Users\cdwas\Documents\Programming\BighornAnimation`. Times are local (UTC−6).

## Scope and mechanism

| Area | Files |
|---|---|
| Company identity | `app/lib/company-identity.ts`, `app/lib/map-interactions.ts` |
| Hit priority, focus, framing, tooltip placement | `app/lib/map-hit-priority.ts`, `app/battle-map.tsx`, `app/styles.css` |
| Tests | `tests/d142-company.test.ts` (18 cases), `tests/d142-map.test.ts` (26 cases) |
| Browser drivers | `scripts/d142-visual.mjs`, `scripts/d142-navigation.mjs` |
| Backlog | `docs/V2-BACKLOG.md` |

`app/battle-map.tsx` and `app/styles.css` also carry uncommitted D141 changes. `app/battle-view.tsx`, `app/lib/combat-ui.ts`, `app/lib/legend-data.ts` and `app/lib/pov-controls.ts` differ from HEAD for D141 only.

**Hover and click.** `mapHitsAt` gives hover to a unit when the pointer is on its painted glyph, then to an encounter within 11 px, then to a unit within 12 px. A press takes the encounter first, then the unit. A company drawn over a contact dot can therefore be read on hover while a deliberate click still opens the encounter. When distances tie, the last item painted wins for both units and encounters. The legend tells the user to click or tap a contact dot where markers overlap.

**Split view.** A unit marker can only be hit from its own pane. Encounter hits are still global across the Split view. They are not limited to the pane under the pointer, and D142 leaves that scope as it was.

**Focus.** Double-click and double-tap zoom to 3.5× and center the marker in the part of its originating pane that the rail and panels leave clear. `focusMarkerView` calculates the fan-out at the new scale first, so the offset glyph lands on the target instead of crossing the seam. If panels cover the whole usable area, focus falls back to the center of the same pane.

**Framing.** The default and reset views shift the map right, using only spare margin, so that Last Stand Hill clears the left rail. Terrain and viewshed share one projection. Tooltips are measured and kept between the rail and the right-hand panels when they fit.

**Resize.** An actual change in canvas width or height clears the tooltip and the pending tap and advances `viewportRevision`. Hits and taps from an earlier revision are rejected. The first observer callback at an unchanged size does nothing, so URL presets survive.

**Company details.** Company identification on hover is part of v1 through Chuck's in-session D142 UI approval. It did not graduate from a committed backlog entry, the route `docs/V2-BACKLOG.md` lines 4–5 describe. The backlog at HEAD has no such row. The row was first added during the uncommitted D141–D142 work, then reworded to say the feature is implemented. Hover shows "Scenario assignment" with the company commander and contingent for all 12 cavalry companies in Reality and in friendly Belief. Enemy contacts and Belief ghosts show neither field.

- The contingent comes from the recipients of four division orders in the applied scenario: `reno-advance`, `benteen-oblique`, `custer-bluff-route` and `packs-follow`. It reflects the active variant. It does not follow a unit's current order, leader survival or the selected observer.
- `co-c-det`, the detachment added by `v-c-company-split`, shows contingent Custer and commander Unknown. It is the one exception to the four division orders. For this unit only, `app/lib/company-identity.ts:30-32` also maps `order.id === 'yates-ford-b-probe' || order.id === 'wing-consolidate'` to Custer.
- A unit with no matching order, or with orders that give different contingents, shows Unknown.
- The fields are display-only. No scenario data or simulation input changed.

## Commander provenance

Eight commanders come from `scenario.json` leader records. C, E, G and K have no leader ID there and use a display roster in `company-identity.ts`.

| Company | Displayed commander | Contingent | Name source in app |
|---|---|---|---|
| A | Capt. Myles Moylan | Reno | Scenario |
| B | Capt. Thomas McDougall | Packs | Scenario |
| C | Capt. Thomas Custer | Custer | Display roster |
| D | Capt. Thomas Weir | Benteen | Scenario |
| E | 1Lt Algernon Smith | Custer | Display roster |
| F | Capt. George Yates | Custer | Scenario |
| G | 1Lt Donald McIntosh | Reno | Display roster |
| H | Capt. Frederick Benteen | Benteen | Scenario |
| I | Capt. Myles Keogh | Custer | Scenario |
| K | 1Lt Edward Godfrey | Benteen | Display roster |
| L | 1Lt James Calhoun | Custer | Scenario |
| M | Capt. Thomas French | Reno | Scenario |

All 12 names and ranks match the order of battle in `docs/research/little-bighorn-research.md` (lines 16–27). They were also compared for this report with the officer list in the [NPS Historical Handbook, Appendix I](https://npshistory.com/handbooks/historical/1b/hh1m.htm), and all 12 agree. Both sources list company officers. Neither settles who was exercising command at a given moment.

- **Company C is unresolved.** Both sources list Capt. Thomas Custer first and 2Lt Henry Harrington second. The code comment cites the [NPS biography](https://www.nps.gov/libi/learn/historyculture/capt-tom-custer.htm) for Custer serving on staff during the battle. A search summary of that page describes him as aide-de-camp, but a direct fetch on 2026-12-14 returned no article text, so the wording was not confirmed at source. The same search attributed acting command by Harrington to [Wikipedia](https://en.wikipedia.org/wiki/Tom_Custer) only. The tooltip shows the company's captain and does not mention Harrington.
- **Known comment wording (F12).** `app/lib/company-identity.ts:6` still reads "Thomas Custer was C's captain but served on staff during the battle." It states the staff role more firmly than the check above supports. The adjudicator rated this low severity. It was left alone so that no source byte changed after the closeout run. It is a comment and does not affect the display.
- **Company H has a dual role.** Capt. Frederick Benteen was the company's captain and led the H, D and K battalion. The tooltip names him as both commander and contingent. The sources above do not say who handled Company H while he led the battalion. 1Lt Francis Gibson is the other officer listed.
- **The Company C detachment has no sourced commander.** It exists only in a disputed variant, so Unknown is deliberate.

## Isolated export verification

This is the earlier run, on a snapshot taken before the edits listed under "Changes after the isolated run". It used `E\d142-final\clean`, a copy of the checkout. `clean.cjs` skipped five top-level entries: `out`, `.next`, `dist`, `.git` and `.claude`. It then copied one part of `.claude` back, the Playwright modules in `.claude/visual-qa/node_modules`. It compared each file's SHA-256 as it copied. `clean.sha256` has 14,542 rows, including dependencies. Commands ran in the order shown. Exits are in `clean-exits.txt`.

| Command | Exit | Result | Duration | Log in `E\d142-final` |
|---|---:|---|---|---|
| `npm.cmd run build` | 0 | 4/4 static pages. D139 checked 50/50 saved rows offline, 0 mismatches | Not recorded. Log closed 14:08:03 | `clean-build.log` |
| `node scripts/d142-visual.mjs` | 0 | 2/2 sizes, 4/4 passes | Not recorded. About 7 min between file times 14:08:08 and 14:15:06 | `visual.log` |
| `node scripts/d142-navigation.mjs` | 0 | 2/2 sizes, 76 groups and 94 focus stops | Not recorded. At most 9 min 43 s between file times 14:15:06 and 14:24:49 | `navigation.log` |
| `npm.cmd test` | 0 | 246/246 in 30/30 files | 425.82 s, started 14:24:51 | `test.log` |

There were 0 failures. Vitest reported no skips and had no operator filters. The package script excludes generated `**/dist/**`. `transcript.txt` holds the combined output.

`npm.cmd run typecheck` and `npm.cmd run lint` have no separate log in this run. The build compiles TypeScript and runs the Next.js lint step, but that does not replace them. Both have their own logs in the closeout run.

`history-copy.log` records a 328-file copy that ended at 14:30:32, while Vitest was running. The snapshot's `.git` holds 328 files at the base commit above. `tests/repository-text-integrity.test.ts` and `tests/d139-portability.test.ts` both read Git objects from the repository, so they need `.git`. That may be why it was copied, but the logs give no reason and this is unconfirmed. The closeout run settles any doubt about the isolated copy, because it ran all 246 tests directly in the repo checkout with its own `.git`.

### Output

`npm.cmd run build` (exit 0)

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
┌ ○ /                                    93.8 kB         181 kB
└ ○ /_not-found                          873 B          88.3 kB
+ First Load JS shared by all            87.4 kB
  ├ chunks/117-53896ef02343f1e3.js       31.8 kB
  ├ chunks/fd9d1056-6b655f713d6186b2.js  53.6 kB
  └ other shared chunks (total)          1.92 kB


○  (Static)  prerendered as static content
```

`node scripts/d142-visual.mjs` (exit 0). The log separates the two unit IDs in an encounter with a NUL byte, shown here as `/`.

```text
Evidence C:\Users\cdwas\PandaCode Chats\chat-e2fcc0d5\.pandacode\d142-final\d142-2HQXOy
PASS 1280 default/reset 18 frames, 54 visible centers, 18 matrix hovers, 15 additional groups
WHITE-BULL-1415 1280 pane=reality first=co-g/hunkpapa-pool coGOnGlyph=true hover=unit:co-g click=co-g/crow-king-band expected=co-g/crow-king-band coincident=3 tied=3
CONTACT-COVERAGE 1280 current=covered(co-a:belief+split) ghost=covered(co-c:belief+split)
PASS 1280 focused 9 frames, 27 visible centers, 27 matrix hovers, 2 additional groups
PASS 1600 default/reset 18 frames, 54 visible centers, 18 matrix hovers, 16 additional groups
WHITE-BULL-1415 1600 pane=reality first=co-g/hunkpapa-pool coGOnGlyph=true hover=unit:co-g click=co-g/crow-king-band expected=co-g/crow-king-band coincident=3 tied=3
CONTACT-COVERAGE 1600 current=covered(co-a:belief+split) ghost=covered(co-c:belief+split)
PASS 1600 focused 9 frames, 27 visible centers, 27 matrix hovers, 2 additional groups
```

`node scripts/d142-navigation.mjs` (exit 0). Twelve repeated engagement-hover entries are omitted here and remain in the log.

```text
Evidence C:\Users\cdwas\PandaCode Chats\chat-e2fcc0d5\.pandacode\d142-final\d140-iaCPu7
PASS 1280 800 38 check groups 47 focus stops
PASS 1600 1000 38 check groups 47 focus stops
```

`npm.cmd test` (exit 0)

```text
> bighorn-animation@0.1.0 test
> vitest run --fileParallelism=false --exclude "**/dist/**"


 RUN  v4.1.10 C:/Users/cdwas/PandaCode Chats/chat-e2fcc0d5/.pandacode/d142-final/clean


 Test Files  30 passed (30)
      Tests  246 passed (246)
   Start at  14:24:51
   Duration  425.82s (transform 1.21s, setup 0ms, import 3.44s, tests 405.93s, environment 5ms)
```

### Export hashes

`E\d142-final\out.sha256` lists all 32 files of the isolated export, built at 14:08. The closeout build has a different index hash, given in the closeout section.

| File | SHA-256 |
|---|---|
| `index.html` | `3964af8e6a2564e323b9042bac5bdd935f2f9835f05b58521dfbe6291f13b821` |
| `accuracy/d139.json` | `d6ccb91595d91d408cd37b416ff99dc6c191fa9ff14bbc6484059c634334ad69` |

The D139 file matches the payload digest printed by the build.

### D142 browser evidence

Results and 94 PNGs are in `E\d142-final\d142-2HQXOy`. All runs used seed 18760600. All four passes have empty error lists in `results.json`.

| Viewport | Pass | Frames | Visible centers | Matrix hovers | Additional groups |
|---|---|---:|---:|---:|---:|
| 1280×800 | Default and reset | 18 | 54 | 18 | 15 |
| 1280×800 | Focused 5× preset | 9 | 27 | 27 | 2 |
| 1600×1000 | Default and reset | 18 | 54 | 18 | 16 |
| 1600×1000 | Focused 5× preset | 9 | 27 | 27 | 2 |
| **Total** | | **54** | **162** | **90** | **35** |

The matrix covers Companies E, F and I at ticks 1722–1724 in Reality, Belief and Split. Every center had visible glyph pixels in the screenshot, with a minimum of 6. Default and reset frames matched exactly in terrain placement and marker centers.

- **White Bull, Split, tick 1415.** At the first reachable contact center, Company G was on its glyph. Hover showed Company G, 1Lt Donald McIntosh, contingent Reno. Three encounters tied there: Hunkpapa pool, Gall band and Crow King band. A click at the same point opened Company G and Crow King band, the last painted. This passed at both sizes, at about (406.4, 332.8) and (467.9, 422.5). See `*-white-bull-split-1415.png`.
- **Overlap at tick 1724.** Hover on Company F showed the company. A click at the same point opened Company I and Crazy Horse band, the last painted of six tied encounters.
- **Roster.** All 12 companies displayed the names and contingents in the table above at both sizes. The pack train showed neither field. With `v-c-company-split`, `co-c-det` showed Unknown and Custer.
- **Enemy knowledge.** In Gall's Belief and Split views at tick 1724, the current contact Company A and the ghost Company C showed neither field. Hidden companies did not appear, including probes within 12 px of the Split seam.
- **Focus.** Double-clicking Company F in either Split pane zoomed 3.5× and kept it in the pane where it was clicked. It could be hovered again at its new position.
- **Dismissal.** Tooltips cleared on tick, leader and mode changes. The 1600 run also held a touch tooltip on Company F near x=700, resized to 1280 and confirmed that it closed. That is the extra group in the 1600 pass.

### Navigation regression evidence

Results and 34 PNGs are in `E\d142-final\d140-iaCPu7`, with empty error lists. `d142-navigation.mjs` runs the D140 driver pinned by SHA-256 `da9951ce67336478fd91fa43413e2781bbc91e18c7256b826d4572f0c0b7261a` and replaces one expression in memory. It searches within 10 px of a contact center for a point that hovers the encounter, because a unit glyph can now win at the center itself. All other D140 checks run unchanged.

This adapter is required. An earlier D142 build failed the unadapted `scripts/d140-visual.mjs` at both sizes because it waited for an encounter tooltip at such a center (`E\d142-qa\transcript.log`, exit 1). That log also shows `scripts/d141-visual.mjs` passing 2/2 sizes with 54 groups. It ends with a full Vitest run that started at 09:54:49 and has no saved result or exit code, so that run counts as incomplete and is not used as evidence. App code changed after that build. The D141 driver and both D139 browser modes were later run on the closeout export, as recorded in the closeout section.

## Local preview deployment

`E\d142-live\commands.txt` records three runs of `node deploy.cjs` against `C\out`, served at `http://127.0.0.1:8140/`.

| Attempt | Exit | Result | Log |
|---|---:|---|---|
| 1 | 1 | Stopped before copying. The script could not match one renamed CSS file | `deploy.log` |
| 2 | 1 | Stopped in preflight. Company E tooltip was not visible within 5 s. Live files not touched | `second.log` |
| 3 | 0 | Passed preflight and live checks. 17 files updated, 0 skips, 0 filters | `third.log` |

Attempt 3 finished at 14:36:14. All 32 files returned HTTP 200 and matched the staged SHA-256 manifest `after.json`. Chromium at 1600×1000 logged 69 responses across load, reload and hover, all successful, with no page, console or request errors. At tick 1722 in Reality, Company E showed commander 1Lt Algernon Smith and contingent Custer. See `live.png`.

**The live files are not byte-for-byte the isolated export.** The deployment kept nine filenames from the previous preview and rewrote references to them. `index.html`, `index.txt` and `404.html` therefore differ. The other 29 files have the same content as the isolated export. The live index SHA-256 is `28e427ef9a0bb7c947f09a276586e2c18e0633b1fea3c106f2bc2859c1ba282e`.

**State at 2026-12-14 16:05.** All 32 files in `C\out` still matched `after.json`, with the live index hash `28e427ef…` above. The isolated export's `3964af8e…` index remained a separate build. Port 8140 was not serving at that time, so the HTTP result stands for 14:36 only.

The closeout build at 16:14 then replaced `C\out`. The deployed files are no longer there, and the hashes in this section are historical.

## Changes after the isolated run

The isolated run ended at 14:31:57. These edits followed.

- **`tests/d142-map.test.ts`, 14:33:12.** The anchored zoom test previously checked only that the base point had moved in X. It now requires a scale of 4.9 (3.5 × 1.4) and requires the anchor to return to the same X and Y. The case count is unchanged.
- **`docs/V2-BACKLOG.md`, 14:33:11.** The company-hover row now says it is implemented in v1 as D142 and describes the shipped behavior.

No saved log exists for the first check of the strengthened test. These commands were rerun in C for this report at 16:05. The closeout run later passed the same file as part of the full suite.

| Command | Exit | Result |
|---|---:|---|
| `npx.cmd vitest run tests/d142-map.test.ts tests/d142-company.test.ts --reporter=default` | 0 | 44/44 in 2 files. 26/26 map, 18/18 company |
| `npx.cmd eslint tests/d142-map.test.ts` | 0 | No output |

That run was limited to the two D142 files on purpose. All app, engine, data, pipeline, `src`, public, reports and script files listed by Git matched the isolated snapshot byte for byte (149 files). The files that differ are the two above and three other documents, `docs/IMPLEMENTATION_HISTORY.md`, `docs/Memory.md` and `docs/WO-D133.md`, which are outside this report's scope. This is the same list given at the top of the report.

**Approval.** Chuck visually approved the D142 UI changes on 2026-12-14, as recorded in `docs/Memory.md` and the assignment for this report. That approval covers the interface. It is not an instruction to commit or push.

## Final Closeout Verification & Independent Adjudication (2026-12-14)

### Closeout run

Worker `efe804ac` ran every gate once, in order, directly in C from 16:13:46 to 16:47:53. Port 8140 had 0 listeners before the build. All 10 gates exited 0. Gate 10 is two commands, so the table has 11 rows. Logs, `exits.txt` and the runner `run.mjs` are in `E\d142-closeout`.

| Gate | Command | Exit | Result | Duration | Log |
|---|---|---:|---|---:|---|
| 1 | `npm.cmd run typecheck` | 0 | No errors | 7.0 s | `01-typecheck.log` |
| 2 | `npm.cmd run lint` | 0 | No findings | 11.5 s | `02-lint.log` |
| 3 | `npm.cmd run build` | 0 | 4/4 static pages. D139 `--check` PASS 50/50, 0 mismatches | 44.3 s | `03-build.log` |
| 4 | `npm.cmd test` | 0 | 246/246 passed in 30/30 files. 0 failed, 0 skipped, 0 filtered | 442.4 s | `04-test.log` |
| 5 | `node scripts/d142-visual.mjs` | 0 | 4/4 passes, 54 frames, 162 visible centers, 90 matrix hovers, 35 additional groups | 380.4 s | `05-d142-visual.log` |
| 6 | `node scripts/d142-navigation.mjs` | 0 | 2/2 sizes, 76 check groups, 94 focus stops | 551.6 s | `06-d142-navigation.log` |
| 7 | `node scripts/d141-visual.mjs` | 0 | 2/2 sizes, 54 check groups (28 + 26) | 187.8 s | `07-d141-visual.log` |
| 8 | `node scripts/d139-visual.mjs --existing` | 0 | 9 PASS, 0 FAIL, 1 non-binding warning | 112.4 s | `08-d139-existing.log` |
| 9 | `node scripts/d139-visual.mjs --card` | 0 | 8/8 cases | 300.7 s | `09-d139-card.log` |
| 10a | `git diff --exit-code HEAD -- engine data pipeline src public reports package.json package-lock.json .claude` | 0 | No output | 0.1 s | `10a-preservation.log` |
| 10b | `git diff --check` | 0 | Line-ending notices only | 0.2 s | `10b-diff-check.log` |

- **Tests.** The package script still excludes generated `**/dist/**`. Vitest reported no skips and had no operator filters.
- **Gate 8 warning.** The browser destroyed five units in the Last Stand variant and the headless run destroyed six. The difference is `co-d`, the known D134 divergence, whose cause is unconfirmed.
- **Gate 8 log noise.** The log also shows `HEAD unknown` and `fatal: not a git repository`. The driver runs the older grader from a temporary folder with no `.git`. That folder links to `C\out`, so the grader still tested the closeout export.
- **No file changed during the run.** SHA-256 manifests of 585/585 files matched before and after. They leave out `.git`, `node_modules`, `out`, `.next` and `dist`. Git status was also identical, with nothing staged.

### Closeout export

All 32 files in `C\out` were unchanged from the build to the end of the run.

| File | SHA-256 |
|---|---|
| `out/index.html` | `9e2c50b96348e033246153f3a32836c789808a37e1cb69bfe63e2c8ed48bf4a0` |
| `out/accuracy/d139.json` and `public/accuracy/d139.json` | `d6ccb91595d91d408cd37b416ff99dc6c191fa9ff14bbc6484059c634334ad69` |

The index hash differs from both earlier builds.

| Build | When | `index.html` |
|---|---|---|
| Isolated export | 14:08 | `3964af8e…` |
| Live deployment, still in `C\out` at 16:05 | 14:36 | `28e427ef…` |
| Closeout, now in `C\out` | 16:14 | `9e2c50b9…` |

The closeout export shares the content of 26 of 32 files with each earlier build. A comparison made for this report found that the other six are three scripts and the three files that reference them:

- The `layout`, `page` and `main-app` scripts each differ only in one number, a numeric chunk ID.
- `index.html`, `index.txt` and `404.html` differ only in hashed script and CSS filenames and the build ID.

The app, engine, `src`, script and config files match the isolated snapshot byte for byte, so no source change explains the new IDs. Why the build numbered them differently is unconfirmed.

### Independent adjudication

Worker `4ad1eac1` audited D142 in isolation and returned **ACCEPT-WITH-FINDINGS**. It passed 6/6 structural gates and found 0 code defects and 0 wrong hashes or counts. This verdict is recorded from the assignment for this report. No adjudication file was found under E.

| Finding | Subject | Status |
|---|---|---|
| F1–F7 | The implementation ledger, `docs/Memory.md` and `docs/WO-D133.md` | Assigned to separate edits of those files, not verified here |
| F7 | How company hover entered v1 | Corrected here under "Company details" |
| F8 | The `co-c-det` contingent exception | Stated here under "Company details" |
| F9 | Exclusions in the isolated copy | Listed in full here |
| F10 | Tests that need `.git` | Disclosed here |
| F11 | Incomplete Vitest start in `E\d142-qa\transcript.log` | Disclosed here |
| F12 | Comment at `app/lib/company-identity.ts:6` | Disclosed here, source left untouched |
| F13 | Wikipedia link domain | Corrected here |
| F14 | Changed-files summary | Aligned here |

### Remaining step

The preview on port 8140 is not running. Nothing has been staged, committed or pushed. Commit and push await Chuck's explicit word.

## Preservation

At 16:05, `git diff --exit-code HEAD -- engine data pipeline src public reports package.json package-lock.json` exited 0 with no output, and Git listed no new files under those directories. Closeout gate 10a repeated the check with `.claude` added and also exited 0. No engine, scenario or terrain bytes changed.

After the closeout run, the only file edited for this report was the report itself. At 16:58 the 585 files were hashed again and compared with the closeout manifest. Four differed: this report, plus `docs/IMPLEMENTATION_HISTORY.md`, `docs/Memory.md` and `docs/WO-D133.md`, which were being edited separately. No app, engine, test, script or data file had changed. HEAD remains at D140, `d098592`.
