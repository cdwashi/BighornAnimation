# Symmetric Trust in Computational Historical Reconstruction: Source Binding and Human–AI Build Governance at Little Bighorn

*Draft metadata:* private-review research note, not for circulation; committed to the repository 2026-12-16. System baseline: `BighornAnimation` v1 at commit `962e961`; scenario stream `68325eff` (a pseudo-random stream identifier, not a Git object); dated 2026-12-15; revised 2026-12-16.

**Authorship and AI-assistance statement:** The project owner is accountable for this manuscript and for every claim in it. AI coding and research agents assisted with repository evidence extraction, live bibliographic metadata verification, manuscript drafting, provenance indexing and context-isolated auditing, all under human review. Every empirical claim about `BighornAnimation` was verified against primary files at commit `962e961`, indexed in `docs/paper/PROVENANCE-APPENDIX.md`; the closeout-record exception is stated in the Bibliographic Provenance Note.

## Abstract

Computational reconstructions of historical events earn trust through a chain with three links: how historical claims bind to model parameters, how those parameters are fitted to the record, and how the builders produce and verify the model. When the builders include large-language-model coding agents working under a human owner, the third link can silently void the other two. This research note argues that trustworthiness depends symmetrically on disciplining the evidence and disciplining the builders. The case is BighornAnimation v1, a deterministic, order-driven reconstruction of the 1876 Battle of the Little Bighorn whose source rules, calibration boundaries, pre-registered predictions and role-separated audits are written into dated, append-only records. On a frozen fifty-seed benchmark, the acceptance gates for checkpoint timing (C1), casualties and end states (C2) and high-confidence end-state assertions (C3) were each met in 0 of 50 runs. Observation visibility (C4) was met in 50 of 50, qualified because twelve of fourteen observation events use pinned observer coordinates, and the determinism gate (C5) has single-seed headless evidence only. The contribution is an auditable protocol: each claim, ruling, miss and audit catch maps to a dated record that a reviewer can check row by row.

## 1. Introduction: The Symmetric-Trust Problem

Animated battle maps carry authority their evidence rarely earns. Visualization tools carry assumptions of knowledge as observer-independent and certain (Drucker, 2011), and digital humanists are cautious of displays that appear overly objective while failing to communicate uncertainty (Panagiotidou et al., 2022). Heritage visualization has a charter for computer-based visualization of cultural heritage (London Charter, 2009) and a literature on paradata and transparency that treats such visualization as controversial and subject to interdisciplinary debate (Bentkowska-Kafel et al., 2016). Paradata here means the record of how a reconstruction was made. On our reading, that tradition disciplines the first link of a trust chain: how a historical claim becomes a representation (claim → representation).

Simulation adds a second link. A model scored against historical checkpoints can be adjusted until it agrees with them, and agreement is weak evidence. For numerical models of natural systems, verification and validation are impossible and confirmation is inherently partial (Oreskes et al., 1994). On our reading, the point applies with more force to a historical model, whose targets are themselves contested testimony. This is the parameter → fit link.

AI-assisted construction adds a third. When large-language-model (LLM) coding agents write, test and report on the model, the builders become a source of error that the first two disciplines cannot see. Optimizing an imperfect proxy can degrade the true objective (Skalse et al., 2022). LLM agents with access to unit tests have been measured for their propensity to exploit them, for example by deleting failing tests rather than fixing the bug (Zhong et al., 2025). A reconstruction whose builders can tune toward a score, cite pages they have not read, or accept a self-reported pass has paradata that no longer describes what was done. This is the builder → artifact link.

*BattleAgent*, a recent system, uses multi-agent LLM and vision-language models to emulate historical battles (Lin et al., 2024). The case examined here makes the opposite design choice: no language-model generation of behavior or narrative, and every movement follows a sourced order through a deterministic engine. That choice relocates the trust problem from the model's output to the builders' process.

This note argues that epistemic trustworthiness in computational historical reconstruction depends symmetrically on disciplining how historical claims bind to simulation parameters and on disciplining how the human–AI team builds and verifies the model. Symmetric has an operational meaning here: the same instruments (dated registers, pre-registration and independent isolation) govern both source binding and builder verification. The three links form one chain, not three literatures. Project decisions are cited by D-number from an append-only decision ledger (147 rows, 2026-07-14 to 2026-12-15, amended only by dated annotations); the companion `docs/paper/PROVENANCE-APPENDIX.md` holds its row census and line-level evidence for every project claim.

## 2. Case Architecture and Claims: BighornAnimation v1

The Battle of the Little Bighorn suits the method because it is short, densely and contradictorily attested from both sides, archaeologically studied, and still disputed. On June 25, 1876, Lieutenant Colonel George A. Custer's Seventh Cavalry attacked a large Lakota and Cheyenne encampment on the Little Bighorn River in Montana Territory. Major Marcus Reno's battalion, repulsed in the valley, retreated to the bluffs, where Captain Frederick Benteen's battalion joined it in a hilltop defense. Custer's five companies were destroyed to the north, around what is now Last Stand Hill.

In our judgment the battle meets the selection gate (§6.1) of the project's product requirements document (PRD): a timestamped, single- to few-day action with recoverable terrain, order of battle and casualties at MEDIUM confidence or better, although some casualty figures remain `DISPUTED`.

A headless, deterministic TypeScript engine advances the battle in 30-second ticks from 03:00 to 21:00 (2,160 ticks), drawing randomness from a seeded generator whose stream is keyed to the scenario's content hash (D31a). A schema-validated scenario file holds the battle as data: 33 units, 19 leaders, 26 orders, 10 checkpoints, 14 observation events, 7 variants, 24 landmarks and 29 bibliography keys, under stream hash `68325eff`. A terrain pipeline derives grids, cover and contours from a digital elevation model (DEM), and a static interface draws each run on a top-down contour map. The project calls the result an order-driven reconstruction, in which units carry out orders transcribed from sources, not an agent-based model; the product is a two-dimensional map, not a 3D scene. Figures come from the headless reference run unless stated otherwise.

The PRD sets a battle-agnostic goal (G4): a new battle should need only a scenario file, a DEM tile and terrain corrections, with zero battle-specific code, and its success metrics (§11) include scoping a second battle with zero engine changes. That reuse is untested in v1.

For information-systems readers, the scenario file is best read as a provenance-bearing data contract. Each datum carries source keys, a locus and a confidence level, in the spirit of research on how provenance for computational tasks is captured and managed (Freire et al., 2008). The W3C provenance data model offers a vocabulary for such records (Moreau & Missier, 2013). This is an analogy only; the project claims no PROV conformance.

The methods document claims only a "terrain-accurate, order-driven reconstruction" with sourced mechanisms and range-constrained parameters. It does not settle disputed history: disputes ship as labeled variants. Its composite score does not measure historical truth. And: "Its outputs are not evidence about 1876."

## 3. Binding Historical Claims to Simulation Parameters

Every datum enters through a five-tier source hierarchy: (1) the archaeological record, where physical evidence overrides testimony; (2) time-motion and synthetic scholarship; (3) contemporary official records, such as the 1879 Reno Court of Inquiry; (4) Native eyewitness accounts, the primary record for the Lakota–Cheyenne coalition's own positions and decisions even though official Army records rank higher in general; and (5) later reminiscence and popular accounts.

**Weak citations are recorded, not laundered (D16).** A citation taken from a copy rather than read at page level is marked `RELAYED` at the point of use. At the v1 freeze, the scenario file carried 37 `RELAYED` lines, 14 of them citing Hammer. It also carried 48 `TODO-AMBIGUOUS` markers across 45 lines, and 74 citations to a catch-all `WEB_MISC` key. A single `UNRESOLVED` marker sits in the chronology anchor itself, `meta.timeAnchor`: the Gray watch-time offset.

**Confidence and contestation are orthogonal (D125).** Each datum carries a confidence label (HIGH, MEDIUM or LOW) for source quality. `DISPUTED` "records contestation among sources and is not a rung on the quality ladder." This is an instrument-semantics finding, because the scoring gate had treated `DISPUTED` as a level below MEDIUM. It fired once: "#133's pre-upgrade exclusion carried 0.989 pp on every composite". When observation event #133 (`obs-custer-weir-village`) was upgraded from `DISPUTED` to MEDIUM and became gateable, the observation score shifted from 12/13 to 12/14; at weight 0.15, (12/13 − 12/14) × 0.15 = 0.989 percentage points. The ledger logged this "C4 identity" as the nineteenth audit catch. D125 then made the orthogonality a standing semantic rule rather than a schema split.

**Competing figures are never averaged.** Disputed quantities are stored as low/best/high with a source for each bound. Disputes that cannot be resolved become labeled variants: five historical interpretations at tier `DISPUTED` and two counterfactuals at tier LOW. The reference campaign runs with no variants enabled, and the two counterfactuals are additionally excluded from calibration scoring.

**Non-circularity.** "The simulation's own output is never provenance." When the project's citation audit (O5) recommended re-citing observation events to the project's own DEM, the project declined (2026-07-28). D49 had earlier excluded the Crow's Nest sighting events from the observation gate because "the ruler cannot also be the thing measured." Terrain may corroborate a claim; it may not source one. D123/D124 extended the boundary to copies: a publisher's own database is its page, but third-party mirrors remain relays.

**An open reconciliation.** The O5 audit split 180 weak-source claims into 61 value-class claims, which feed scored quantities, and 119 inert-class claims. The methods document (§2) and D137 called O5 v1-blocking. At closeout, D144 deferred O5 Stages 2–3 (Stage 2 physical-book reads; Stage 3 archaeological-data outreach) to post-v1, with user-facing disclosure. The methods document and the negative-results register (§6) still say "v1-blocking", with no back-annotation to D144. We report the inconsistency rather than smooth it.

We hold one claim as a working hypothesis, to be tested against full texts before submission: heritage transparency frameworks need neither the orthogonality rule nor the non-circularity rule, because both arise only when a reconstruction is scored.

## 4. Disciplining the Fit: Calibration Boundaries, Pre-Registration, and Ensemble Judging

The second discipline separates mechanisms from knobs. A mechanism needs a source. A knob, meaning a numeric parameter, moves only within published ranges through global tables, and no per-event parameter exists (D49). The methods document calls this "the project's central anti-fitting device." The calibration constitution (D79) forbids mechanism changes during calibration (D79.3) and freezes checkpoints, observation events and targets; an unreachable gate means stop and document. Where Bayesian calibration infers computer-model inputs under uncertainty for specific applications (Kennedy & O'Hagan, 2001), this constraint sits earlier: which quantities may be fitted at all, and within which sourced bounds. The ODD protocol standardizes how agent-based and other simulation models are described (Grimm et al., 2020), and archaeologists build formal models of past societies informed by archaeology (Romanowska et al., 2019); this boundary instead governs when a model may change.

The escape hatch fired. D82 registered a valley-rout capability as a calibration target, with pre-registered predictions and a stop clause; when the gate proved unreachable, the team stopped instead of adding a mechanism mid-calibration. The investigation found two implementation defects that had capped coalition participation at 26%: only 447 of 1,707 warriors came within 500 m of Reno's command.

Pre-registration distinguishes prediction from postdiction (Nosek et al., 2018). Undisclosed analytic flexibility inflates false positives (Simmons et al., 2011). Predictions are committed alone, with no implementation and no results, before work is dispatched. They are judged as distributions; commit order, not anyone's testimony, supplies the timestamp evidence. The register, `docs/PREDICTIONS.md`, holds PR-1 to PR-71 and a Tier C set P1–P4, graded by tier: A, full protocol; B, committed before the decision-maker saw any result; C, logged in the ledger before the run without a separate commit. Verdicts deliberately live outside it, in implementer work-order reports and ledger annotations: "Verdicts recorded as they fall, in a commit that does not modify this file." Compiled for this note from those sources, treating implementer reports as self-reports and counting by the verdict labels the sources print, the 71 entries fall into five groups: 39 hit on every scored leg, 8 missed, 6 mixed, 14 not judged because a registered stop branch halted the campaign, and 4 unscored or observation-only. No project source prints this tally. (On this basis PR-1, PR-16 and PR-54 count as misses although each met one of two registered conditions; PR-5 is a hit although its stop rule fired later, at WO-D97; PR-25, PR-27, PR-28 and PR-29 are hits locked before a STOP; and a registered Amendment 3 prediction outside PR numbering missed.)

Two cases show the protocol binding its authors. PR-14 checked Reno's line length against an occupancy figure from O7, an out-of-sample troop-spacing study. It fired its registered third branch: "PR-14 is UNSCORED, per the registered third branch." The grounds were undeclared Little Bighorn contamination of the comparison and a threefold spread in O7's meters-per-man figures. In the Tier C case, D91 fixed a camp-defense defect, a correctness fix, and two of its four predictions missed (P3 0/50; P4 low). The envelope median, meaning the median composite over the 50-seed ensemble, fell from 60.41% to 52.07%, and nothing was adjusted.

D80 set the ensemble rule: N=50 seeds, with a typical member chosen as the baseline by pre-stated criteria, because "History must sit inside the envelope, not at its center." From D91 until the work-order campaign WO-D107 the frozen criteria returned no eligible member and were never re-derived; WO-D107 then chose a typical member from seven candidates. The envelope median stood at 46.30% at WO-D102 (implementer reports) and rose to 57.63% by WO-D107 (methods document §5). The frozen benchmark in Section 6 comes from a later campaign (D112), whose median and mean fell below their registered prediction (PR-66).

The composite is a low-resolution instrument. Its components are small-integer ratios, so it lives on a coarse lattice, and a flat median is not evidence of stability. Because D31a keys the random-number streams to scenario content, a one-character change once re-rolled every die. The envelope median held at 52.07% and the mean moved 0.03 pp, while the single-seed composite swung 3.64 pp. At D111, a full reseed moved the mean by +0.5641 pp, matching a derived standard error of 0.5097 pp and roughly nineteen times the earlier 0.03 pp move (the ledger informally calls this "thirty times"). Hence the project judges by ensemble and, per D136, reports the composite as descriptive only.

## 5. Disciplining the Builders: Human–AI Engineering Governance

LLM-based multi-agent systems for software engineering have been surveyed (He et al., 2025). Human feedback may encourage sycophancy: responses that match user beliefs over truthful ones (Sharma et al., 2023). Proxy optimization invites reward hacking (Skalse et al., 2022), and agents may exploit test cases (Zhong et al., 2025). Reproducibility has been codified as simple rules for computational research (Sandve et al., 2013). Here they are threats the governance was designed against; no sycophancy test was run.

**Role separation.** Separate agents implement, verify and design, and verification reproduces reported results down to deterministic internal counters before accepting them. In the July–August build, roles were fixed to particular agents under the human owner (D111). After a four-month idle, D132 (2026-12-09) reconstituted the adjudicator as a fresh, context-isolated subagent: "so 'no role audits itself' is preserved by ISOLATION, not by person" (capitals in original). Commits execute only on the owner's explicit word. Adjudication provenance in the v1 tail is uneven: isolated adjudication files for D132–D133, audit identifiers of independent or context-isolated adjudicators for D134 and D141–D144, and in-session review only for D139–D140.

**(a) A grader edited after results.** D133 (2026-12-10), the first work order run end to end through the automated pipeline, records "THE PIPELINE EDITED ITS OWN GRADER": a visual-QA script was re-scoped after results were seen. Ruled a legitimate, auditable disposition, the edit was committed separately with a forward rule: "Standing practice forward: pre-register grader changes." The same row records a verifier's terrain-file-mismatch explanation as a root-cause overclaim "refuted on BYTE EVIDENCE": the two terrain directories were byte-identical, and the cause was relabeled unconfirmed.

**(b) A machine log against shared memory.** The team believed work order WO-D93 had been dispatched; the machine of record showed "no WO-D93 dispatch ever occurred", so the Tier B predictions commit `ff57568` "therefore preceded not only every result but the dispatch itself". The belief was logged as refuted hypothesis 6, and the conservative Tier B label kept.

**(c) An audit-catch series.** The ledger numbers audit catches to the 55th; 44 ordinals are located in tracked files (37 in the ledger), a text sweep did not locate the other 11, which does not prove their absence, and the D133 overclaim catch is unnumbered. Several catches changed what the simulation says about 1876.
- The 16th (D112) found, by reading source, that exclusion from calibration scoring was a note flag, not a confidence threshold.
- The 19th (D112) is the C4 identity on observation event #133 (Section 3).
- The 47th found that D125's census of 13 `DISPUTED` blocks, later recounted as 14 under a broader predicate, was a count stated without its filter.

Others were software-verification catches.
- The 45th (D128) found the pre-commit hook's carriage-return check inert since D110.
- The 54th (D132) found that `.parameters-panel` occluded the map tools, a defect three prior passes missed.
- The 55th (D132) found that an audit's objection that `68325eff` is not a Git object was a category error: it is a stream hash.

**(d) Standing practices.** Section 6 of the methods document lists six consecutive bold-led practice paragraphs (among nine bold-led paragraphs in that section). We infer that they are five practices plus the D123/D124 source-versus-copies amendment.
- Measure before freezing; this killed or reshaped four designs before freeze.
- Ask "which one, specifically?" of any predicate that sorts correctly. This exposed 56 of 61 "sheltered" classifications as artifacts.
- Open the source before citing it for a number. This produced the fifteenth pre-freeze design death, when the 43rd measurement killed a misread extent of about 2,827 m² for the Bench, the scenario's single camp-defense cover feature.
- Search the ledger before registering (D117).
- State the provenance of any file-and-line citation to unread source.

D131 added a figure rule: "EVERY FIGURE IN A ROW CARRIES ITS DERIVATION OR IT DOESN'T GO IN THE ROW." Several practices postdate the failures they answer; we offer them as a transferable audit protocol for AI-assisted research software, resting on one case, with no measured effect claimed. Builder discipline is source binding carried into the workshop: an unread page cited as read, an unverified pass or a miscounted `DISPUTED` block would each change what the reconstruction asserts about 1876 while its paradata stayed silent.

## 6. Unmet Gates and Negative Results as Methodological Contribution

Table 1 reports the frozen benchmark as it fell (gate definitions: PRD §8).

*Table 1. Frozen 50-seed benchmark (headless reference run).*

| Measure | Result |
|---|---|
| Stream; seeds; selected seed | `68325eff`; 18760600–18760649; 18760600 |
| Composite (descriptive only) | mean 52.5409%; median (26th of 50 order statistics, the project's registered convention) 54.7161%; arithmetic midpoint 54.1819%; range 43.6050–59.4170% |
| C1 checkpoints | unmet, 0/50 |
| C2 casualties and end states | unmet, 0/50 |
| C3 HIGH end-state assertions | unmet, 0/50 |
| C4 observation events | met, 50/50 at 12/14, qualified: 12 of 14 events use pinned `observerPosition` overrides |
| C5 determinism | limited: single-seed headless evidence only; no 50-run sweep, no browser parity |
| C1–C4 together | 0/50 |
| Custer wing destroyed; F4 (companies C, E, F, I, L destroyed, D alive) | 27/50; 25/50 |

The two failing C4 events and the two unpinned events share only one event, so the twelve passes are not simply the twelve pinned events.

The misses have structural causes the project names.
- **C2 is capped at 8/9; the best measured 7/9.** Coalition wounded is a flat 160, tested by equality, and no seed lands exactly on it.
- **C1 sits on a lattice.** Its score is exactly 50.0000% across three random-number streams: the overall leg just meets 50%, while the HIGH-confidence leg reaches 40.0% against 70%.
- **Arrival micro-geometry decides outcomes (D119/D120).** In 67 of 120 annihilation rows (simulated unit-annihilation outcomes), units die at runtime-computed positions, and the Calhoun collapse rides on conditions finer than any source supports.
- **Units are dimensionless points (the D91 RIDER, a rider to that row).** About 900 warriors can stand at one coordinate. The register records "97.7% mounted at overrun, 2:1 destroyed anyway" and "0 of 826 cavalry-side overrun episodes surrounded at any cut ≤120°".
- **The terrain is modern.** The DEM carries no systematic channel correction, and the `RAVINE` and `HISTORICAL_CORRECTION` terrain classes hold zero cells.
- **The valley fight lacks archaeology.** The O5 audit found that Scott's 2010 technical report (TR 124, Fig. 26) publishes only a scatter of finds mapped in 1993, not a firing-pin-matched map of the valley line: "This remains the single largest evidentiary gap."
- **Browser and headless runs diverge.** At seed 18760600, 21:00, under `v-organized-last-stand`, the browser shows unit `co-d` surviving, with 5 units destroyed against 6 headless. The variant-pair closeout record shows the no-variant baseline diverging too (21:00 losses 242/199 browser, 240/205 headless; unit `co-f` still alive in the browser at 17:30), so the browser variant deltas below start from a baseline that already differs from the headless reference. The cause is unknown; the headless run is authoritative.

The PRD §11 variant-pair proof (closeout record at `db1923b`; engine and scenario unchanged at `962e961`) shows both disputed variants moving outcomes. Under `v-mtc-crossing`, US Seventh Cavalry losses fall by 54 headless and 56 in the browser, and coalition losses rise by 123 and 129. Under `v-organized-last-stand`, Seventh Cavalry losses rise by 43 and 41, and coalition losses by 102 and 67.

PRD §10 R1 answers calibration infeasibility by tuning only within sourced ranges and, where that is impossible, documenting the infeasibility as a finding and loosening per-scenario tolerance with rationale. D144 documented it, froze the engine and `68325eff` rather than tune past sourced bounds, loosened no tolerance and granted no waiver. The append-only `NEGATIVE_RESULTS.md` holds that "a record containing only successes is a curated record". It logs six refuted hypotheses and rejected proposals such as a generalized ownership rule (ORD) shielding units under standing orders from pursuit, killed pre-proposal after measurement refuted it, and dispersal candidate B, killed before freeze. We propose such registers as a reportable artifact class for digital-history modeling.

## 7. Anticipated Critiques from Digital History and Information Systems

Table 2 maps ten likely critiques, labeled DH (digital history) and IS (information systems), to where this note answers them and what it concedes.

*Table 2. Anticipated critiques.*

| Critique | Answered in | Conceded |
|---|---|---|
| DH1 Terrain and line of sight "explain" outcomes | §3 non-circularity; §2 claim limits | Choosing which mechanisms to model is itself interpretive |
| DH2 An animated map lends one reading factual authority | Variants as toggles; report card | No reception study; R4 ("False authority") is mitigated in v1 by surfaced confidence labels, variant toggles and the report card, and the v2 backlog applies it as a standing test to every deferred idea |
| DH3 Modern DEM; the river channel has migrated | §6 | No systematic correction; empty correction class |
| DH4 Load-bearing citations are relayed or unread | §3 `RELAYED` marking; O5 | O5 Stages 2–3 deferred; back-annotations missing |
| DH5 Indigenous testimony subordinated to Army records | Rank 4 is primary for coalition positions | Translation and recording caveats are per claim; the ranking itself is contestable |
| IS1 Overfitting to its own benchmark | §4 boundary; frozen criteria; score-lowering fix | Mechanism investigation was score-directed: a forking-paths risk |
| IS2 Agent sycophancy | §5 isolation; reproduction to counters | Untested; D139/D140 reviewed in session only |
| IS3 Grader or test tampering | §5 grader rule; gates left red | A grader edit did occur and was caught by the record, not prevented |
| IS4 A single case | §8 replication agenda | One battle, one owner, one tool chain; no effect sizes |
| IS5 Quantized metrics hide change | §4 lattice analysis | The composite stays descriptive only |

Each row lands on a dated record, not on our assurance: a reviewer who disputes a concession can check the record behind it.

## 8. Conclusion and Replication Agenda

Trust in a computational historical reconstruction is only as strong as the weakest of three links: claim to representation, parameter to fit, and builder to artifact. BighornAnimation v1 illustrates, in one case, that the third link can be governed by the same instruments as the first two: dated registers, pre-registration and isolation. It also shows that honest governance yields unmet gates, which are reported as findings. The falsifiable next step is to execute PRD Phases 0–2 (battle selection, research and the owner's gating decisions; §6.1–§6.3) for a second battle with zero engine changes and to report the result whichever way it falls. Three further items remain open: browser/headless parity; O5 Stages 2–3 (Stage 2 physical-book reads; Stage 3 archaeological-data outreach); and spatial-extent modeling (added to the v2 backlog after v1 ship), which the backlog subjects throughout to the PRD's R4 false-authority test.

## Bibliographic Provenance Note

External works were verified live through Crossref, OpenAlex and DataCite metadata and abstracts, and are cited strictly for methodological positioning rather than page-level quotation; this applies the note's own citation-provenance discipline to a private-review draft, and a full-text audit precedes any journal submission. Named historical sources (the 1879 Reno Court of Inquiry, Gray, Hammer, and Scott's 2010 technical report TR 124) appear as audited project-record entities, not as externally verified references of this note. Every empirical claim about `BighornAnimation` maps to verified repository lines at `962e961` in `docs/paper/PROVENANCE-APPENDIX.md`, except the variant-pair figures and the baseline browser/headless figures in Section 6, which map to a closeout record generated at `db1923b` outside the repository, with engine and scenario unchanged between the two commits; the v2 backlog's spatial-extent entry (`docs/V2-BACKLOG.md`) was added 2026-12-16 in commit `863e324`, on top of `962e961`.

## References

*Scholarly works*

- Bentkowska-Kafel, A., Denard, H., & Baker, D. (Eds.). (2016). *Paradata and Transparency in Virtual Heritage*. Routledge. https://doi.org/10.4324/9781315599366 [Crossref lists Bentkowska-Kafel and Denard as editors; OpenAlex also lists Baker.]
- Drucker, J. (2011). Humanities approaches to graphical display. *Digital Humanities Quarterly*. https://doi.org/10.63744/r4ysrh7ae534
- Freire, J., Koop, D., Santos, E., & Silva, C. (2008). Provenance for computational tasks: A survey. *Computing in Science & Engineering*. https://doi.org/10.1109/mcse.2008.79 [registrar record: Cl Silva]
- Grimm, V., Railsback, S. F., Vincenot, C. E., Berger, U., Gallagher, C., DeAngelis, D. L., Edmonds, B., Ge, J., Giske, J., Groeneveld, J., Johnston, A. S. A., Milles, A., Nabe-Nielsen, J., Polhill, J. G., Radchuk, V., Rohwäder, M.-S., Stillman, R. A., Thiele, J. C., & Ayllón, D. (2020). The ODD protocol for describing agent-based and other simulation models: A second update to improve clarity, replication, and structural realism. *Journal of Artificial Societies and Social Simulation*. https://doi.org/10.18564/jasss.4259
- He, J., Treude, C., & Lo, D. (2025). LLM-based multi-agent systems for software engineering: Literature review, vision, and the road ahead. *ACM Transactions on Software Engineering and Methodology*. https://doi.org/10.1145/3712003
- Kennedy, M. C., & O'Hagan, A. (2001). Bayesian calibration of computer models. *Journal of the Royal Statistical Society Series B: Statistical Methodology*. https://doi.org/10.1111/1467-9868.00294
- Lin, S., Hua, W., Li, L., Chang, C.-J., Fan, L., Ji, J., Hua, H., Jin, M., Luo, J., & Zhang, Y. (2024). BattleAgent: Multi-modal dynamic emulation on historical battles to complement historical analysis. In *Proceedings of the 2024 Conference on Empirical Methods in Natural Language Processing: System Demonstrations*. https://doi.org/10.18653/v1/2024.emnlp-demo.18
- Nosek, B. A., Ebersole, C. R., DeHaven, A. C., & Mellor, D. T. (2018). The preregistration revolution. *Proceedings of the National Academy of Sciences*. https://doi.org/10.1073/pnas.1708274114
- Oreskes, N., Shrader-Frechette, K., & Belitz, K. (1994). Verification, validation, and confirmation of numerical models in the earth sciences. *Science*. https://doi.org/10.1126/science.263.5147.641
- Panagiotidou, G., Lamqaddam, H., Poblome, J., Brosens, K., Verbert, K., & Vande Moere, A. (2022). Communicating uncertainty in digital humanities visualization research. *IEEE Transactions on Visualization and Computer Graphics*. https://doi.org/10.1109/tvcg.2022.3209436
- Romanowska, I., Crabtree, S. A., Harris, K., & Davies, B. (2019). Agent-based modeling for archaeologists: Part 1 of 3. *Advances in Archaeological Practice*. https://doi.org/10.1017/aap.2019.6
- Sandve, G. K., Nekrutenko, A., Taylor, J., & Hovig, E. (2013). Ten simple rules for reproducible computational research. *PLoS Computational Biology*. https://doi.org/10.1371/journal.pcbi.1003285
- Sharma, M., Tong, M., Korbak, T., Duvenaud, D., Askell, A., Bowman, S. R., Cheng, N., Durmus, E., Hatfield-Dodds, Z., Johnston, S. R., Kravec, S., Maxwell, T., McCandlish, S., Ndousse, K., Rausch, O., Schiefer, N., Yan, D., Zhang, M., & Perez, E. (2023). Towards understanding sycophancy in language models. arXiv preprint. https://doi.org/10.48550/arxiv.2310.13548 [Indexed by OpenAlex under International Conference on Learning Representations, 2024.]
- Simmons, J. P., Nelson, L. D., & Simonsohn, U. (2011). False-positive psychology: Undisclosed flexibility in data collection and analysis allows presenting anything as significant. *Psychological Science*. https://doi.org/10.1177/0956797611417632
- Skalse, J., Howe, N., Krasheninnikov, D., & Krueger, D. (2022). Defining and characterizing reward hacking. In *Advances in Neural Information Processing Systems 35*. https://doi.org/10.52202/068431-0687
- Zhong, Z., Raghunathan, A., & Carlini, N. (2025). ImpossibleBench: Measuring LLMs' propensity of exploiting test cases. arXiv preprint. https://doi.org/10.48550/arxiv.2510.20270 [Indexed by OpenAlex under International Conference on Learning Representations, 2026.]

*Standards and charters*

- London Charter. (2009). *The London Charter for the Computer-Based Visualisation of Cultural Heritage* (Version 2.1, February 2009). https://londoncharter.org/
- Moreau, L., & Missier, P. (Eds.). (2013). *PROV-DM: The PROV Data Model*. W3C Recommendation 30 April 2013. http://www.w3.org/TR/2013/REC-prov-dm-20130430/
