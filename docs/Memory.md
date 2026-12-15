# MEMORY.md — Session Record & Resume Brief (BighornAnimation)

## READ FIRST — current state (last updated 2026-12-15, PandaCode resume). The 2026-08-06 block below is superseded FOR STATE but kept verbatim as history. The repo self-carries resume state and always wins over any pinned claim.

**Resumed 2026-12-09 after a ~four-month idle** (last commit before resume `a3d49c3`, 2026-08-07). HEAD/tree re-audited fresh: quartet green (typecheck/lint/build exit 0; suite 22 files / 121 assertions, exit 0, BOTH surfaces — the D128 ENOBUFS and D129 RPC-timeout repairs both HOLD after idle); engine frozen since D127; figures reproduce (mean 52.5409%, floor-quantile median 54.7161%, D80 seed 18760600). Full audit: `.claude/RESUME-AUDIT-2026-12.md`.

**WO-D132 (seed-selector + 7-variant panel — the first in-product counterfactual) is ACCEPTED; the D132 row is in the ledger.** It was frozen/green but uncommitted at the Leg-2 gate when the project idled; resumed and accepted under a new AUTOMATED PIPELINE — Opus plans+verifies, a Playwright VISUAL-QA instrument (`.claude/visual-qa/`) stands in for the human Leg-2 eyes, and a FRESH NO-CONTEXT SUBAGENT reconstitutes the Fable adjudicator role, so "no role audits itself" is preserved by ISOLATION not by person. The adjudicator ruled ACCEPT-WITH-ROUTED-FINDINGS, caught a payload defect three prior passes missed (54th catch) and a category error in the resume audit (55th). Record: `.claude/visual-qa/WO-D132-ADJUDICATION.md`.

**WO-D133 ACCEPTED + COMMITTED + PUSHED 2026-12-10** (payload `e6fc6d9`, record `435de0a`, `origin/main`; D133 ledger row filed). Fixed D132's three routed findings: F1 occlusion (map-tools + Legend hit-testable at 1600×1000 AND 1280×800), F2 a `.destroyed-roster` readout (`data-destroyed-count`/`-ids`, derived from the map's own `unitMarkerTreatment(...).terminal` predicate — no literals; count FALLS 5→1, fixing "losses rises as destroyed falls"), F3 the wheel passive-listener (native non-passive `useEffect` listener). **FIRST WO run end-to-end through the automated pipeline.** It ran via in-session Agent subagents — `codex:codex-rescue` (implement; its sandbox blocks `spawn`, so CC/Opus runs ALL verification) + a FRESH NO-CONTEXT `general-purpose` adjudicator. The adjudicator ruled ACCEPT-WITH-ROUTED-FINDINGS and CAUGHT A CC ROOT-CAUSE OVERCLAIM (the co-d browser↔headless divergence is NOT "reduced-fidelity core terrain" — `public/terrain`==`data/terrain` byte-identical) — the SECOND root-cause overclaim of the resume (the first was an earlier misdiagnosis of a development-harness infrastructure fault, unrelated to the simulation). Standing caution: label causes as hypotheses until proven ([[feedback-avoid-rootcause-overclaim]]). *[Annotation 2026-12-14: off-project troubleshooting notes were redacted from this entry per Chuck's housekeeping direction. The original wording is preserved in Git history at commit `9c83a1b`.]* Also flagged: the pipeline edited its own grader (`visual-qa.mjs`) post-result — ruled a legitimate disposition, committed SEPARATELY from the deliverable; pre-register grader changes going forward. **At the D133 handoff (2026-12-10): WO-D134 open** (DRAFT, `docs/WO-D134.md`) — confirm the co-d browser↔headless divergence cause (open rival: the worker's `run→save→load({useKeyframes})` round-trip in `app/sim-worker.ts`, engine determinism — NOT terrain) + add a v1 simulation-fidelity disclaimer (NOT "rendering"); full parity deferred to v2.

**THE BOARD — WO-D134 ACCEPTED for v1, 2026-12-12** (published payload `04bbea4`, D134 ledger row filed). Independent adjudicator `2b8c3f43` ruled ACCEPT before publication. The roster note and `docs/METHODS.md` §7 identify the headless run as authoritative. At seed 18760600, 21:00, last-stand shows 5 destroyed in the browser vs 6 in both headless runs (direct and save/load). Only `co-d` differs. Cause unknown. F2 last-stand stays report-only for v1. Full parity and a binding check remain deferred to v2 (see `docs/WO-D134.md` §§2–4).

**V1 CLOSEOUT — D144 APPROVED, VERIFIED & ADJUDICATED FOR V1 SHIP (2026-12-15).** D134 acceptance covers the browser disclosure. Chuck ruled calibration and sourcing for v1 on 2026-12-15 (D144), gave visual sign-off on Pair 1 and Pair 2 (closing D132’s reserved Leg-2 sign-off), and authorized the final v1 ship commit and push. The D136 and D137 bullets below keep the 2026-12-12 text with dated 2026-12-15 annotations.

- **D136 — Chuck approved the PRD §8 reporting standard on 2026-12-12.** Keep D78’s original gates and thresholds. Report the selected D80 baseline (`selection.selected.seed` = 18760600) alongside the 50-seed distribution, including each gate’s pass frequency. On stream `68325eff`, C1–C3 unmet, C4 met. C5 has prior headless evidence only. No seed passes C1–C4 together. The composite is descriptive only. No new frequency cutoff, waiver, v1 release approval or O5 closure. *[Annotation 2026-12-15: v1 ship disposition under PRD §10 R1 ruled in D144; thresholds stay unchanged and C1–C3 remain unmet; original 2026-12-12 bullet preserved in Git at `db1923b`.]*
- **D137 — O5 blocks v1** under Chuck’s 07-22 amendment. Stage 2 still needs direct checks of Gray (B4), Michno (B3/B6) and Hammer (A-OOB). See the D137 ledger entry for the evidence needed per claim. *[Annotation 2026-12-15: superseded for v1 by D144; Chuck amended the gate so Stage 2, Stage 3 and the two D124 GNIS tier grants are deferred to post-v1 and stay disclosed; original 2026-12-12 bullet preserved in Git at `db1923b`.]*

- **D138–D140 committed and pushed.** The accuracy report card shipped in `0c8a6af`, and the seekable battle index and request-matched playback in `d098592`. **D141** (live losses and observer halo) and **D142** (hover priority, map visibility, company commander and contingent) both completed full closeout QA on 2026-12-14 (`efe804ac`, 10/10 gates, 246/246 tests, all five browser regressions) and joint independent adjudication the same day (`4ad1eac1`, ACCEPT-WITH-FINDINGS). Chuck approved the D142 UI changes on 2026-12-14, and both were committed and pushed in `4b144df` (2026-12-14, F12 kept as-is). **D143** (T1 Belief integrity G1–G4, T2 map legibility G7–G9, T3 collapsible parameters panel G6) deferred G5 Split comparison and perspective-scoped losses/destroyed panels to v2 in `docs/V2-BACKLOG.md`. It passed Round 7 isolated verification 7/7 (`52f8abc5`) and Round 8 independent adjudication (`7cded319`, ACCEPT-WITH-FINDINGS, 0 code defects, F1–F5 resolved). Chuck visually approved the screenshots on 2026-12-15, and the repo `out/` was rebuilt (`12c2a928`, `d49876a7...`). Rows D138–D143 are filed in the `docs/IMPLEMENTATION_HISTORY.md` ledger; the D142 report is `codex-report-wo-d142.md` and the D143 record is `docs/WO-D143.md`. D143 was committed and pushed in `db1923b` (2026-12-15).
- **D144 — v1 closeout rulings (Chuck, 2026-12-15).**
  - **Calibration (D136, PRD §10 R1):** the engine and `68325eff` stay frozen and PRD §8 thresholds are unchanged. C1–C3 are reported unmet (0/50 each) beside C4 met (50/50).
  - **Sourcing (D137):** Chuck amended the 07-22 O5 gate. Stage 2 book reads, Stage 3 Pitsch/NPS GIS outreach and the two D124 GNIS tier grants move to post-v1 and stay disclosed.
  - **C5:** single-seed headless F1 evidence is accepted for v1, with no 50-run sweep.
  - **PRD §11 variant-pair proof (`6220e2e1`, seed 18760600):** both pairs diverge visibly. It re-measured D134 `co-d` (alive in the browser last stand, destroyed headless). It also measured a baseline browser-vs-headless difference: 21:00 casualties are 242/199 in the browser vs 240/205 headless with the same 5-unit roster, and four baseline destruction ticks differ (the largest gap is `co-f`, 1786 in the browser vs 1724 headless; all four are in D144). The cause is unknown and headless stays authoritative. Chuck gave visual sign-off on Pair 1 and Pair 2 on 2026-12-15, closing D132’s reserved Leg-2 sign-off.
  - **Docs:** new `docs/USERS-GUIDE.md` and a refreshed `data/scenarios/little-bighorn-1876/README.md`. Zero code, `scenario.json`, `public/` or `out/` bytes changed.
  - **Post-v1:** the academic methods paper stays scheduled immediately after v1.
  - **Verified & adjudicated:** the W5 ship gate (`b0831f79`) passed 8/8 gates with exit 0, including 32/32 files and 288/288 tests. The W6 context-isolated adjudication (`a11c8f4c`) ruled ACCEPT-WITH-FINDINGS with 0 High findings. All findings F1–F8 were resolved in Round 5 and verified byte-clean. No standalone adjudication file is in the repo.
  - **Status:** Chuck approved visual sign-off and final v1 ship commit/push on 2026-12-15; next deliverable is the post-v1 #1 academic methods paper.

**Wing count reconciled [`68325eff`].** The envelope counts destruction of all five wing companies (27/50). F4 also requires Company D alive (25/50). Both counts hold on the same D112 seeds. See D136 for the two exceptions and derivation. The 2026-08-06 standing findings (D118 adjacency, D119/D120 arrival micro-geometry) stand.

**HOUSE WORKFLOW (updated 2026-12-14)** Gemini now coordinates the PandaCode team, taking over from Codex. The practice is independent adjudication in a fresh, isolated session, but the repo does not hold a saved adjudication for every work order. D139, D140 and D141 had in-session verification, with no standalone adjudication file on record, and the D139 report left adjudication of its accuracy card open (`codex-report-wo-d139.md:283`). D141 and D142 were adjudicated jointly on 2026-12-14 (`4ad1eac1`), also without a file in the repo, and D143 was adjudicated in an isolated session (`7cded319`, 2026-12-14), likewise without a standalone adjudication file in the repo. Playwright Visual-QA runs in `.claude/visual-qa/`, isolated from the repo's `package.json`. Chuck's decision on automatic acceptance remains open. **Commits execute ONLY on Chuck's word. Write commit messages with file tools, use explicit pathspecs and push in the same breath.**
---

## READ FIRST — current state (last updated 2026-08-06; everything below this block is history). For HEAD and what landed since this block was written, read `git log`.

*This block supersedes §2's "NEXT ACTION" and the §8 addendum. It carries structural state and
pointers only; every absolute figure is tagged with its content stream, because a reseed re-rolls
all of them (session-boundary ruling: the reseed invalidates numbers, not findings). Update this
block at session close; never let a bare number sit here; never duplicate ledger content that
exists — point at it.*

**Where the live record is.** Rulings: `IMPLEMENTATION_HISTORY.md` (through D131, with dated
annotations on D90/D98/D108/D109/D111/D113/D114/D121/D123/D124/D125/D126 ×2/D112 ×2 —
the last pair the 48th/49th catches). Frozen registrations: `docs/research/` (all prior
items, plus HARNESS-REPAIR — the 19-run census and the route fork — and RESIDUAL-AUDIT
with its two re-freezes: step 1 alone, then the H-NOISE/H-IDENTITY fork). Standing
practices: `METHODS.md` §6 (five practices + the confidence-field semantic rule; pin (e)
now watches clause 3's boundary from inside the suite) — and D131's row adds the figure
rule: EVERY FIGURE IN A ROW CARRIES ITS DERIVATION OR IT DOESN'T GO IN THE ROW. Work
orders `docs/WO-D110.md`–`WO-D130.md` — D126–D130 all EXECUTED AND ACCEPTED. Reports:
`codex-report-wo-d126..d130.md`. Instruments with outputs in `.claude/`, including the
gate-repair matrix (twelve cells + keystones B5/B8), the harness census + CP bounds, the
fire-time probes, and the residual audit's three instruments (step1, 2a census, 2b
noise census).

**Committed state: the guard-WO family CLOSED (D126–D130, five payloads, zero reseeds),
the harness on vitest 4.1.10 with `npm test` EXIT 0 (the D102-era exit-1 tolerance
retired at D129 for the onTaskUpdate error specifically; the RPC family stays under
family-watch — a new member is a NEW FINDING, never a regression), the suite at 22
files / 121 assertions (the count moved 120→121 at D130 when pin (e) landed — a dated
boundary; every D129-era artifact says 120/120), and the BOM/CRLF gate family WHOLE:
streaming index walk + commit-message history walk with the two-scar allowlist +
repaired pre-commit CR leg + new commit-msg hook + the population reaching
scripts/hooks/* — every commit since `3b51da5` gated by the instruments it repaired.**
Stream lineage unchanged: `ba288f09` → `8e28552c` → **`68325eff`** — no scenario byte
moved in four days; every stream-tagged figure stands. Standing law gained this arc:
demote-the-instrument-to-subject (D128's acceptance answer); reproduce-the-measured-world
extended to instruments; the two-surface enumeration (now routine, third substantive
find at D129's dry-run); nothing-expected-pre-existing (post-D129: any red on either
suite surface is a finding and a STOP); population identity BY NAME, never by count;
and D131's figure rule.

**Figures — stream-tagged [`68325eff`], invalidated by the next SCENARIO byte commit —
and the structural fact now four days deep: D126–D131 changed engine bytes, harness
bytes, gate bytes, and test bytes, and NONE invalidated these figures; the residual
that once shadowed the mean RETIRED at D131 as an artifact of its own expectation
(H-NOISE on the registered legs, un-anomalous at 1.98 SE of the correctly-derived
±1.7045 band — 35 countable leg-flips in C2/C3, the components pure reseed actually
moves):** composite
median 54.7161% under the REGISTERED floor-quantile convention (the 26th order statistic of
50 — the 25th, 53.6477, is not the register's median; named in the D112 row's dated
annotation); mean 52.5409%; F4 complete-wing 25/50; coalition wounded 71–258 median 192 (the
model OVER-wounds against the sole sourced 160 — direction corrected in the acceptance row);
coalition killed median 69; D80 typical seed 18760600. **Stream-independent:** the lip (85
cells / 260 m / min 51 m / all WEST, SHA in the rows); the C2 ceiling 8/9 (structural until a
width-bearing wounded source is located — zero of fifty seeds landed on exactly 160); C4
reported as x/14 beside the 12/13 lineage on every cross-round comparison, permanently.

**THE BOARD AFTER THE 08-06 CLOSE: EMPTY. No queued WOs, no open items, one retired
residual.** The three WOs the 08-05 close queued all EXECUTED AND ACCEPTED (D128
gate-repair — the open question answered in execution: DEMOTE THE INSTRUMENT TO
SUBJECT, its office held by oracles sharing no implementation, acceptance = the
vehicle itself reproducing a world measured before authorisation; D129 harness-repair
— the 19-run census found 16 fired back to D102, Route M killed H1 by heartbeat and
confirmed H3 upstream (PR #8297), vitest pinned 4.1.10, the timer REMOVED not
outwaited; D130 pin (e) + the filter-population rider — the broad predicate, keystone
B8, the gate reaching its own hooks), and the residual RETIRED at D131 (H-NOISE on
the registered legs; three mis-specifications of the expectation, none in the world;
four days, eighteen intervening rulings, both prior duration claims caught as the
50th/51st). **STANDING FINDINGS three** (D118 five-relation adjacency; D119
bout-order + D120 halt-geometry = the ARRIVAL-MICRO-GEOMETRY family, at result
weight — step 3's bridge requirement stands UNEXECUTED, mooted not engaged).
**Riding the next natural break as inert-class payload:** the two D124 tier grants
(#4 weir-point, #11 deep-ravine, MEDIUM→HIGH, pin (c) the instrument). **Standing
lens:** O5 cluster verdicts checked PER-CLAIM only when load-bearing. **Standing
open, unqueued:** the METHODS §7 D91 rider's UNIT-EXTENT half; the O5 revisit
thresholds; the human items (the Mielke click; O5 stage-2 reads: Gray's methodology
chapter, Michno pp. 17–19/105). **If a future break shows C2/C3 movement at 35-flip
scale, that is a second observation worth having — nobody goes looking, no item
queues (D131's own clause).** **NEXT on resume: nothing is owed. The natural
candidates are post-v1 work (the methods-paper prompt — its sharpest new content is
on the page: D120's arrival-micro-geometry limits and D131's closing line), the
standing-open human items, or whatever Chuck brings.**

**The arc's character, for whoever resumes — D128 through D131, one continuous day,
closed 2026-08-06, following the 08-05 six-ruling day without a break:** FOUR RULINGS,
THREE WOs EXECUTED AND ACCEPTED, THE GUARD FAMILY CLOSED, AND THE REGISTER'S LAST OPEN
QUANTITY RETIRED — with catches 45 through 51, five of them the adjudicator's own and
two the verifier's, the arrangement still running in every direction including inward
on the day's final ruling. **The day's shape:** gate-repair answered the register's
open question in execution (demote the instrument to subject; keystone B5 where all
three defects meet; the pre-freeze matrix finding the hook's CR leg blind since D110 —
the 45th, and the dry-run's third substantive find); harness-repair opened with a
census that made "intermittent at 5-of-6" into 16-of-19-since-D102 and closed with the
timer removed upstream rather than outwaited (the mechanism named by the fix's own PR;
"a defect can be disclosed honestly in every report and still go unowned, because
disclosure routes to the report's reader and nothing routes it to the queue"); pin (e)
took the broad predicate because the next #133 doesn't promise to spell its block
"provenance" (the 47th: a count without its filter); and the residual — audited before
hunted — dissolved into three mis-specifications of its own expectation (the printed
intermediate, the 48th; the band derived for one mean where the quantity was a
difference of two, the 49th; the decomposition's silence on the two components reseed
actually moves) plus a near-miss that would have closed the item falsely, preserved in
the instrument. Durations corrected twice on the page at the close (50th/51st — two
parties independently writing summary figures without derivations), and the corrective
entered the closing row itself: EVERY FIGURE IN A ROW CARRIES ITS DERIVATION OR IT
DOESN'T GO IN THE ROW. **The adjudicator's line for the arc, and the methods paper's:
a register whose last four days were spent proving its own expectations wrong rather
than its model.** **NEXT ACTION: none owed — the board is empty; see the block above
for the natural candidates.**

**House workflow.** Codex implements WOs (fresh exec per WO, detached-launch + waiter
for long runs — dispatch pattern in CC's memory), Fable adjudicates, CC verifies and
instruments, Chuck's word executes commits (`git commit -F <file>`; file tools for all
prose including commit-message files; the gate family now enforces subjects, blobs at
any scale, and its own hook scripts — every commit since `3b51da5` gated by the
instruments it repaired). Pre-freeze TWO-SURFACE red enumeration EXECUTED by dry-run,
never asserted; where a measured counterfactual exists, acceptance is
reproduce-the-measured-world — extended at D128 to the instruments themselves (demote
to subject; oracles sharing no implementation; population identity BY NAME). Post-D129:
nothing is expected-pre-existing — any red on either suite surface is a finding and a
STOP, and a new RPC-family member is a new finding, never a regression. Post-D131:
every figure in a row carries its derivation or it doesn't go in the row.
---

Written 2026-07-18 at Chuck's request before a prolonged break. Purpose:
everything pertinent that lives in chat rather than in the repo, so any
future session (Fable, CC, or Chuck) resumes with zero loss.
**Commit this to docs/ — the repo is source of truth, so this file should
travel with it.**

## 1. State at break (all pushed, all verified)

- **M0–M4 COMPLETE.** Data → terrain → engine → spotting/viewshed → combat →
  UI, every milestone gate-proven, fresh-clone-verified by Fable from the
  public repo (github.com/cdwashi/BighornAnimation).
- **The machine derives June 25**: full-day baseline — Custer's five
  companies destroyed in place by pursuit/convergence/interdiction,
  Reno-Benteen holds the hill, village preserved, couriers through, Arikara
  withdrawn, ~8 s runtime. C4 observation exam **12/13** (last miss = the
  logged v2 edge-of-treeline item). Ledger through **D77**.
- **UI**: map (pan/zoom, scale ruler), timeline, POV viewshed (flashlight
  model per D77 — scrim + crossfaded beam), Reality/Belief/Split modes,
  decision index (32 entries incl. 3 emergent leader deaths), encounter
  tooltips, fall markers, losses panel (killed/wounded columns reserved,
  pending D81), legend, casualty ticks, engagement speed cap.
- Chuck has personally accepted every UI round (annotated-guide method;
  docs/PRELIM-USERS-GUIDE-M3B.md with "(Chuck)" notes = the requirements
  record).

## 2. NEXT ACTION on resume

**Write the M5 spec.** IMPORTANT HONESTY NOTE: the spec is *designed but not
yet written as a file* — the D78–D83 shape below was delivered only as a chat
summary. First deliverable of the next session is the actual M5-SPEC.md.

Designed shape (D-numbers reserved, next free is D78):
- **D78 Composite scorer**: C1–C4 gate together, PRD §8 weights
  (checkpoints .35 / casualties .25 / end-states .25 / observations .15),
  one accountability number + per-item report card.
- **D79 Calibration constitution**: every [CAL] moves only within its
  sourced range (R1); global-table-only (D49 precedent); before/after audit
  per round; **no mechanism changes during calibration** — unreachable gates
  inside sourced ranges = STOP + documented finding (R1 escape hatch).
- **D80 Seed-envelope methodology**: emergent outcomes (3 leader deaths,
  Arikara digit, rout composition) judged as distributions across N seeds vs
  history's envelope; shipping baseline seed = typical member, never
  cherry-picked.
- **D81 Killed/wounded split**: [CAL] ratio, sourced from calibration
  targets' own bands; fills the D76 reserved columns.
- **D82 Valley-fight intensity**: the item that decides whether Reno's
  currently-orderly withdrawal becomes history's rout; pre-registered
  prediction — fixing it also repopulates the ford choke with broken
  troopers (the historically correct dead).
- **D83 Controls go live**: variant toggles + parameter panel in UI
  (Chuck's day-one "controllable" ask); only post-calibration values as
  defaults; user deviations from baseline visibly flagged.
- Three open questions were promised with the spec; one is pure product
  taste for Chuck: how much scorecard to expose to end users vs builders.

After M5: M6 polish (incl. real frontend-design-skill read by Fable for the
work order), then v1 ship per PRD §11.

## 3. The M5 calibration ledger (accumulated [CAL] debts, all sourced in repo reports)

- combatFrictionFactor 0.06 first-cut (D71) — the digit.
- Valley-fight intensity (Reno never breaks; ford choke under-populated).
- Arikara overshoot: 0 dead vs 3 named (D75 withdrawal thresholds/timing).
- Spotting table: fit to 11 events, threshold overfit to sparsest row
  (0.0001 margin, Weir row), skirmish-line anchor drifted to ~6 km
  visibility — redo with full scorer + the 2 promoted Crow's Nest events.
- Seed envelope for the 3 emergent leader deaths (which leaders; does the
  distribution bracket history).
- Keogh marquee number — now a simulated collapse; composite judges it.
- pursuitRepathCadenceTicks 10 [CAL] — F5 re-read owed IF it was changed
  for perf (check codex-report-m4a-d74.md; pooling landed as the pure fix).
- F6 gate portability note: assert deterministic work metrics
  (node-expansion ceiling, allocation count) as primary, wall-clock
  informational — can never flake on slow machines (Fable's sandbox reads
  ~10.08 s bare vs 10 s budget; machine of record green at 9.08 s).
- O5 re-sourcing: pony-herd literature (lodge-count arithmetic favors
  high range), plus the D16 weak-citation list, pre-publication.

## 4. Working conventions (the constitution of HOW we work — chat-born, now recorded)

- **Three parties**: Fable = specs, rulings, final review, fresh-clone
  verification (clones the public repo; can run the full quartet).
  CC (Claude Code) = dispatch, independent verification, live app drives.
  Codex = implementation from frozen work orders; never invents; STOPs.
- **Rhythm**: review → accept → commit → push. Never end a session with
  unpushed commits. Fable verifies pushes by fresh clone.
- **STOP/escalation culture**: gates going red on real defects is the system
  working; forbidden responses are tuning-to-green and per-event fudges.
  Four M4 STOPs held; Codex commended in the ledger (D71 row).
- **Mechanisms need sources; knobs need calibration.** New behavior requires
  documentation from the record (Fox's sentence, the pincer, the herd raid);
  new multipliers require sourced ranges and M5.
- **Pre-registered predictions**: batched rulings allowed only with
  disjoint falsifiable predictions written into the dispatch beforehand;
  verdicts accepted as they fall (standing policy since D52).
- **F5 review standard**: mechanisms before totals — did the hill hold for
  the right reasons, did the wing die for the right reasons.
- **Evidence standards**: work metrics over wall-clock for perf claims;
  structural proofs over symptom checks (e.g., canvas-count for the strobe).
- **Data conventions**: never average — spread carries the dispute
  (low/best/high with each bound sourced); integers for men (D26,
  parent-keeps-remainder); marker-vs-feature relocation (D27) with both
  coordinates kept; checkpoints sacred — source-semantics corrections
  allowed only by explicit human ruling (D44/D45/D53a lineage).
- **Ledger discipline**: ledger numbering is authoritative over spec
  proposals (the D60/D62 collision); rows dated on actual date (midnight
  rule); "Approved — pending Chuck" flips to "Approved" on his sign-off;
  bugs become rules become gates (D26/D29/D55 pattern); STOP reports and
  verification tooling (.claude/) are preserved as part of the record.
- **Work orders**: self-contained for a zero-context worker; spec wins on
  conflict; ambiguity protocol (flag, never guess); ledger rows embedded
  verbatim for CC to append; UI orders carry the design brief (period-map
  restraint) because the frontend-design skill exists only in Fable's
  environment.

## 5. Belief/Split (explained to Chuck 07-18; UNCHANGED by design)

Reality = ground truth. Belief = the selected leader's side's knowledge:
solid = spotted now; ghost = last-known, frozen where sight failed; absent =
never seen (truly absent). Split = both panes, same clock — the gap is the
information story. v1 caveat: spotted enemies show TRUE strength (no
estimation error); per-commander estimation is the v2 flagship
(V2-BACKLOG.md). Signature scene: Reno Hill 16:20 Split — reality shows the
wing dying, belief shows nothing there.

## 6. Small pending items (non-blocking)

- **M4-era user guide addendum** promised by Fable, not yet written (M4-B/C
  additions: morale cues, fall markers, losses panel, scale ruler, speed
  cap, tooltips). Fold into M6 docs or produce on request.
- **Chuck's v2 rendering suggestions**: still un-itemized; placeholder row
  waits in docs/V2-BACKLOG.md.
- One non-reproducible vitest teardown flake noted in the M4-B report
  (single run, clean on re-run) — watch, no action.

## 7. Resume line

Clone the repo, read docs/IMPLEMENTATION_HISTORY.md + this file, then:
**"Fable — write the M5 spec."** Everything else follows from there.

---

## 8. Addendum — 2026-07-22 (supersedes §2's next action)

M5-SPEC written and executed through M5-A (scorer/split/envelope, D78–D83)
and M5-B rounds 0–4 (D84–D87). Ford A closed (5.1 m / +0.5 min). Current
state: **D79.3 mechanism STOP at round 3 (composite 60.41%)**; next action is
the H1 terrain probe (where do the warrior bands stand in the valley-fight
window?), H1 gating H2 — pre-registered rulings in ledger Session 3.

**v1 exit criteria amended (Chuck, 07-22): O5 publication-grade sourcing is
v1-blocking; post-v1 deliverable #1 = prompt for an academic methods paper
(motivations, research→model mapping, decision process, replication pipeline
for other battles).**
