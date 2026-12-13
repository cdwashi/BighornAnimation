# D139 accuracy report card verification

WO-D138 §5 · 2026-12-13 · Local integration at `04bbea4356a6e277c4938c4ec3169fdaf9e42828` with uncommitted D139 changes, Node `v24.15.0`. Independent card adjudication is separate. Calibration remains unmet and O5 remains open. This record grants no tolerance change or release approval.

The corrected working copy used the following SHA-256 values. The initial export still held `e01f1d25…` before the build. Only the fresh export was used for the browser results in this section.

| Artifact | SHA-256 |
|---|---|
| Input digest | `3893841a9a9cc154e510a58a850e5bfb8b63a89d70d359af679ecfed3bf691ed` |
| Payload from both corrected generations, public JSON and fresh export | `d6ccb91595d91d408cd37b416ff99dc6c191fa9ff14bbc6484059c634334ad69` |
| Bundled pin file | `6c7377065c15bd69c4f4f9bd79165702320c8bc03490afe8c15e45e26b308451` |

Full local stdout and stderr are in `C:\Users\cdwas\AppData\Local\Temp\d139-final-1797188685168`. See `commands.txt` for the exact commands and exit codes, including the inline SHA-256 and text checks. Each numbered command has matching `.stdout.log` and `.stderr.log` files. Commands ran sequentially from `C:\Users\cdwas\Documents\Programming\BighornAnimation`.

## A · Local assertions

`npm.cmd test` exited 0. Vitest 4.1.10 passed **178/178 tests in 24/24 files**, with 0 failed, 0 skipped and 0 filtered by the operator. The package runs `vitest run --fileParallelism=false --exclude "**/dist/**"` to exclude build output. All 121 original tests in 22 files were retained. The additional 57 comprise 45 accuracy and 12 portability cases. The summary reports totals, and the breakdown follows the registered cases.

Coverage includes the 46 included baseline items, gate and composite summaries, reordered and malformed archives, the index-25 median, C5 separation, selection changes, stale requests, LF and CRLF text, Brotli-only inputs, a temporary Git checkout with `core.autocrlf=true`, and rejection of text, binary and pinned-artifact mutations.

**Local checkout limitation.** The raw `movement-cost-core.f32` exists here. Only its compressed forms are tracked. The portability test copies the raw grid into some fixtures. The criteria and D112 archive are LF here and the accuracy tests hash their raw text. The review identified missing-raw-grid and CRLF fixture failures for separate correction. This run does not establish that the full suite passes on a fresh clone or a CRLF checkout. The two test-file hashes at execution were `f18360fcc633962a63f9bc34f5df4cb0ae277efd121321ed99817d3eb0dc4df1` (accuracy) and `eb3c982879a5ca5f788eb39281a8e4bfa2b30c73ba140566685cbca94e1eda00` (portability).

## B · Process and campaign

The **prior portability worker** reported the following corrected results. Both 50-seed generations used the full input and payload digests above and produced identical bytes. No generation was repeated during this integration.

| Prior command | Exit | Result |
|---|---:|---|
| `.\node_modules\.bin\tsc.cmd -p tsconfig.engine.json` | 0 | Fresh engine compilation |
| `node scripts/d139-accuracy.mjs --write` | 0 | 50/50 matched D112 |
| `node scripts/d139-accuracy.mjs --check` | 0 | Offline check passed |
| `node scripts/d139-accuracy.mjs --verify` | 0 | Independent replay, 50/50 matched D112 and exact payload |

There were no seed mismatches, skipped seeds or filtered seeds. The current build also checked all 50 saved rows offline, with zero mismatches. For Little Bighorn stream `68325eff`, default parameters, no variants, tick 2160, the selected baseline is 18760600. C1, C2 and C3 failed in all 50 runs, C4 passed in all 50 using a shared exam, and 0/50 passed all four. Five wing companies were destroyed in 27/50. F4 requires D alive as well and held in 25/50. Seeds 18760617 and 18760637 lost D too. C5 has limited headless evidence and no 50-run result.

### Local verification commands

| Log | Command | Exit |
|---|---|---:|
| 01-head | `git rev-parse --short HEAD` | 0 |
| 02-node | `node --version` | 0 |
| 04-typecheck | `npm.cmd run typecheck` | 0 |
| 05-lint | `npm.cmd run lint` | 0 |
| 06-build | `npm.cmd run build` | 0 |
| 07-export | `node -e` SHA-256 comparison of both JSON files against the pin | 0 |
| 08-test | `npm.cmd test` | 0 |
| 09-existing | `node scripts/d139-visual.mjs --existing` | 0 |
| 10-card | `node scripts/d139-visual.mjs --card` | 0 |

All four npm commands completed, with 0 failures, skips or added filters. The Git and text checks are recorded below.

## C · Browser evidence on the corrected export

### Existing grader

`node scripts/d139-visual.mjs --existing` exited 0. All 10 checks ran, with 8/8 binding passes and 1 pass plus 1 warning on the two informational checks. There were 0 binding failures, skips or filters and no console messages, load errors or passive wheel warnings. The copied grader emitted a Git diagnostic on stderr because the isolated root lacks Git metadata. Its HEAD is unknown. The driver recorded the real checkout in `checkout.txt` and `driver.json`.

Baseline and MTC showed 5 and 1 destroyed at 21:00. **D134 was the only warning.** On 18760600 with `v-organized-last-stand`, the browser showed 5 (`co-e`, `co-f`, `co-i`, `co-l`, `lwm-band`). The recorded direct and save/load headless rosters had 6, adding `co-d`. Cause unknown. This remains a v1 disclosure with parity deferred to v2. This check used the recorded comparison and did not rerun direct or save/load simulations.

Evidence root `C:\Users\cdwas\AppData\Local\Temp\d139-zz1mbL` contains `driver.log`, `driver.json`, `.claude/visual-qa/visual-qa.result.json` and five screenshots in `.claude/visual-qa/shots/` covering load, baseline, MTC, organized last stand and 18760625.

### Accuracy card

`node scripts/d139-visual.mjs --card` exited 0. **8/8 cases passed**, 0 failed, 0 skipped and 0 filtered. These included 1600×1000, 1280×800, 390×844, 320×568, a 200% zoom equivalent (640×400 CSS pixels at scale 2), missing, malformed and wrong-digest responses. The zoom case used an equivalent viewport and pixel density. There were no unexpected browser errors, console entries or passive wheel warnings.

- Each of the five layout cases checked all 50 rows in exact order and 46 baseline articles with their own source disclosures (10/9/13/14). The driver checked playback identity, 18760625, MTC, last stand, a permitted pair, reset, timeline movement and reopening. No report was requested before opening. All three injected faults hid scores, allowed Retry and recovered with usable playback. The 404 console message is recorded separately as intentional.
- The title took focus on open. Tab and Shift+Tab stayed inside and wrapped in order. Escape and Close returned focus to the opener. Ten keyboard traversals logged 107 observations including initial focus and wrap checks. Minimum outline contrast was 7.75:1. Touch opening and closing, inert background and suppression of map input passed. There were 35 layout snapshots with 0 issues and minimum text contrast 6.41:1. The 320 px screenshots show an accessible Close control and wrapping of source text and hashes.
- All 17 panel states had `scrollTop = 0` with 238/238 center hits. Each state covered the nine original controls, opener, three map tools and roster note. Legend opened and closed. Baseline and last stand at 21:00 both measured 652/652 px client/scroll height at 1600×1000 and 638/638 px at 1280×800, unchanged after closing. Last stand included `lwm-band`.

Evidence root `C:\Users\cdwas\AppData\Local\Temp\d139-d9qR7p` contains `driver.log`, `driver.json` with bounding boxes and per-stop contrast, and 73 PNG files. Examples include `1600-initial-top.png`, `1280-stand-closed.png`, `phone-runs.png`, `narrow-C4.png`, `narrow-hashes.png`, `zoom-equivalent-200-top.png` and `wrong-digest-error.png`.

## Protected files and byte hygiene

The initial Git comparison to HEAD was clean on the protected paths. The pre-existing working copies of `docs/IMPLEMENTATION_HISTORY.md`, `docs/Memory.md` and `docs/WO-D134.md` differed from HEAD. The TEMP manifests `before.sha256` and `after.sha256` cover 134 files including the original tests, engine, data, historical reports, grader, server, those three documents and D139 inputs. `pretest.sha256` and `posttest.sha256` separately cover the portability test and `.gitattributes` from before Vitest. All 136 comparisons matched.

| Current check | Exit |
|---|---:|
| `git diff --check` | 0 |
| `git diff --cached --check` | 0 |
| `git diff --exit-code HEAD -- engine src data docs/o4-corrections-data.json reports .claude/visual-qa/visual-qa.mjs` before and after | 0 |
| WO-D138 §4 UTF-8/LF byte check plus `.gitattributes` and `tests/d139-portability.test.ts` | 0 |

All 13 files including this report passed strict UTF-8, no BOM, LF only, final newline and no trailing spaces or tabs. Git’s line-ending advisories concern future conversions. No pre-implementation dry run was performed during this verification. No protected files were edited and no project commit or push was made.

---

<details>
<summary>Historical appendix · superseded e01f1d25 integration and recovery, preserved verbatim</summary>

# D139 preliminary integration report

WO-D138 §5 · recovered 2026-12-13 · **Acceptance pending**

The interrupted run used Node v24.15.0 at `04bbea4356a6e277c4938c4ec3169fdaf9e42828` with local D139 changes. The commit identifies the base. The recovered `before.sha256` identifies working files at the time of the run. The exported report covers stream `68325eff`, default parameters, no variants, through tick 2160.

## A · Assertions

The 07-test log ends with the Vitest invocation. It contains no file or assertion results. Tests run, passed, failed, skipped and filtered are all unknown. The logged command excludes `**/dist/**`. There is no evidence of a test-name filter. The original 121 tests in 22 files remain a requirement. There is no completed suite result here.

The saved test file includes the separate C5 label assertion, a check for exactly C1–C4 on each run and a rejection case for adding C5. Its SHA-256 matched the pre-run manifest during recovery. This is source inspection only. C5 has limited headless evidence and no 50-run result.

## B · Process and campaign

Three of four quartet exits are documented as 0. Typecheck, lint and build finished. The suite exit and cause of interruption are unknown. Recovery used the existing export without compiling, rebuilding, regenerating or rerunning Vitest.

| Earlier step reported by the prior worker | Reported exit | Coverage |
|---|---:|---|
| `.\node_modules\.bin\tsc.cmd -p tsconfig.engine.json` | 0 | Engine compilation |
| `node scripts/d139-accuracy.mjs --write` | 0 | 50/50 replay comparisons, 0 mismatches, payload `e01f1d25…` |
| `node scripts/d139-accuracy.mjs --check` | 0 | Offline check |
| `node scripts/d139-accuracy.mjs --verify` | 0 | 50/50 replay comparisons, 0 mismatches, payload `e01f1d25…` |

The recovery directory contains no separate compiler, write or verify transcripts. The earlier worker reported matching hashes for both generations. The full digest below comes from the saved payload and offline log. The offline checks during integration and build checked the same 50 saved rows.

| Provisional artifact | SHA-256 |
|---|---|
| Input digest | `7b4bc8287c98c2c053ebf6bb56aa877867d415cc1ba36c2a30f8fceecd73c44a` |
| Payload in the manifest, offline checks and export | `e01f1d25d43be34753975194e3e6af32a58839929438e5a477f392cf961e6f9d` |
| Pin file in the manifest | `891aa30c835b50b998d3a43e8a2577ecd7ffde47a1678310379727f8ba7d1a4c` |

**Provisional across checkouts.** The initial generator hashed working-tree bytes. Git reports LF in the index for four provenance inputs under `engine/src/`. The working copy has mixed endings in `combat-config.ts`, `movement.ts` and `orders.ts`, and CRLF in `combat.ts`. Recheck clean-checkout reproducibility and mutation rejection after the provenance correction. Keep the generated bytes under exact comparison.

At the recovery comparison all 131 entries in `before.sha256` matched, including the grader, server, original tests, D139 test and working copies of `docs/IMPLEMENTATION_HISTORY.md`, `docs/Memory.md` and `docs/WO-D134.md`. Those three docs already differed from HEAD. The protected-path Git comparison exited 0. These observations apply to this snapshot only.

### Campaign and historical differences

The selected seed is 18760600. Across 50 runs the logged pass counts were C1 0, C2 0, C3 0, C4 50, and all four together 0. Five wing companies were destroyed in 27 runs. F4 also requires D alive and passed in 25. Calibration remains unmet. These counts describe the simulation.

Comparing the exported component scores and composite with D112 by seed found 0 mismatching rows of 50. A separate comparison summed A, G and M killed in `.claude/us268-m-flip.json` by seed against D112 `renoKilled`. The probe models the D127 change from 268/52 to 253/52. Nine totals differ and 41 match. The probe supplies the breakdown below. It is separate from D139 production inputs and the score comparison.

| Seed | D112 | A | G | M | Probe total | Change |
|---|---:|---:|---:|---:|---:|---:|
| 18760603 | 35 | 9 | 8 | 16 | 33 | −2 |
| 18760608 | 25 | 7 | 4 | 13 | 24 | −1 |
| 18760611 | 21 | 5 | 3 | 12 | 20 | −1 |
| 18760621 | 30 | 2 | 4 | 23 | 29 | −1 |
| 18760629 | 21 | 4 | 5 | 11 | 20 | −1 |
| 18760632 | 27 | 7 | 6 | 13 | 26 | −1 |
| 18760644 | 27 | 3 | 2 | 21 | 26 | −1 |
| 18760645 | 48 | 7 | 9 | 31 | 47 | −1 |
| 18760649 | 28 | 6 | 5 | 16 | 27 | −1 |

## C · Browser recovery

`node scripts/d139-visual.mjs --existing` exited 0 on the existing export. Before launch, the driver SHA-256 matched the initial manifest (`b3b61a8c224732517621864881b64fa7939548ac523bf725692f78c0ffe0c0e2`) and `out/accuracy/d139.json` matched the provisional payload digest.

All 8 binding checks passed. The two informational checks produced one pass and one warning. All 10 ran, with 0 skipped and 0 filtered. The grader reported zero console messages, load errors and passive wheel warnings. Baseline and MTC showed 5 and 1 destroyed respectively. At 21:00 organized last stand showed 5 in the browser against the recorded headless 6. Only `co-d` differed. The cause remains unknown. D134 treats this as a disclosure for v1. Browser parity remains deferred to v2.

The copied grader's Git lookup emitted a diagnostic and reported HEAD unknown because the temporary root lacks Git metadata. The driver recorded the checkout revision separately in `checkout.txt` and `driver.json`.

Evidence is in `%TEMP%\d139-oJbNyu` under `driver.log`, `driver.json` and `.claude/visual-qa/visual-qa.result.json`. The five files in `.claude/visual-qa/shots/` are

- `01-baseline-load.png`
- `02-baseline-2100.png`
- `03-mtc-crossing-2100.png`
- `04-organized-last-stand-2100.png`
- `05-seed-18760625-2100.png`

`node scripts/d139-visual.mjs --card` was not run. There are no card keyboard, focus, contrast, touch, zoom, layout, data integrity or failure-recovery findings from this run. No pre-implementation browser result was recovered here.

## Recovered transcripts

The original files are in `%TEMP%\d139-integration-1797134146491`. The following commands and exits come from `commands.txt`. All seven stderr files are empty. Output is presented with LF and trailing spaces removed. The last block preserves the entire available 07-test stdout. Its outer command and exit were absent from the ledger.

```text
$ git rev-parse --short HEAD
04bbea4
[exit 0]

$ node --version
v24.15.0
[exit 0]

$ node scripts/d139-accuracy.mjs --check
D139 --check PASS: 50/50 D112 saved rows checked offline, 0 mismatches
gate passes C1=0 C2=0 C3=0 C4=50 together=0; five destroyed=27 F4=25; selected=18760600
inputDigest=7b4bc8287c98c2c053ebf6bb56aa877867d415cc1ba36c2a30f8fceecd73c44a
payloadSha256=e01f1d25d43be34753975194e3e6af32a58839929438e5a477f392cf961e6f9d
[exit 0]

$ npm.cmd run typecheck

> bighorn-animation@0.1.0 typecheck
> tsc --noEmit

[exit 0]

$ npm.cmd run lint

> bighorn-animation@0.1.0 lint
> eslint .

[exit 0]

$ npm.cmd run build

> bighorn-animation@0.1.0 build
> tsc -p tsconfig.engine.json && tsc -b && node scripts/prepare-app-assets.mjs && next build

D139 --check PASS: 50/50 D112 saved rows checked offline, 0 mismatches
gate passes C1=0 C2=0 C3=0 C4=50 together=0; five destroyed=27 F4=25; selected=18760600
inputDigest=7b4bc8287c98c2c053ebf6bb56aa877867d415cc1ba36c2a30f8fceecd73c44a
payloadSha256=e01f1d25d43be34753975194e3e6af32a58839929438e5a477f392cf961e6f9d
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
┌ ○ /                                    90.5 kB         178 kB
└ ○ /_not-found                          873 B          88.3 kB
+ First Load JS shared by all            87.4 kB
  ├ chunks/117-e5b45da0e1ed7add.js       31.8 kB
  ├ chunks/fd9d1056-b925f4f8f8cbb8e7.js  53.6 kB
  └ other shared chunks (total)          1.92 kB


○  (Static)  prerendered as static content

[exit 0]

[07-test.stdout.log]

> bighorn-animation@0.1.0 test
> vitest run --fileParallelism=false --exclude "**/dist/**"

```

### Recovery browser transcript

```text
$ node scripts/d139-visual.mjs --existing
{
  revision: '04bbea4356a6e277c4938c4ec3169fdaf9e42828',
  mode: '--existing',
  temp: 'C:\\Users\\cdwas\\AppData\\Local\\Temp\\d139-oJbNyu'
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
Evidence: C:\Users\cdwas\AppData\Local\Temp\d139-oJbNyu
[exit 0]
```

### Recovery comparisons

The following read-only commands ran from the repository root. The difference rows appear in the table above.

```powershell
node -e "const d=require('./reports/d112-campaign-results.json').rows,m=require('./.claude/us268-m-flip.json').perSeed,r=require('./out/accuracy/d139.json').runs; let n=0,s=0; for(const a of d){const b=m.find(x=>x.seed===a.seed),c=r.find(x=>x.seed===a.seed),v=['co-a','co-g','co-m'].map(id=>b.perUnit[id].killed),t=v.reduce((x,y)=>x+y,0);if(a.renoKilled!==t){console.log(a.seed,a.renoKilled,...v,t,t-a.renoKilled);n++}if(c.composite!==a.composite||c.components.some(k=>k.score!==a.components[k.id]))s++} console.log('D112 rows',d.length,'Reno differences',n,'export score mismatches',s)"
$rows=Get-Content "$env:TEMP\d139-integration-1797134146491\before.sha256"
$changed=@(foreach($row in $rows){$hash,$path=$row -split '  ',2; if((Get-FileHash -LiteralPath $path).Hash -ne $hash){$path}})
"Manifest $($rows.Count), differences $($changed.Count)"
$changed
git diff --check
git diff --cached --check
git diff --exit-code HEAD -- engine src data docs/o4-corrections-data.json reports .claude/visual-qa/visual-qa.mjs
```

The score comparison completed with 50 rows and 0 score mismatches. The file comparison found 0 differences in 131 paths. All three Git checks exited 0. Git warned of future LF to CRLF conversion for the two tracked app files, three documentation files and asset preparation script.

## Remaining acceptance work

After the corrections, record both fresh generations, exact artifact hashes, mutation and clean-checkout results, all four process exits and complete suite counts. Run both browser modes against the new build, including every item and seed row, keyboard operation and focus contrast. Repeat the protected-file, whitespace and full byte checks. Independent card adjudication remains open. This report makes no release decision, tolerance change or O5 ruling.

</details>

## Supplemental verification of the clean-checkout fixtures

The two D139 test files passed on fresh LF and CRLF checkouts after the fixture corrections. This resolves the fixture limitation recorded in section A for those 57 tests. Section A records the full 178-test run on the earlier local working copy.

| Working directory | Exact command | Exit | Result | Full stdout and stderr |
|---|---|---:|---|---|
| LF | `npm.cmd test -- tests/d139-accuracy.test.ts tests/d139-portability.test.ts` | 0 | 2/2 files, 57/57 passed | `lf-test.log` |
| CRLF | `npm.cmd test -- tests/d139-accuracy.test.ts tests/d139-portability.test.ts` | 0 | 2/2 files, 57/57 passed | `crlf-test.log` |
| LF | `npm.cmd run typecheck` | 0 | TypeScript completed | `typecheck.log` |
| LF | `.\node_modules\.bin\eslint.cmd tests/d139-accuracy.test.ts tests/d139-portability.test.ts` | 0 | ESLint emitted no diagnostics | `eslint.log` |

The absolute log directory is `C:\Users\cdwas\AppData\Local\Temp\d139-clean-fixtures-djp6r_ba`, with working directories `lf` and `crlf` beneath it. Each Vitest run included all 45 accuracy cases and all 12 portability cases, with 0 failed, 0 skipped and 0 name-filtered. The file arguments excluded the other 22 test files (121 tests in the recorded full suite).

Both disposable indexes represented Git tree `8ddbd989b25a774b1b24ab6cb3a942fc87be5131` at verification, including the uncommitted D139 inputs and revised tests. Git materialized both working directories with `checkout-index --all`, using `core.autocrlf=false` for LF and `true` for CRLF. Each used the existing dependency installation through a `node_modules` junction. The source index SHA-256 was `8e83c95911353ff045b7a541ee0c081eba51712e3c797020cf078c791b7b66f8` before and after verification.

Byte counts confirmed that all 3 line endings in `.gitattributes`, all 46 in the criteria and all 8,740 in the D112 archive followed the selected checkout mode. The tests independently normalize only CRLF when hashing the criteria and archive. Both checkouts contained the tracked Brotli and gzip movement grid, and the ignored raw grid was absent before and after testing. Fixtures that exercise raw terrain now decode the Brotli bytes when the raw file is absent. The mutation cases for text, binary and generated bytes passed in both modes.

Both checkouts retained exact LF bytes for the payload (SHA-256 `d6ccb91595d91d408cd37b416ff99dc6c191fa9ff14bbc6484059c634334ad69`) and pin (`6c7377065c15bd69c4f4f9bd79165702320c8bc03490afe8c15e45e26b308451`). Full checkout commands, EOL measurements and hashes are in `lf-checkout-final.log` and `crlf-checkout-final.log` in the log directory. `postcheck.log` records the matching tree IDs, final index digest and raw-grid absence.
