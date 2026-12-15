# Little Bighorn 1876 scenario

This is the v1 scenario README required by PRD §6.7 ("scenario README with source
list and known weaknesses"). It describes the frozen scenario as it stands at
`db1923b`. It does not change it.

*Revision note (2026-12-15): this file replaces the O1-era README last committed
at `d6b1da2` (2026-07-14). That version said every unresolved issue was itemized
in the root `codex-report.md`. That file's `## AMBIGUITIES` section lists the
O1-era items without using the literal `TODO-AMBIGUOUS` tag. It is a historical
O1 record, not the current inventory. The verified in-file count is given in §5.
No content of `scenario.json` was changed by this revision.*

## 1. Scenario identity and frozen v1 baseline

| Item | Value |
|---|---|
| Scenario id | `little-bighorn-1876` (`meta.title` "Battle of the Little Bighorn", date 1876-06-25, schema 0.3) |
| Frozen content stream | `68325eff` |
| `scenario.json` SHA-256 | `e15627df84a9293019001da17734601e502ec799d07b753fa137fde9e13fc908` |
| Scenario clock | 03:00–21:00, `tickSeconds` 30, so 2,160 ticks |
| Reference campaign | D112: seeds 18760600–18760649 (50 seeds), default parameters, no variants |
| Selected baseline | D80 selection, seed 18760600 |
| Accuracy payload | `public/accuracy/d139.json` (input digest `3893841a9a9cc154e510a58a850e5bfb8b63a89d70d359af679ecfed3bf691ed`, reference revision `04bbea4`, campaign D112) |

Record counts were read directly from `scenario.json` at `db1923b`:

| Record | Count |
|---|---:|
| Sides | 2 (`us-7th-cavalry`, `lakota-cheyenne-coalition`) |
| Leaders | 19 (11 US, 8 coalition) |
| Units | 33 (16 US, 17 coalition, including six camps and the pony herd) |
| Orders | 26 |
| Checkpoints | 10 |
| Observation events | 14 |
| Variants | 7 |
| Terrain landmarks | 24 |
| Cover features | 1 (`bench`) |
| Weapons | 6 |
| Tactics profiles | 3 |
| Bibliography keys (`meta.bibliography`) | 29 |

Calibration weights in `calibration.scoring`: checkpoints 0.35, casualties 0.25,
end states 0.25, observations 0.15.

Upstream references:

- `docs/TRANSCRIPTION-DECISIONS.md` is authoritative on transcription conflicts.
- `docs/research/little-bighorn-research.md` holds historical tables A–K.
- `docs/research/O5-RESOURCE_Citation Verification Research.md` is the O5
  citation-verification deliverable.
- `docs/research/O5-TRANSCRIPTION-SPLIT.md` classifies the 180 weak-source claims
  (61 value-class, 119 inert-class).
- `docs/O4-CORRECTIONS.md` and `docs/o4-corrections-data.json` cover river,
  timber and village geometry.
- `docs/METHODS.md` covers the source hierarchy, the confidence semantics and the
  threats to validity in §7.
- `docs/IMPLEMENTATION_HISTORY.md` holds the ruling for every D-number cited here.

## 2. Source list and evidentiary tiers (O1–O5)

Tiers follow the O5 deliverable's own bibliography, which marks each work as
consulted directly or RELAYED. The scenario's `meta.bibliography` tags only six
keys "RELAYED in O5" (`SCOTT1989`, `DONOVAN2008`, `UTLEY`, `LIBBY1920`,
`HARDORFF`, `SCHULTZ1926`). O5 also treats Gray, Michno, Fox, Graham and Hammer
as relayed, and the tiers below follow O5.

### 2.1 Directly consulted primary and publication-grade sources

- **1879 Reno Court of Inquiry**, official record (Graham-prepared transcript;
  Library of Congress 2011525466; UW-Madison digital transcript). Consulted
  directly for Benteen's testimony with the verbatim Cooke note, the summary of
  Reno's conduct, and the deployment testimony (troopers "five to 10 yards
  apart", every fourth man a horse-holder). Key `RCOI`.
- **Douglas D. Scott (2010)**, *Uncovering History*, NPS Midwest Archeological
  Center Technical Report No. 124. Consulted directly for its front matter, table
  of contents, figure list, Fig. 26 caption and extraction-failure finding only.
  Key `SCOTT2010`.
- **Douglas D. Scott (2010)**, *Investigating the Oxbows and Testing Metal
  Detector Efficiency* (NPS). Consulted directly.
- **NPS Historical Handbook, *Custer Battlefield***, consulted directly for the
  ammunition load and battalion organization. Also consulted directly were the
  NPS pages *Custer's Last Message*, *Reno's Battalion* and *Miniconjou and
  Itazipco*. Key `NPS`.
- **USGS 3DEP 1/3 arc-second DEM** (`terrain.dem`, 10 m resolution) is the
  modern terrain base.
- **USGS GNIS official feature names** (key `USGS_GNIS`). They are cited by
  `reno-hill`, `calhoun-hill` and `last-stand-hill`, all HIGH. D124 granted two
  further landmark tier changes from GNIS records: `weir-point` MEDIUM→HIGH
  (`gaz_id 778173`) and `deep-ravine` MEDIUM→HIGH (`gaz_id 1956270`). These are
  inert bytes that touch no score path, and D124 queued them to ride the next
  data break. D144 (Chuck's 2026-12-15 v1 closeout ruling) defers them past v1
  so that stream `68325eff` stays byte-identical. Both landmarks still read
  MEDIUM in `scenario.json`. The landmark `weir-point` is distinct from the
  checkpoint `cp-weir-point`, which D112 raised MEDIUM→HIGH.
- **1876 channel reconstruction (O4)** in `docs/O4-CORRECTIONS.md` and
  `docs/o4-corrections-data.json`. The NPS Geologic Resources Inventory (2011,
  KellerLynn) was read in full during O4. Its Martin (2010) finding licenses the
  DEM-derived thalweg as an 1876 meander-belt proxy. The 1891-versus-modern
  meander shifts near the Garryowen loop and Ford B carry LOW flags.
  `terrain.historicalCorrections` declares `river-1876-channel` from this work,
  but METHODS §7 states that no systematic terrain correction has been applied.
  See §5.
- **Red Horse accounts**: the 1877 testimony forwarded by Col. W. H. Wood at
  Cheyenne Agency, and the 1881 pictographic account to Dr. C. E. McChesney. They
  were read through published reproductions (History.com, Wikipedia, and an NVCC
  primary-source reproduction), not original manuscripts. Keys `RED_HORSE_1877`
  and `RED_HORSE_1881`.

### 2.2 RELAYED and UNRESOLVED Stage 2 items

O5 Stage 2 calls for direct reads of physical books
(`O5-RESOURCE_Citation Verification Research.md`, lines 141–144; access register
lines 173–176). None of these reads has been done. D137 (2026-12-12) recorded
them as open and v1-blocking. D144 (2026-12-15) amends Chuck's 07-22 O5 v1 gate
and defers Stage 2 to post-v1. D144 (Chuck, 2026-12-15) is recorded in
`docs/IMPLEMENTATION_HISTORY.md`. A dated annotation on D137 cites it, and the
original 2026-12-12 row is preserved in Git at `db1923b`. The deferral closes
nothing: the items stay open and disclosed, and none is recorded as upgraded.

- **John S. Gray, *Custer's Last Campaign* (1991), key `GRAY1991`, O5 B4.**
  Gray's timing baseline is Lt. George D. Wallace's watch set to Chicago time,
  not local sun time. This is known through the CBHMA/Heier review and
  HistoryNet, which are relays. The exact watch-time offset in minutes is
  **UNRESOLVED**. The minute-level valley times are **RELAYED**, and the
  valley-fight page range has not been read at all. `meta.timeAnchor`
  encodes no sun-time offset. Its derived figures (~65–66 min geometric; Wagner's
  57 min was St. Paul time) are recorded as estimates, not data.
- **Gregory Michno, *Lakota Noon* (1997), key `MICHNO1997`, O5 B3 and B6.**
  - B3: the p. 105 "Bench" attribution is **RELAYED and likely misattributed**.
    "Bench" is absent from the book's index, and p. 105 probably falls beyond the
    valley fight. The `bench` cover feature was downgraded to LOW at D111.
  - B6: the village dimensions and circle positions on pp. 17–19 are **RELAYED**
    through a detailed review that quotes Michno. They are not read at page level.
- **Kenneth Hammer, *Men With Custer*, O5 A-OOB.** There is no `HAMMER`
  bibliography key, and the title string does not appear in `scenario.json`.
  Hammer appears only in provenance notes, on **14 lines**, and every one says
  the exact company strength "remains RELAYED to Hammer" (7 of them add "not
  consulted at page level"). Company-scale strength, the 100-round carbine load
  and the 24-round revolver load are supported by publication-grade sources. The
  exact per-company figures are not.

### 2.3 Other secondary, relayed and model-method tiers

- **RELAYED secondary works**, per the O5 bibliography:
  - Scott et al., *Archaeological Perspectives* (1989), `SCOTT1989`. The ~3%
    extraction figure and the "268 dead / 55 wounded (p. 244)" figure reach the
    project through secondary channels.
  - Richard A. Fox, *Archaeology, History, and Custer's Last Battle* (1993),
    `FOX1993`.
  - James Donovan, *A Terrible Glory* (2008), `DONOVAN2008`.
  - Robert Utley, *Cavalier in Buckskin* and *The Lance and the Shield*, `UTLEY`.
  - W. A. Graham, *The Custer Myth*, `GRAHAM`.
  - O. G. Libby, *The Arikara Narrative* (1920), `LIBBY1920`.
  - Richard G. Hardorff's compilations, `HARDORFF`.
  - James Willard Schultz, *William Jackson, Indian Scout* (1926), `SCHULTZ1926`
    (O5 B2). The ">500 warriors against Reno" figure is a modern gloss, not
    Jackson verbatim, and is **CONFIRMED-WEAK / RELAYED**.

  Fourteen leader notes say that O5 found the biographical underpinnings "clean
  against Utley and Donovan, both RELAYED at page level". Their numeric ratings
  are subjective model parameters (STRUCTURALLY-INELIGIBLE).
- **Other cited keys**:
  - Scott (1987), `SCOTT1987`
  - Hedren (1973), `HEDREN1973`
  - Terry's 1876 order, `TERRY1876` (Annual Report of the Secretary of War 1876,
    p. 462)
  - Reno and Benteen reports, `RENO_RPT` and `BENTEEN_RPT`
  - Godfrey's account, `GODFREY`
  - Tertiary and popular sources: `HMDB`, `WIKI`, `HISTNET`, `WFHN`,
    `BRITANNICA` and `HISTORY_COM`
- **`[CAL]` engine parameters** move during calibration and are not historical
  claims (`meta.notes`). `[REVIEW]` marks values awaiting owner review.
- **D14 model decompositions** are model method, not sourced values:
  - warrior bands drawn from the circle pools
  - per-circle lodge and population splits (lodge-proportional)
  - fractional per-company casualty splits

  O5 flags the fractional precision as precision inflation.
- **`WEB_MISC`** covers forum, relay and other low-tier material. It is weak per
  D16 and is never treated as upgraded evidence. It is cited 74 times.

### 2.4 Weak or unupgraded items

These are not all `WEB_MISC`-keyed.

- **O5 B5, the "225-yard" skirmish line: CONFIRMED-WEAK.** O5 traced the figure
  to `WFHN`. No publication-grade source gives it, and the RCOI spacing testimony
  contradicts it. `scenario.json` contains no "225" frontage. Its only "yard"
  strings are Varnum's 800–1,200-yard range quote on the foothills landmarks. The
  `reno-skirmish-line` landmark is LOW, APPROX and marker-derived.
- **O5 B1, pony herd: measurement mismatch confirmed.** The 2,000–3,000 figure
  measured the herd visible at dawn, partly conflated with the warrior count.
  The ~15,000–25,000 figures measure the total herd. D112 split them. The
  `pony-herd` unit holds the total herd at 15,000/15,000/25,000, LOW (`NPS`
  interpretive total; `HISTNET` relay for the high bound). The dawn subset moved
  to the Crow's Nest observation event. No peer-reviewed herd census exists.
- **Coalition killed: 36 / 60 / 136** (low / best / high, one source per bound,
  never averaged). Coalition wounded is 160 flat (Red Horse 1877). The 300 figure
  was removed as the discredited bound. One testimony (Red Horse) supplies both
  the killed high and the wounded figure.

### 2.5 Group C: the archaeological gap

No publication-grade, firing-pin-matched cartridge-distribution map of Reno's
valley skirmish line exists in the open literature. The fuller valley collection
is Jason Pitsch's, held privately on his own land. Scott (2010) Technical Report
124, Fig. 26, publishes only a scatter of Pitsch finds mapped in 1993. That
plotted subset reached the NPS Midwest Archeological Center GIS. O5 calls this
the single largest evidentiary gap. Stage 3 (outreach to the NPS Midwest
Archeological Center for the Fig. 26 GIS layer, and to Pitsch for the
collection) has not started. D144, the same 2026-12-15 ruling, defers it
post-v1.

## 3. 50-seed calibration results and standing findings

All figures are for stream `68325eff`, seeds 18760600–18760649. They were
recomputed from `public/accuracy/d139.json` and agree with D136 and D139.

### 3.1 Composite (descriptive only, D136)

- Mean composite: **52.5409%**.
- Floor-quantile median: **54.7161%**. This is the sorted value at zero-based
  index ⌊50/2⌋ = 25, and it is seed 18760600's composite. The arithmetic midpoint of
  the two central values is 54.18%.
- Range: 43.61%–59.42%. No seed passes overall.
- The five-company Custer wing (C/E/F/I/L) is wholly destroyed (non-null
  `wingDestructionTick`) in **27/50** runs.
- F4 (those five destroyed and `co-d` alive, `completeWing`) holds in **25/50**.
  Seeds 18760617 and 18760637 account for the difference: `co-d` is destroyed in
  both.

### 3.2 PRD §8 gates under D136 (D78 thresholds unchanged)

| Gate | Requirement | Pass frequency | Detail |
|---|---|---:|---|
| C1 Checkpoints | ≥70% HIGH and ≥50% overall | **0/50** | 2/5 HIGH and 5/10 overall in every run |
| C2 Casualties | both sides' killed and wounded bands, exact flagship end states | **0/50** | best 7/9; each side's wounded band 0/50 |
| C3 End states | every HIGH assertion by its minute | **0/50** | best 5/13 |
| C4 Observations | ≥80% of HIGH/MEDIUM events | **50/50** | 12/14 in every run |
| All four | | **0/50** | |

- **C2 ceiling.** D112 set coalition wounded to 160 flat, an equality test
  rather than a band. That capped C2's reachable maximum at 8/9 until a source
  with a wounded range is found. D122 ruled RUN-253 on the US side (268/52 →
  253/52, applied at D127, composite equal on all 50 seeds). It did not lift the
  ceiling.
- **C4 is one shared exam.** It is a single movement-only exam (`examSeed`
  18760625), not 50 independent passes. The two failing items are
  `obs-custer-weir-village` and `obs-cheyenne-custer-column`. Separately, 12 of
  the 14 events carry a pinned `observerPosition` override; the two without one
  are `obs-village-reno-advance` and `obs-cheyenne-custer-column`. A dated
  re-scope in PRD §11 (2026-08-07) moved the Crow's Nest visibility moment off
  the map and onto the accuracy report card as reported content. Both ends of
  its sightline lie outside the rendered terrain frame, and the C4 exam carries
  the moment: the scouts see the herd, and Custer does not under the 0.5 haze
  factor. The same annotation records that the pinned overrides mean the exam
  raycasts from coordinates rather than unit markers.
- **C5 determinism.** The only evidence is prior single-seed headless evidence:
  `engine/tests/m4a-gates.test.ts` F1 (same-seed identity at seed 18760625) and
  the D134 headless save/load check. There was no 50-run C5 sweep, and no browser
  parity is claimed.

### 3.3 Standing structural findings

- **D118: five-relation adjacency inconsistency.** This is a standing finding
  from the steady-shelter ruling; no fix was promoted.
- **D119: bout-order sensitivity.** Sequential resolution against a mutating
  morale field is design. Under snapshot semantics the Calhoun collapse
  disappears: 52 annihilation bouts become zero. The order's only warrant is
  first-contact chronology, and it moves the mean by 2.27 pp across arrangements.
- **D120: halt-geometry sensitivity.** Giving objectives 150–300 m of extent
  deletes the Calhoun collapse rather than degrading it. 67 of 120 committed
  annihilation rows (55.8%) die at runtime-computed positions. D119 and D120
  together form the **arrival-micro-geometry** family. The historical outcome
  rides on conditions finer than anything the scenario declares or any source
  could support.
- **D131: the n/2n checkpoint lattice.** C1 sits at exactly 50.0000% across three
  streams. This is METHODS' low-resolution clause, visible in the raw data.

### 3.4 v1 disposition (PRD §10 R1)

PRD §6.7 lists "calibration gate met" as a ship condition, and C1–C3 are not
met. Under D144, Chuck's 2026-12-15 v1 closeout ruling, v1 ships with the
engine and the `68325eff` scenario frozen. The alternative was tuning past
sourced bounds, which R1 warns against. The unmet gates are disclosed rather
than waived. No tolerance was loosened: D136 keeps D78's original gates and
thresholds, and any tolerance change needs Chuck's written D79 ruling. D144
(Chuck, 2026-12-15) is recorded in `docs/IMPLEMENTATION_HISTORY.md`. A dated
annotation on D136 cites it, and the original 2026-12-12 row ("No ... v1
release approval") is preserved in Git at `db1923b`.

## 4. Scenario variants, and browser versus headless results (D134)

There are seven variants, all with empty `excludesVariantIds`. Exclusion groups
are noted in provenance.

| Variant | Kind | Tier | Proponents and summary |
|---|---|---|---|
| `v-mtc-crossing` | historical interpretation | DISPUTED | Utley (older view). Yates's Ford B probe becomes a CHARGE across Ford B, and an E/F ford checkpoint is added near minute 780. The baseline is the feint reading. |
| `v-organized-last-stand` | historical interpretation | DISPUTED | Traditional accounts. Adds `us-cav-laststand` to C/E/F/I/L and extends their DESTROYED deadline from minute 840 to 870. |
| `v-c-company-split` | historical interpretation | DISPUTED | Pre-Fox theory. Company C is halved and `co-c-det` joins the Yates wing. |
| `v-deep-ravine-ssl` | historical interpretation | DISPUTED | Michno. Adds an E Company terminal checkpoint on the South Skirmish Line near 45.569, -107.424. |
| `v-weir-ordered` | historical interpretation | DISPUTED | RCOI ordered-versus-initiative dispute. Reno issues Weir's advance, with 5 min transmission. |
| `v-reno-holds-timber` | counterfactual | LOW | Removes `reno-mount` and `reno-retreat`, adds a timber HOLD and removes the Reno Hill checkpoints. Excluded from calibration scoring. |
| `v-benteen-prompt` | counterfactual | LOW | Benteen's order delay goes from 15 to 3 min and Kanipe/Martini transmission from 25 to 15 min. Excluded from calibration scoring. |

**Browser and headless results can differ (D134, D144; METHODS §7).** All
measurements below are at seed 18760600.

- **`v-organized-last-stand` (D134).** At 21:00 the browser shows **5 units
  destroyed and the headless run 6**. The headless count is the same for a
  direct run and after a headless save/load. The difference is `co-d`, which
  survives only in the browser.
- **Baseline (D144, re-measured 2026-12-15 by the v1 variant-pair proof at
  `db1923b`).** The 21:00 destroyed roster matches: the same 5 units, C/E/F/I/L.
  The casualty totals still differ slightly:

  | Run | 7th Cavalry casualties | Coalition casualties |
  |---|---:|---:|
  | Browser | 242 | 199 |
  | Headless | 240 | 205 |

  Positions also diverge. At 17:30 `co-f` is still alive in the browser. It is
  destroyed at tick 1786 in the browser and at tick 1724 (17:22) headlessly.
- **`v-mtc-crossing`.** It matches headless at every captured tick (16:01 and
  21:00).

**The cause is unknown.** The D134 terrain-loader comparison found no input or
decoding difference, and no save/load determinism defect was demonstrated.
**The headless engine run is authoritative.** Full browser/headless parity is
deferred to v2. The product shows the same note beside its destroyed-unit
readout.

## 5. Known historical and modeling weaknesses

The research could not establish the following at MEDIUM confidence or better,
and v1 does not resolve them:

- **The Crow's Nest coordinate.** The real Wolf Mountains overlook is on private
  land, and the published visitor marker is not the vantage. D60 ruled the
  coordinate at (45.4454, -107.1392), MEDIUM, on a crowd-sourced OpenStreetMap
  peak node corroborated by the O3-A viewshed sweep. It is not a surveyed
  historical position.
- **Custer's five companies after about 15:30.** Minute-by-minute routes and
  timing depend on Native eyewitness accounts and archaeology, because no white
  witness survived. Fox, Michno and traditional readings imply materially
  different tracks. They stay separate variants and are never averaged.
- **Native circle populations and the warrior-band model.** Lodge and population
  totals are upgraded (NPS and the EBSCO Research Starter, per O5: about 1,000
  lodges, 7,000 people, 2,000 warriors).
  Per-circle shares and the warrior-band decomposition are D14 model method
  (PRD R2). Combat resolution is sensitive to the warrior counts and firearm
  fractions selected.
- **Native casualties.** The spread is 36 / 60 / 136 killed, with 300
  discredited. Wounded is 160 flat from a single testimony, which caps C2 (§3.2).
- **1876 river and timber.** The DEM is modern and the channel has migrated. The
  O4 reconstruction is a meander-belt proxy with LOW-flagged deltas at Garryowen
  and Ford B. METHODS §7 states that no systematic terrain correction has been
  applied, and the `HISTORICAL_CORRECTION` cover class is empty. Line-of-sight
  and fording results near those reaches should be read accordingly.
- **Per-company casualty fractions.** Aggregate casualty figures are upgraded.
  The fractional per-company splits are a model method reported at more
  precision than they have.
- **Unit and objective geometry.** Units are dimensionless points (METHODS §7,
  the D91 rider). The unit-extent half remains open and was observed in the
  product: companies H and K end the day on one point. Coordinates are stored to
  more precision than the historical record supports.
- **Single-source rows.** These are carried over unchanged from the 2026-07-14
  README and were not re-checked for this revision. They include the Minneconjou
  lodge estimate, Hedren's extraction-failure rate (Scott offers a different
  sample), several leader-axis attributions, Curley's visibility, and the
  62 Henry / 27 Sharps Custer-field breakdown.

**Remaining `TODO-AMBIGUOUS` markers.** `scenario.json` contains **48**
occurrences of the literal string `TODO-AMBIGUOUS` on **45** lines. They mark
transcription gaps in provenance notes, including:

- schema-required representative units standing in for collective rows (for
  example, `co-a` for "Reno battalion" and `crow-scouts` for "Scouts")
- landmark rows with no explicit source confidence
- objective geometry not given numerically (for example "SW bluffs sweep" and
  trail waypoints)
- missing camp polygon dimensions and a noncombatant tactics profile
- missing research §H rows for McDougall, Sitting Bull and Hump

The string also appears in work orders, codex reports, engine sources,
`docs/research/O5-RESOURCING-PROMPT.md` (Appendix A extraction) and
`public/accuracy/d139.json` (provenance notes copied into the report card). None
of these is a maintained list of the open items. The markers in `scenario.json`
are the inventory.

**RELAYED markers.** `scenario.json` contains **37** occurrences of `RELAYED`, on
37 lines:

- 14 Hammer notes (§2.2)
- 14 leader notes citing Utley and Donovan
- 6 bibliography citations ("RELAYED in O5")
- 2 for the Michno Bench (B3)
- 1 in `meta.timeAnchor` (Gray, B4)

The literal word `UNRESOLVED` occurs once, in `meta.timeAnchor` (the Gray
watch-time offset).
