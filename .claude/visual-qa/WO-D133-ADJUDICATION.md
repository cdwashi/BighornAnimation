# WO-D133 — Independent Acceptance Adjudication

**Adjudicator:** independent, no-prior-context (preserves "no role audits itself").
**Date:** 2026-12-10.  **Repo:** `C:\Users\cdwas\Documents\Programming\BighornAnimation`.
**HEAD:** `0c06f70`.  **Deliverable:** uncommitted working-tree change vs HEAD.
**Overall verdict:** **ACCEPT-WITH-ROUTED-FINDINGS.**  **Confidence:** high.

Everything below was re-run / re-observed independently. Deviations are reported, not reconciled.
Nothing was committed or pushed.

---

## 1. Per-criterion ruling

| Criterion (source) | Ruling | Independently-observed evidence | What I re-ran |
|---|---|---|---|
| **Scope** — payload = only `app/styles.css`, `app/battle-view.tsx`, `app/battle-map.tsx` (+ instrument/doc records) | **ACCEPT** | `git status --porcelain` + `git diff`: tracked app delta is exactly those 3 files; rest is `.claude/visual-qa/*` (instrument), `docs/WO-D133.md` (amended), untracked `docs/WO-D134.md`, `WO-D133-VERIFY.txt`, `WO-D133-DRYRUN-RED.txt`. No engine/`src`/`data`/test bytes. | `git status`, `git diff` |
| **§3(d) byte — LF/no-BOM on 3 app files** | **ACCEPT** | `tr -cd '\r'` = 0 in working tree AND in HEAD & index blobs; first bytes `:ro`/`'us`/`'us` (no `ef bb bf`). The git "LF→CRLF" notice is only `core.autocrlf=true`. | `tr`, `git show HEAD:`, `git show :` |
| **§3(d) byte — scenario hash unchanged** | **ACCEPT** | `git diff --stat -- data/` empty; `git hash-object data/scenarios/little-bighorn-1876/scenario.json` = `6fc4fd51077cceb026123a04ebe13f114dbae142`; scenario not in diff. | `git diff`, `git hash-object` |
| **§3(a) assertion — original 121 intact, green, exit 0** | **ACCEPT** | `npm test` → **Test Files 22 passed; Tests 121 passed (121)**; exit 0. No new tests added (allowed; "≥121 with 121 intact"). | `npm test` (vitest, 358.9 s) |
| **§3(a)/quartet — typecheck** | **ACCEPT** | `tsc --noEmit` exit 0, no output. | `npm run typecheck` |
| **§3(a)/quartet — lint** | **ACCEPT** | `eslint .` exit 0, no findings. | `npm run lint` |
| **§3(a)/quartet — build** | **ACCEPT** | `tsc -p tsconfig.engine.json && tsc -b && prepare-app-assets && next build` → "Compiled successfully", 4/4 static pages, exit 0. | `npm run build` |
| **§2.1 / §3(c)(ii) — roster readout derived, not hard-coded** | **ACCEPT** | `app/battle-view.tsx`: `destroyedUnits` = `(renderState ?? state).units` filtered by `unitMarkerTreatment(unit).terminal`; `combat-ui.ts:73-79` confirms `.terminal === (endState==='DESTROYED')`. `.destroyed-roster` carries `data-destroyed-count`/`data-destroyed-ids`. No literals. | source read, harness roster read |
| **§3(c)(i) — map-tools reachable, not panel, @ 1600×1000 & 1280×800** | **ACCEPT** | Harness `F1a-map-tools-reachable` PASS: Reset view / Falls / Legend = ok at both viewports (`button.contains(elementFromPoint(center))`, not inside `.parameters-panel`). | `node visual-qa.mjs` |
| **§2.1 reverse — panel controls not buried** | **ACCEPT** | Harness `F1b-panel-controls-reachable` PASS: seed, 7 variant checkboxes, reset all hit-testable at both viewports. | `node visual-qa.mjs` |
| **§3(c)(iii) — Legend real-click opens `.map-legend`** | **ACCEPT** | Harness `F1c-legend-reachable` PASS: clickable=true, legendVisible=true (non-forced click). | `node visual-qa.mjs` |
| **§3(c)(ii) — roster renders in all 3 states** | **ACCEPT** | Harness `F2-roster-present` PASS (baseline/mtc/laststand all present). | `node visual-qa.mjs` |
| **§3(c)(ii) — baseline & mtc match headless exactly** | **ACCEPT** | Harness `F2-parity-baseline-mtc` PASS: UI baseline `[co-c,co-e,co-f,co-i,co-l]`(5), mtc `[co-l]`(1). Matches my headless reproduction below. | harness + headless repro |
| **§3(c)(ii) — count falls baseline→mtc (5→1)** | **ACCEPT** | Harness `F2-legibility-count-falls` PASS (5 > 1). | `node visual-qa.mjs` |
| **§3(c)(ii) — three rosters mutually distinct** | **ACCEPT** | Harness `F2-variants-distinct` PASS; corrected harness now also compares last-stand vs mtc. laststand `[co-e,co-f,co-i,co-l,lwm-band]` ≠ baseline ≠ mtc. | `node visual-qa.mjs` |
| **§3(c)(iv) — 0 console errors at load** | **ACCEPT** | Harness `C-zero-load-errors` PASS (error/pageerror at load = 0). | `node visual-qa.mjs` |
| **T3 (optional) — 0 passive-listener warnings on wheel** | **ACCEPT (optional)** | Harness `T3-no-passive-on-wheel` PASS (0). Pre-fix `DRYRUN-RED.txt` showed 6 on the same 6 wheel events → the fix (addEventListener `{passive:false}`) is effective, not vacuous. See Deviation #5 caveat. | `node visual-qa.mjs`, source read |
| **§3(c) last-stand vs headless (REPORTED, not binding → WO-D134)** | **Reported (non-binding), disposition ACCEPTED** | Harness `F2-laststand-vs-headless` = warn: UI `[co-e,co-f,co-i,co-l,lwm-band]`(5) vs headless `[co-d,...]`(6). Headless confirmed below. Ruling in §4. | harness + headless repro |

**Harness overall:** `VISUAL-QA PASS`, exit 0. All binding criteria PASS; the single
`warn` is the documented non-binding last-stand divergence.

---

## 2. Quartet + harness (raw)

- `npm run typecheck` → exit 0.
- `npm run lint` → exit 0.
- `npm test` → 22 files / **121 tests passed**, exit 0 (358.9 s).
- `npm run build` → exit 0 (next build, 4/4 static pages).
- `.claude/visual-qa/visual-qa.mjs` → `VISUAL-QA PASS (HEAD 0c06f70 dirty)`, exit 0; 5 screenshots refreshed.
- No `spawn EPERM` occurred.

## 3. Independent headless reproduction (zero-write)

`node --input-type=module` using `dist/engine/src/index.js` + `TerrainMovementLoader.fromDirectory(
data/terrain/little-bighorn-1876)`, `createSim(scenario,{seed:18760600,...})`, `run(2160)`:

```
[]                           co-c,co-e,co-f,co-i,co-l            (5)
["v-mtc-crossing"]           co-l                                (1)
["v-organized-last-stand"]   co-d,co-e,co-f,co-i,co-l,lwm-band   (6, incl co-d)
```

Confirms the headless reference the harness pins (`EXPECT`) and §2.1. The browser sim's last-stand
roster is genuinely 5 (co-d ALIVE); **the headless 6-incl-co-d is the correct authoritative result**,
so the divergence is real, is a single near-threshold unit (co-d), and the UI readout is faithful to
the UI sim (not a roster bug).

## 4. Ruling on the §3(c) amendment legitimacy

The amendment makes last-stand-vs-headless "reported, not binding" and routes the gap to WO-D134,
keeping baseline+mtc parity and the legibility invariants binding. **This is a legitimate, auditable
disposition — NOT an illegitimate weakening to force green** because:

1. **Faithful readout.** The readout reuses the map's own predicate over the same render state; it
   reports the UI sim's own world. Confirmed in source and corroborated by `docs/WO-D134.md §1`.
2. **Gap pre-exists the payload.** WO-D133 touched no engine/terrain/`data`/test bytes (scope + hash
   checks above), so the browser↔headless divergence is not introduced here.
3. **Surfaced, not hidden.** The harness still COMPUTES and PRINTS the last-stand-vs-headless result
   every run; it is demoted to non-binding, not deleted. Baseline+mtc parity (the two anchors) and the
   F2 legibility goal (count falls, rosters distinct) remain binding and independently PASS.

**On the root cause:** the original amendment over-claimed a "reduced-fidelity core terrain cost
field." I independently refuted that: every shared asset in `public/terrain` vs `data/terrain`
(including `movement-cost-core.f32.gz` and `manifest.json`) is **byte-identical** (`git hash-object`),
`movementCost` exists only for the `core` tier in BOTH (so headless also uses it), and
`fromDirectory` vs `fromUrl→fromDecoded` run identical decode math (`movement-loader.ts:161-345`); the
corrections file (`docs/` vs beside-manifest) is also byte-identical. The corrected §3(c) / harness
comment now state the cause as **UNCONFIRMED**, cite this refutation, and name the open rival (the
worker's `run→save→load({useKeyframes})` round-trip in `app/sim-worker.ts` — an engine save/load
question, not terrain). **I concur with the corrected framing.** WO-D134 §2 correctly carries the
terrain story only as an unconfirmed hypothesis and §3-T1 orders confirm/refute, so the follow-up WO
does not perpetuate the overclaim. **Caveat:** if the open rival proves to be the save/load round-trip,
that is an **engine determinism issue**, not a "fidelity disclaimer," and WO-D134's T2 disclaimer
wording should not pre-commit to terrain.

## 5. Deviations (reported, not reconciled)

- **#1 — the subject's pipeline edited its own grader.** §2.1 says "Do not edit the harness or
  anything under `.claude/` … off-limits to this payload," yet `visual-qa.mjs` was modified (+246) to
  encode the amendment (`DRYRUN-RED.txt` shows the pre-payload harness had BINDING `F2-roster-ids` /
  `F2-roster-count-5-1-6` that the current harness replaced with binding parity + non-binding
  last-stand). This is a genuine "no role audits itself" tension: the instrument that grades the work
  was changed in the same uncommitted blob as the work. **Mitigant:** the changed harness is honest —
  I re-ran it and independently reproduced its headless reference, its binding checks are strictly as
  hard as (parity) or harder than needed, and it still reports the divergence. I did NOT accept the
  harness on faith; the ACCEPT rests on my own re-runs. Still, per-process hygiene the harness edit +
  the amendment should have been a separate, committed instrument change reviewed independently of the
  payload, not folded into the deliverable. Recommend the freeze be committed and the instrument delta
  be landed/reviewed separately.
- **#5 — T3 vacuous-pass risk.** `T3-no-passive-on-wheel` would pass if the wheel listener never
  attached. It does not here: pre-fix the same 6 wheel events produced 6 passive warnings, post-fix 0,
  and the `useEffect` attaches `wheel {passive:false}` on the mounted canvas ref with cleanup. So the
  PASS is credible. **Gap:** the harness asserts only "no warning," not "zoom actually changed," so it
  cannot by itself distinguish a working non-passive handler from a dead one. Minor; T3 is optional.
- **Residual text nit:** the harness `F2-laststand-vs-headless` inline `detail` string still reads
  "known browser core-terrain divergence on co-d" (the corrected cause explanation landed in the
  comment block and docs but not this one output string). Cosmetic; does not affect any ruling.
- **Freeze never committed / "Chuck-approved" unverifiable.** The frozen WO and the dated amendment
  coexist in one uncommitted blob; I cannot verify the approval attribution. Reported.

## 6. Overall

**ACCEPT-WITH-ROUTED-FINDINGS.** The three-file app payload meets §2.1, all binding §3 surfaces
(assertion 121-intact/exit-0, visual all-binding-PASS/exit-0), and §3(d) byte checks, independently
re-run. The §3(c) last-stand divergence is a real, single-unit, pre-existing browser↔headless gap with
a faithful UI readout; routing it to WO-D134 is a legitimate, auditable disposition and the earlier
terrain root-cause overclaim is now corrected to an unconfirmed hypothesis (which my byte-identity
evidence supports). Carry deviations #1 (instrument edited within the payload blob) and #5 (T3
positive-assert gap) forward. **Confidence: high.**
