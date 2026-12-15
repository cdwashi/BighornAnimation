# D141 export and regression verification

**Passed on the corrected isolated export. All four losses headers pin flush with the scrollport, with clean top edges at intermediate and maximum scroll in both viewport sizes. Port 8140 continues to serve the earlier export.**

## Commands and full output

Full command output and exit codes are in `full-output.txt`. All logs and `commands.txt` are under `C:\Users\cdwas\AppData\Local\Temp\D141-verify-f7538e3a`. The numbered logs retain combined stdout and stderr, including warnings. Commands ran sequentially. C denotes `C:\Users\cdwas\Documents\Programming\BighornAnimation`, S denotes `C:\Users\cdwas\AppData\Local\Temp\D141-verify-f7538e3a\snapshot`. The checkout was at `d09859263e1cfad0e79c0a4075564d3de7227be0` with local changes. Node v24.15.0 and npm 11.12.1 ran on Windows.

| Log | In | Command | Exit | Result |
|---|---|---|---:|---|
| 01.log | C | `npm.cmd run typecheck` | 0 | Passed |
| 02.log | C | `npm.cmd run lint` | 0 | Passed |
| 03.log | C | `npm.cmd run build` | 1 | EBUSY removing the active preview directory `out` after 4/4 pages |
| 04.log | C | `node scripts/d141-visual.mjs` | 1 | Invalid stale export. 0/2 completed, both missing split spans in inspectPanel |
| 05.log | C | `node --check scripts/d141-visual.mjs` | 0 | Passed |
| 06.log | C | `node node_modules/eslint/bin/eslint.js scripts/d141-visual.mjs` | 0 | Passed |
| 07.log | S | `npm.cmd run typecheck` | 0 | Passed |
| 08.log | S | `npm.cmd run lint` | 0 | Passed |
| 09.log | S | `npm.cmd run build` | 0 | 4/4 static pages. D139 checked 50/50 saved rows offline, zero mismatches |
| 10.log | S | `node scripts/d141-visual.mjs` | 0 | 2/2 sizes, 25 groups each. Superseded by pixel checks |
| 11.log | C | `npm.cmd test` | 0 | 202/202 in 28/28 files, 402.82 s |
| 12.log | S | `node --check scripts/d141-visual.mjs` | 0 | Passed |
| 13.log | S | `node node_modules/eslint/bin/eslint.js scripts/d141-visual.mjs` | 0 | Passed |
| 14.log | S | `node scripts/d141-visual.mjs` | 1 | 1/2 completed. Compact scouts behind parameters. Large passed 26 groups |
| 15.log | S | `node scripts/d140-visual.mjs` | 0 | 2/2 sizes, 76 groups and 94 focus stops |
| 16.log | S | `node scripts/d139-visual.mjs --existing` | 0 | 8/8 binding checks and 1 optional pass, 1 informational warning |
| 17.log | S | `node scripts/d139-visual.mjs --card` | 0 | 8/8 cases |
| 18.log | S | `node --check scripts/d141-visual.mjs` | 0 | Passed |
| 19.log | S | `node node_modules/eslint/bin/eslint.js scripts/d141-visual.mjs` | 0 | Passed |
| 20.log | S | `node scripts/d141-visual.mjs` | 0 | 2/2 sizes, 28 + 26 groups |
| 21.log | C | Protected diff as in 23 | 0 | Empty output. The PowerShell command recorder then misparsed the exclusions. Repeated in 23 |
| 22.log | C | `git diff --check` | 0 | Seven LF to CRLF notices only |
| 23.log | C | `git diff --exit-code d098592 -- engine data pipeline src reports public .claude scripts tests docs app package.json package-lock.json ":(exclude)docs/V2-BACKLOG.md" ":(exclude)app/battle-map.tsx" ":(exclude)app/battle-view.tsx" ":(exclude)app/lib/combat-ui.ts" ":(exclude)app/lib/legend-data.ts" ":(exclude)app/lib/pov-controls.ts" ":(exclude)app/styles.css"` | 0 | Empty output |

Vitest ran unfiltered with no operator exclusions, failures or skips. The package script excludes generated `**/dist/**`. No browser cases were filtered. The two failed attempts stopped early as recorded above. The complete final runs skipped no cases. The 1280 run exercised two additional checks for map pan and reset because a panel covered the target there. Log 21 was repeated because the command recorder failed after Git exited. `full-output.txt` contains 22 captured commands including the successful repeat.

## Export provenance

The 03 failure left the previous export serving on port 8140. `curl.exe -sS -o NUL -w '%{http_code}' http://127.0.0.1:8140/` returned 200, exit 0. All 32 files returned 200 with matching lengths (9,300,340 bytes total, `preview-files.csv` and `preview-http.txt`). Its index SHA-256 was `528d15bca12a47ddf5110353ee2a8b3173cd1c033b14e03596f55123324f66c6`. The failed 04 run against this older output is excluded from the verdict. The two failure images and trace are in `%TEMP%\d141-xF72ar`.

The independent S build used byte copies of all tracked and nonignored untracked files including both D141 test files, plus terrain contours and movement costs. All 561 SHA-256 values were compared at copy time and saved in `manifest.json`. Only dependency directories were junctions. No prior `out`, `.next`, `dist` or Git directory was copied into S. The snapshot included the sticky header correction to `top: 0`. Fresh index SHA-256 was `bcbef3fd200f01436925ae46e4e012ba9804c1f07cd8ac9f3b8355ffb6e4627e`. Exported and checkout D139 JSON matched the build payload SHA-256 `d6ccb91595d91d408cd37b416ff99dc6c191fa9ff14bbc6484059c634334ad69`.

## D141 evidence

The first isolated run wrote 36 app PNGs and `results.json` in `%TEMP%\d141-p7rEeN`. It revealed a gap in checking visibility. The scouts' center at (1066.21, 625.13) in the 1280×800 split view is inside the belief clip and under the expanded losses panel. The revised check also verifies the unobstructed marker center and samples the gold ring in the screenshot after collapsing losses and turning the viewshed off.

| Seed 18760600, both sizes | Tick | Total | 7th Cavalry killed / wounded | Coalition killed / wounded | Unit rows |
|---|---:|---:|---:|---:|---:|
| Initial | 1520 | 49 | 32 / 2 | 4 / 11 | 7 |
| Opening and first step | 0, 1 | 0 | 0 / 0 | 0 / 0 | 0 |
| End and reset | 2160 | 441 | 215 / 27 | 50 / 149 | 17 |
| C Company split | 2160 | 396 | 235 / 11 | 37 / 113 | 19 |
| Organized last stand | 2160 | 549 | 265 / 18 | 79 / 187 | 17 |

The final browser run saved 41 app screenshots and `results.json` in `%TEMP%\d141-Okp3eu`. There were no worker or page errors. At both sizes, the driver compared seven sets of displayed losses with the actual worker states, including all ordered unit rows and side totals. The three seeks matched request IDs 1, 2 and 3 on run 1. The variant, reset and last stand used runs 2, 3 and 4. Each populated frame followed the matching reply. While each new ready message was held, the old rows, markers, halo and overlay were absent and the time control was disabled.

**Visibility and placement.** Reality drew 33 markers on baseline and 34 for C Company split. At opening the cavalry belief view drew 16 and hid 17. Gall's view drew 17 and hid 16. No ghost markers occurred in these sampled browser frames. The driver matched shape, color and visibility to worker state and checked the two concentric strokes at the displayed marker, including the fanned opening position, with every stroke assigned to its expected clip. Reno's hover returned Company A. No ring appeared without an observer or on Custer's destroyed Company F at 21:00.

**Compact layout limitation.** Closing losses expands the parameters panel over the scouts at 1280×800. Run 14 failed on that obstruction (`%TEMP%\d141-Q6FQEi\1280-failure.png` and `results.json`). The final driver records the obstruction in `1280-parameters-over-scouts.png`, then drags the map 300 px left and checks the displacement and reset. With viewshed off, visible gold pixels within 1 px of the expected 13.5 px ring radius numbered 57 around the scouts and 20 around Reno at compact size. At 1600×1000 they numbered 63 and 33 with no pan. See `*-visible-belief.png` and `*-visible-reality.png`. The overlay can still obscure an unpanned marker.

**Scrolling and reachability.** Baseline and last stand each passed 24/24 hit tests with losses open and again with losses closed at each size. Open panels had 16 px clearance. Parameter scrollTop reached 296 px at 1280 and 210 px at 1600, returning to 0 in the closed check. Maximum losses scroll was 132 / 32 px for baseline and last stand and 176 / 76 px for C Company split. No horizontal overflow, placeholder or cell hit failures occurred. Keyboard focus reached the losses body. Headers stayed within bounds at maximum scroll. At compact size a strip of row text shows in the 8 px padding above the sticky header in `1280-baseline-controls-open.png`. The panels themselves do not overlap.

## Regression evidence

- D140 wrote `%TEMP%\d140-nf14FP\results.json` and 34 app PNGs. Both sizes passed 38 groups and 47 focus stops each. Page and worker errors were empty.
- D139 existing wrote `%TEMP%\d139-Bz28oo\driver.json` and `.claude\visual-qa\visual-qa.result.json` with 5 PNGs in its `shots` subdirectory. Ten criteria ran. Baseline at 21:00 had five destroyed (`co-c,co-e,co-f,co-i,co-l`) and MTC had one (`co-l`).
- **D134 informational warning** at seed 18760600 and 21:00. Organized last stand showed five destroyed browser units (`co-e,co-f,co-i,co-l,lwm-band`). The stored headless list also contains `co-d`, for six. Cause unconfirmed. This run did not launch a new D134 headless comparison.
- D139 card wrote `%TEMP%\d139-BnAdhY\driver.json` and 73 app PNGs. Desktop, compact, phone, narrow, 200% zoom equivalent, missing, malformed and wrong-digest cases passed with zero unexpected console entries or errors. Compact baseline and last stand each had 14/14 reachable controls at scrollTop 0 with 638 px client and scroll heights.

Both D139 modes used the original checkout for Git revision metadata only, with `GIT_DIR` pointing to C's `.git`, `GIT_WORK_TREE` set to S, `GIT_INDEX_FILE` pointing to the temporary `git-index` copy and `GIT_OPTIONAL_LOCKS=0`. The wrapper copied the unchanged grader to TEMP and served S's export.

## Scope of the earlier verification

Only `scripts/d141-visual.mjs` and this report were edited for verification. Driver changes added header and open-panel checks, complete stroke accounting and composited pixel checks with normal map controls. No sleeps or relaxed assertions. The snapshot's driver alone was refreshed between runs. The final copy and the checkout both hashed to `adee97f093998e062d516c0102cb8525bea9bba2620facc06babc978987bdc69`. The remaining 560 inputs matched the original manifest. No app, engine, data, legacy grader or backlog edits by this worker. No commit or push.

## Final scroll correction

### Commands and full output

Both correction builds and browser runs used S above. Both targeted ESLint runs and the whitespace check used C. All exited 0. Both builds produced the following output, including their offline D139 asset check.

```text
npm.cmd run build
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
┌ ○ /                                    92 kB           179 kB
└ ○ /_not-found                          871 B          88.3 kB
+ First Load JS shared by all            87.4 kB
  ├ chunks/390-a75a98d796a515e7.js       31.8 kB
  ├ chunks/815d66c1-ad5168a37bf7ff6d.js  53.6 kB
  └ other shared chunks (total)          1.91 kB


○  (Static)  prerendered as static content
```

The first correction moved the 8 px top padding from the scrollport to the side totals. The browser geometry checks passed. Inspection of its compact intermediate screenshot still found a one-pixel strip of row lettering along the collapsed table border.

```text
node scripts/d141-visual.mjs
Evidence C:\Users\cdwas\AppData\Local\Temp\d141-jEAos9
PASS 1280 800 28 check groups
PASS 1600 1000 26 check groups
```

The final correction also uses separate table borders with zero spacing. The browser driver now verifies the first three pixel rows across the entire pinned split-table header at intermediate and maximum scroll.

```text
node scripts/d141-visual.mjs
Evidence C:\Users\cdwas\AppData\Local\Temp\d141-lFowdJ
PASS 1280 800 28 check groups
PASS 1600 1000 26 check groups
```

`npx.cmd eslint scripts/d141-visual.mjs` produced empty output on both runs. `git diff --check` produced the following line-ending notices.

```text
warning: in the working copy of 'app/battle-map.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/battle-view.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/lib/combat-ui.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/lib/legend-data.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/lib/pov-controls.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'app/styles.css', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'docs/V2-BACKLOG.md', LF will be replaced by CRLF the next time Git touches it
```

Each D141 run completed 2/2 viewport sizes and 54/54 groups (28 compact, 26 large), with zero cases skipped or filtered. Earlier Vitest, D139 browser and D140 results above are from the previous verification.

### Header measurements and screenshots

All 561 snapshot inputs matched the checkout before editing and after syncing the final CSS and driver. Final SHA-256 values were `d873f1d6d0f05d3d4b06c7bd8a762200e0857d72ebc52dc66f2eca6e844230b8` for the CSS, `62e8005a00628d09fffe23df06ec8cc241c2b0d012bc5f945c77c143ac17522e` for the driver and `2c0249f12b295c373d25b8006647d9e0246753a9d5e7cbc436262730dfc34097` for the isolated export's index.

| Viewport | Table at 21:00 | Scroll positions, px | Header offsets from inner scrollport, px |
|---|---|---|---|
| 1280×800 | Baseline, reset, last stand | 0 / 96 / 132 | 60 / 0 / 0 |
| 1280×800 | C Company split | 0 / 118 / 176 | 60 / 0 / 0 |
| 1600×1000 | Baseline, reset, last stand | 0 / 16 / 32 | 60 / 44 / 28 |
| 1600×1000 | C Company split | 0 / 68 / 76 | 60 / 0 / 0 |

The totals begin 8 px below the scrollport edge at rest. All four headers matched the expected positions and received their top-edge hit at all three stops in seven snapshots per viewport. The large baseline exhausts its scroll range while the totals are still visible. The split table reaches the sticky threshold at both sizes. Its four pinned screenshots passed the pixel check. Page and worker error lists were empty.

The final run saved 45 app-only PNGs and [results.json](<C:/Users/cdwas/AppData/Local/Temp/d141-lFowdJ/results.json>). Visually inspected screenshots:

| Viewport | Baseline at maximum | Split at initial | Split at intermediate | Split at maximum |
|---|---|---|---|---|
| 1280 | [1280-baseline-controls-open.png](<C:/Users/cdwas/AppData/Local/Temp/d141-lFowdJ/1280-baseline-controls-open.png>) | [1280-company-split.png](<C:/Users/cdwas/AppData/Local/Temp/d141-lFowdJ/1280-company-split.png>) | [1280-company-split-intermediate.png](<C:/Users/cdwas/AppData/Local/Temp/d141-lFowdJ/1280-company-split-intermediate.png>) | [1280-company-split-maximum.png](<C:/Users/cdwas/AppData/Local/Temp/d141-lFowdJ/1280-company-split-maximum.png>) |
| 1600 | [1600-baseline-controls-open.png](<C:/Users/cdwas/AppData/Local/Temp/d141-lFowdJ/1600-baseline-controls-open.png>) | [1600-company-split.png](<C:/Users/cdwas/AppData/Local/Temp/d141-lFowdJ/1600-company-split.png>) | [1600-company-split-intermediate.png](<C:/Users/cdwas/AppData/Local/Temp/d141-lFowdJ/1600-company-split-intermediate.png>) | [1600-company-split-maximum.png](<C:/Users/cdwas/AppData/Local/Temp/d141-lFowdJ/1600-company-split-maximum.png>) |

This correction changed `app/styles.css`, `scripts/d141-visual.mjs`, and this report. Both exports were built in S. Port 8140 and its export were untouched. No commit or push.
