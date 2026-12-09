# RESUME AUDIT — 2026-12-09 (BighornAnimation, after ~4 months idle)

Read-only re-verification of the tree before any forward work. Conducted from a fresh
PandaCode/Opus session. Repo wins over any pinned claim (house rule). HEAD `a3d49c3`.

## Verdict

**The tree is trustworthy and the engine reproduces.** The full quartet is green at HEAD,
and the headline distribution figures reproduce from a cold 50-seed run. Two bookkeeping
discrepancies are flagged below — neither indicates simulation drift, both are almost
certainly stale READ-FIRST entries written 2026-08-06 before the 2026-08-07 commits.

## Quartet (independent, this machine, Node v24.15.0)

| Leg | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0 |
| `npm test` | **22 files / 121 assertions passed, exit 0, empty stderr**, 408 s serial |
| `npm run build` | exit 0, static export (4/4 pages) |

**Both historically-known reds are gone:** no ENOBUFS (D128 gate-repair holds) and no
intermittent RPC-worker timeout on the process surface (D129 timer-removal holds). The
process surface was clean on a quiet machine — the 4-month-old repairs survived.

## Figure reproduction (`npm run envelope`, 50 seeds, cold)

Engine source last moved at `1d760f9` (D127) and scenario data at `d8fc74e` (D112); every
commit D128→D132 touched only gates/tests/docs/app. **The engine has been frozen since D127**,
so figures should — and do — reproduce at HEAD.

| Figure | Memory.md READ-FIRST | Reproduced at HEAD | Status |
|---|---|---|---|
| Composite mean | 52.5409% | **52.54%** | ✅ exact |
| Composite median (floor-quantile, 26th order stat) | 54.7161% | **54.7161%** (26th); report prints 54.18% standard median = mean of 25th+26th) | ✅ exact (convention noted) |
| D80 typical seed | 18760600 | **18760600** (candidates 2: 18760600, 18760605) | ✅ exact |
| Per-seed casualties 18760600 | 37/55/150 | **37/55/150** (reruns identical) | ✅ exact |
| Per-seed casualties 18760625 | 32/86/180 | **32/86/180** | ✅ exact |
| Complete-wing destruction | **25/50** | **27/50** | ⚠️ see Discrepancy 2 |
| Coalition wounded/killed medians (192 / 69) | 71–258 med 192 / med 69 | not tabulated by envelope CLI | ℹ️ per-seed reproduces; envelope-wide medians live elsewhere |

Component medians consistent: C1 50.00% (corpse ratio 253/52 → 0.5), C2 66.67%, C3 38.46%,
C4 85.71% (6/7). Mean reproducing to 4 sig figs pins the per-seed composite distribution as
unchanged.

## Discrepancies (flagged, not smoothed — for Fable/Chuck)

1. ~~**The figure-stream hash `68325eff` ... does not exist in the repo.**~~ **CORRECTED
   2026-12-09** (by the independent WO-D132 adjudicator — my original flag was a category
   error): `68325eff` is the project's internal **scenario content/stream hash**, stored as
   `"scenarioHash": "68325eff"` in `reports/d112-campaign-progress.json` and referenced as
   "stream `68325eff`" across `reports/`. It was never meant to be a git object, so
   `git cat-file` correctly fails on it. The scenario stream is unchanged (consistent with "no
   scenario byte moved"); the git blob hash of the scenario is the separate `6fc4fd51…`. No
   discrepancy. (Git anchors for reference: scenario last committed `d8fc74e`, engine `1d760f9`.)
2. **Complete-wing destruction is 27/50 at HEAD vs 25/50 recorded in Memory.md.** Because the
   composite mean and median reproduce exactly, the per-seed outcome distribution is unchanged,
   so this is near-certainly a stale/earlier-stream figure in the READ-FIRST (block dated
   2026-08-06; the 2026-08-07 commits — M6 gap-read, the sitting, D132 freeze — followed it),
   not drift. Recorded for adjudication rather than resolved.
3. **`Memory.md` READ-FIRST is stale** (dated 2026-08-06; HEAD is 2026-08-07) and
   **`IMPLEMENTATION_HISTORY.md` has no D132 row** — consistent with the last session stopping
   mid-acceptance, before its close ritual ran.

## Resume surface — WO-D132, frozen & mid-acceptance

- Frozen/committed at `a3d49c3`. Payload uncommitted in the working tree: `app/battle-view.tsx`,
  `app/lib/sim-messages.ts`, `app/sim-worker.ts`, `app/styles.css`, new `app/lib/variants-panel.ts`,
  plus `codex-report-wo-d132.md` and two `.claude/wo-d132-cc-*.out.txt` transcripts.
- **Payload is green**, verified three ways: Codex's fix-round (timeout raised to 240 s → 4/4 +
  full quartet green), CC's independent pass, and this audit's quartet.
- Scenario byte-identical: `git hash-object` `6fc4fd5…` before and after (Codex report §3(f)).
- **Finding 2 confirmed by data read:** all 7 variants carry `excludesVariantIds: []` (dormant
  exclusion mechanism; CC's self-catch — key present, value empty — holds).
- **Only blockers to close:** Leg 2 (the on-screen visibility adjudication, "OPEN FOR CHUCK,
  not attempted"); Finding 1 (33 console errors at load, from CC's browser pass — NOT in Codex's
  report, since Codex ran no browser; to be reproduced by the Visual QA harness); and the two
  finding dispositions + self-catch into the D132 row.

## Variant panel content (for Visual QA criteria)

7 variants; frozen rosters (seed 18760600) are the pre-registered visual criteria:

- Baseline (no variants): destroyed **5** — co-c, co-e, co-f, co-i, co-l
- `v-mtc-crossing` (Utley): destroyed **1** — co-l only (four companies "survive")
- `v-organized-last-stand` (traditional): destroyed **6** — co-d, co-e, co-f, co-i, co-l, lwm-band
- others: `v-c-company-split`, `v-deep-ravine-ssl`, `v-weir-ordered`, `v-reno-holds-timber`,
  `v-benteen-prompt`

## GitHub access

`origin` = `https://github.com/cdwashi/BighornAnimation.git` (HTTPS). `credential.helper=manager`
(Git Credential Manager). `gh` not installed. Read confirmed via `ls-remote` (origin/main at
`a3d49c3`, nothing pushed in the idle period). Push authorization unverified until the first
real push / `git push --dry-run` at the commit step.
