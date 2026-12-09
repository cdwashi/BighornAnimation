# WO-D132 — Automated Leg-2 Report (Visual QA harness)

Generated 2026-12-09 by the isolated Visual QA instrument (`.claude/visual-qa/`), headless
Chromium 159 (Playwright 1.65.2) against the static export (`out/`) of the uncommitted
WO-D132 payload at working-tree HEAD `a3d49c3`. This instrument judges only whether the UI
*surfaces* an already-suite-verified difference (METHODS §2/§7); it does not re-judge engine
correctness. Demotable-to-subject.

## Panel structure — PASS

| Check | Expected | Observed |
|---|---|---|
| Seed default after Reset | 18760600 | **18760600** |
| Seed options | 50 | **50** |
| Variant checkboxes | 7 | **7** |
| Disabled checkboxes | 0 (dormant exclusions) | **0** |
| Reset present | yes | **yes** |

Confirms **Finding 2** (all `excludesVariantIds: []` → exclusion mechanism dormant) and CC's
self-catch (the variants carry the key but no values).

## Leg 2 — the on-screen visibility question — **PARTIAL (UI finding)**

Screenshots at 21:00 (end of day): `shots/02-baseline-2100.png`, `03-mtc-crossing-2100.png`,
`04-organized-last-stand-2100.png`, `05-seed-18760625-2100.png`.

The three worlds are **distinguishable**, but primarily through *textual* readouts:

| World | Active-variants readout | Losses | Decision index |
|---|---|---:|---:|
| Baseline (18760600) | "Baseline · none" | 441 | 29 |
| + v-mtc-crossing | "Medicine Tail: serious crossing attempt" | 514 | 30 |
| + v-organized-last-stand | "Organized last stand" | 549 | 31 |

The **map** does show more surviving blue cavalry markers on the Custer field under the
variants, but the headline claim Fable framed — "5 companies destroyed → only 1, *without
counting markers*" — does **not** read cleanly at the default full-map zoom. An attentive
viewer notices "more blue survives"; identifying *which* companies requires marker-counting.

**Verdict:** lands on Fable's pre-routed outcome ("I had to hunt" → a UI finding worth more
than a clean pass). The engine already proved the rosters (baseline 5: C/E/F/I/L; mtc 1: L;
last-stand 6: D/E/F/I/L + lwm-band); the UI does not yet surface them legibly.

**Recommended enhancement (would make leg-2 a clean pass, and dissolve the bottleneck that
idled the project):** a destroyed-roster readout or baseline-vs-variant diff in the panel
(e.g. "Companies destroyed: 5 → 1"), and/or auto-focus the Custer field on variant change.

## Finding 1 (console errors) — **RE-DIAGNOSED: pre-existing, not a D132 regression**

CC's browser pass reported 33 `Unable to preventDefault inside passive event listener`
messages, labelled "payload-correlated." The harness re-measured:

- **At load: 0** passive-listener messages (headless and headed).
- **On wheel over the map: 12 wheel events → 12 messages (1:1).**
- **On wheel over the new parameters panel: 0.**

Source: `app/battle-map.tsx:794` — `onWheel={(event) => { event.preventDefault(); … }}`.
React 18 registers wheel as passive, so `preventDefault()` emits the intervention. **This
file is NOT in the WO-D132 payload** (payload = battle-view, sim-messages, sim-worker,
variants-panel, styles.css). The warning is a **pre-existing, interaction-triggered** map-zoom
behavior. CC's "payload-correlated" was a mis-attribution: a clean *load* at 88b7c98 compared
against messages seen *while interacting* during the D132 pass; the real variable was wheel
interaction, not the payload.

**Disposition recommendation:** do NOT block D132 acceptance on this. Route as a separate
pre-existing finding against `battle-map.tsx`. Cheap fix if desired: attach the wheel handler
via `ref` + `addEventListener('wheel', h, { passive: false })` in a `useEffect`, so
`preventDefault` is legal.

## Harness verification (Phase 2 exit criteria) — met

- Renders all end-of-day screenshots ✅
- Emits a defensible leg-2 verdict against pre-registered criteria ✅
- Captures/quantifies the console surface and localizes Finding 1 ✅ (and corrected it)

Artifacts: `visual-qa.mjs`, `console-probe.mjs`, `shots/`, `visual-qa.result.json`.
