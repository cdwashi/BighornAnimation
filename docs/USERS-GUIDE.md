# User's Guide — Little Bighorn Battle View (v1)

**Status.** This guide covers the v1 battle view as shipped through WO-D143. Every label,
button, tooltip field, keyboard control and constant in it was checked against the source at
commit `db1923b` on 2026-12-15. It replaces nothing: `docs/PRELIM-USERS-GUIDE-M3B.md` stays
frozen as the historical M3-B record, including Chuck's review notes from that time.

In this guide, bold is used both for on-screen text and for short lead-in headings. Quoted UI
text appears in bold or italics. Where the screen and the accessible name differ (for example
an arrow-only tab), both are given. Several labels are drawn in capitals by the style sheet.
The guide quotes them as they are written in the source. Labels built from a template show
`…` or a sample value in place of the live part.

---

## 1. Overview

The battle view replays a deterministic simulation of the Battle of the Little Bighorn on
**June 25, 1876**. It shows the 7th Cavalry and the Lakota-Cheyenne coalition on a terrain
map built from modern elevation data.

- **Scenario clock.** 03:00 to 21:00 in 30-second ticks, which is 2,160 ticks for the day.
  The chronology follows Gray (1991), whose timing baseline is Lt. George D. Wallace's watch
  set to Chicago time. No sun-time offset is encoded. The scenario file records this offset as
  unresolved (`meta.timeAnchor` in `data/scenarios/little-bighorn-1876/scenario.json`). The
  earlier "local sun time" wording in the M3-B guide is superseded.
- **Opening view.** Opened without URL parameters, the app starts at **15:40** (tick 1520)
  in Reality, with no observer selected, seed 18760600 and no variants. The app also reads
  developer URL presets, such as `?tick=`, `?leader=`, `?mode=` and `?parameters=collapsed`.
  This guide does not document them.
- **What runs where.** The full day is computed in a browser worker. Scrubbing and seeking jump
  to keyframes rather than replaying.
- **Screen layout.**
  - **Map.** Fills the screen.
  - **Left rail.** **Command & visibility**: point of view, picture mode, Viewshed and the
    event index.
  - **Right panel.** **Simulation parameters**: seed, variants and the accuracy report card.
  - **Losses panel.** Bottom right.
  - **Timeline.** Along the bottom edge.

The historical M3-B guide is [PRELIM-USERS-GUIDE-M3B.md](PRELIM-USERS-GUIDE-M3B.md). It
describes the view before combat, pan/zoom, the legend, variants, the losses panel and the
accuracy report existed. Read it as a dated record, not as current instructions.

---

## 2. The map and its visual language

### 2.1 Terrain

| Element | How to read it |
|---|---|
| Hillshade relief | Grey shaded relief under a light parchment wash. It is the base of the map. |
| Contours | Thin lines every **5 m**. Every **25 m** an index contour is drawn heavier. Tight spacing means steep ground. |
| River | The Little Bighorn as one blue-grey line. The drawn line is the scenario's 297-point `river-1876-channel` correction. Its description cites the NPS Geologic Resources Inventory (2011) 1891 overlay. Its provenance note says the line is the modern channel from the elevation model, used as a proxy for the 1876 meander belt (confidence MEDIUM). `docs/METHODS.md` §7 states that the terrain is modern and no systematic correction has been applied. |
| Fords | A short pale diagonal stroke marks each of the three fords: **Ford A** (Reno's crossing), **Ford B** (Medicine Tail Coulee) and the **Retreat crossing**. Only Ford A and Ford B also carry a landmark label (§2.2). |
| Cover | Faint fills for the scenario's cover polygons: the timber loop (olive), the village strip and the Deep Ravine area (brown). `docs/METHODS.md` §7 notes that the `RAVINE` terrain class contains no cells. The Deep Ravine fill is drawn, but nothing should be read into its effect. |

### 2.2 Landmark labels

Twelve landmarks are eligible for a label, in this priority order
(`MAP_LABEL_LANDMARK_IDS` in `app/lib/label-layout.ts`):

1. Last Stand Hill / Custer Hill
2. Calhoun Hill
3. Reno Hill (Reno-Benteen Defense Site)
4. Weir Point
5. Reno's Crossing (Ford A)
6. Medicine Tail Coulee Ford (Ford B / Minneconjou Ford)
7. The timber
8. Village south end
9. Village north end
10. Foot-hills, west valley edge (south)
11. Foot-hills, west valley edge (north-west)
12. Foot-hills, west valley edge (middle)

Each label shows the landmark's full scenario name in capitals beside a small anchor dot.

**Placement is deterministic and collision-free.** Each label tries eight fixed positions around
its anchor in a fixed order. It takes the first one that fits inside the map and touches nothing
already there. Obstacles include:

- unit markers and contact dots;
- other anchor dots and labels already placed;
- the Split pane labels;
- the scale ruler;
- every visible panel, tab, the map tools and the map title.

If no position fits, the label is left out, but its anchor dot is still drawn. The same view
always gives the same labels.

**Some labels are left out at the default view.** WO-D143 §7 recorded the following at tick 0,
in Reality with both panels expanded:

- **1280×800:** 7 of 12 labels drew. The village ends and all three foot-hills labels were left
  out.
- **1600×1000:** 10 of 12 labels drew. Village north end and the north-west foot-hills label
  were left out.

These counts depend on the clock, the panels and the window size. Zooming in, or collapsing a
panel, can free room for more labels.

### 2.3 Map title

The title cartouche at the top right reads **Little Bighorn** over
**JUNE 25, 1876 · SCENARIO CLOCK**. It is page text, not part of the map drawing, and it
ignores the mouse.

- **Position.** It sits just left of the parameters panel. When the panel is collapsed, it
  moves to the right edge.
- **Hiding on narrow windows.**
  - At widths of **960 px or less**, it is hidden while the parameters panel is expanded. This
    also applies at 850 px or less.
  - At widths of **30rem or less**, it is hidden whenever the left rail is open.
  - Otherwise it is shown.

### 2.4 Scale ruler

A bar at the bottom centre of the map shows a round ground distance, such as **500 m** or
**1 km**. It is sized near 96 px wide and rounded to 1, 2 or 5 times a power of ten. It never
goes below the terrain grid's 30 m resolution. It updates as you zoom.

### 2.5 Unit markers

| Feature | Meaning |
|---|---|
| Side colour and shape | **Blue squares**: 7th Cavalry units. **Red diamonds**: Lakota-Cheyenne coalition units. Red and blue are the only two side colours. |
| Formation glyph | A small character inside the marker, from `FORMATION_LEGEND`: **▮ Column** (march order), **— Line** (formed battle line), **·· Skirmish** (dismounted firing line), **× Dispersed** (loose warrior band), **△ Camp** (static village). |
| Strength bar | A thin bar under the marker. It fills in the side colour in proportion to current effective strength. |
| Morale edge | **Steady**: solid fine edge. **Shaken**: short-dash broken edge. **Broken**: longer-dash edge plus an open arc beside the marker. **Routed**: heavier edge, an arrowhead pointing the direction of flight, and trailing motion strokes. |
| Terminal marker | A destroyed unit becomes an unfilled circle with an X at the position where it was destroyed. It has no strength bar, and its tooltip adds **Destroyed · terminal position**. |
| Fanned companies | Markers closer than about 16 px on screen are fanned into a small ring for legibility. A thin tether and a dot lead back to each recorded position. The offset is display-only and never changes simulation coordinates. The tooltip adds: *Co-located marker fanned for clarity. Its tether returns to the recorded position; moving columns retain their simulated march spacing.* |
| POV halo | A gold ring with a dark outline around the selected observer's current unit (§4.3). |

### 2.6 Combat layers

- **Contact lines and dots.** Each active encounter is drawn as a line between the two units with
  a small pale dot at its midpoint. The line style follows the encounter state:
  - **FIREFIGHT**: dashed.
  - **PURSUIT**: darker red and heavier.
  - Other states: thin solid line.
- **Fall markers.** These show cumulative losses where they occurred.
  - **Below 4× zoom**, nearby falls merge into weighted circles. A circle grows with the number
    of falls, and gains an outer ring at 10 or more.
  - **At 4× zoom and above**, falls are drawn individually.
  - **Falls on** / **Falls off** in the map tools toggles them. They start on.
- **Reintegration rings.** When a routed unit rallies on another unit, two dashed green rings
  expand around that protecting unit for 10 ticks (5 minutes of scenario time).

### 2.7 Legend

**Legend +** in the map tools opens the legend, and **Legend −** closes it.

- **Formation glyphs.** The five entries in §2.5.
- **Map states.**
  - **Contact dot**: *Click or tap to inspect an encounter where markers overlap.*
  - Then, from `STATE_LEGEND`:
    - **Blue marker** and **Red marker**;
    - **Strength bar**;
    - **Steady**, **Shaken**, **Broken** and **Routed**;
    - **Fall markers**;
    - **Scale ruler**;
    - **Terminal marker**;
    - **Dashed ghost** (*last-known position; live details unknown*);
    - **POV halo** (*selected observer’s current unit*);
    - **Lit / shadow**;
    - **Viewshed switch**;
    - **Fanned companies**;
    - **Scrubber tick** (*order, spotting change, or activation*).

---

## 3. Map navigation and inspection (D142–D143)

### 3.1 Moving the map

| Action | Mouse / trackpad | Touch |
|---|---|---|
| Pan | Drag the map. | Drag with one finger. |
| Zoom | Mouse wheel. Zoom is anchored at the pointer, so the point under the cursor stays put. | Pinch with two fingers, anchored between them. |
| Focus a unit | Double-click a marker. | Double-tap a marker. The two taps must be on the same unit within 350 ms and 24 px. |
| Reset | **Reset view** in the map tools. | Same. |

- **Zoom range.** 1× (the whole map) to 8×.
- **Focus.** Focusing zooms to 3.5×. It centres the unit in the clear part of the map between the
  left rail and the right-hand panels. In Split, it centres the unit in the half where you
  double-clicked or double-tapped.
- **Tooltips close.** Any pan, zoom, focus, reset or window resize closes an open tooltip.

### 3.2 Map tools

The **Map controls** group sits at the top right, just left of the parameters panel:

- **Reset view**: returns to the 1× whole-map view.
- **Falls on** / **Falls off**: switch.
- **Legend +** / **Legend −**: opens or closes the legend.

### 3.3 Hover and click priority

Units and contact dots often overlap during a fight. Hover and click resolve the overlap
differently.

- **Hover is glyph-first.** If the pointer is on a marker's actual shape, its unit tooltip
  shows, even with a contact dot nearby. Otherwise the nearest contact dot within about 11 px
  wins, then the nearest marker within 12 px.
- **Click or tap is encounter-first.** A contact dot within reach opens the encounter tooltip.
  Otherwise the nearest marker opens.
- **Tied centres.** When two shapes have exactly the same centre, the one painted last (on top)
  is chosen.
- **Hidden markers.** A marker whose centre is hidden under a panel cannot be hovered or clicked.
- **Tooltips reset with the view.** A tooltip belongs to one clock tick, observer, picture mode
  and window size. It closes when any of them changes, for example on every step of playback.

### 3.4 Unit tooltip

The tooltip shows the unit name and side. It may show a **Scenario assignment** block (§3.5),
then these rows:

| Row | Content |
|---|---|
| **Strength** | Available strength / total strength, rounded (the total starts at the scenario's best strength estimate). |
| **Formation** | Column, line, skirmish, dispersed or camp. |
| **State** | **Mounted** or **Dismounted**. |
| **Morale** | Steady, shaken, broken or routed. |
| **Order** | The active order's historical text, or its identifier when the text is a baseline placeholder. **Holding** means no active order. **Contact pending** is shown while the unit's pursuit has registered contact in the engine (`pursuit.contactEmitted`). |
| **Outcome** | Only on a Belief ghost, where it reads **Unknown** (§4.5). |

Notes appear under the rows when they apply:

- the destroyed note;
- the ghost's *Last seen …* note;
- the fanned-marker note.

### 3.5 Company identification on hover (D142)

For 7th Cavalry companies, the tooltip adds a **Scenario assignment** block.

- **Commander.** Taken from the scenario.
  - Companies A, B, D, F, H, I, L and M use their scenario leader. For example, Company H shows
    **Capt. Frederick Benteen**.
  - Companies C, E, G and K use a display-only roster in `app/lib/company-identity.ts`. For
    example, Company C shows **Capt. Thomas Custer**.
  - The commander is fixed. It does not change if that leader is later killed.
- **Contingent.** The wing the company is assigned to by the scenario's division orders:
  **Reno** (A, G, M), **Benteen** (H, D, K), **Custer** (C, E, F, I, L) or **Packs** (B). This
  mapping is for the baseline scenario. If a company's orders give conflicting assignments,
  the field shows **Unknown**.
- **Company C detachment.** The `v-c-company-split` variant adds **Company C detachment**
  (`co-c-det`) to Yates's wing. Its contingent is **Custer** and its commander is **Unknown**,
  because the variant names none.
- **Roster caveat.** The commander names are scenario roster entries, not proof of who
  commanded in the field that day.
  - Thomas Custer was Company C's captain. Who actually commanded Company C in the field is
    unresolved in the scenario record. A code comment says he served on staff, but the D142
    report could not confirm the cited NPS wording.
  - Benteen is listed for Company H, but he commanded a three-company battalion.
- **Where it shows.** The block appears in **Reality** and for friendly units in **Belief**. It
  is hidden on enemy contacts and on ghosts.

### 3.6 Encounter tooltip

Clicking or tapping a contact dot opens **Active contact** with these fields:

- a short description, such as *dismounted skirmish fire, 150 m*;
- **State**: for example FIREFIGHT, CHARGE, MELEE, PURSUIT, WITHDRAWAL, ROUT, DESTRUCTION,
  DISENGAGE or APPROACH;
- **Units**: the pair, as *A ↔ B*;
- **Range**: the range band;
- **Intensity**: light, sustained or heavy, with a percentage.

### 3.7 Touch-pinned tooltips (D143)

A tooltip opened by a tap is **pinned**. On touch screens the finger leaves the map as soon as
it lifts, but a pinned tooltip stays open until your next action:

- another tap;
- a pan or zoom;
- a change of clock, observer, picture mode or window size.

With a mouse, nothing is pinned. A click-opened tooltip lasts only until the pointer next
moves. Hover then takes over, and the tooltip closes when the pointer leaves the map.

---

## 4. Command & Visibility (left rail)

### 4.1 Collapsing the rail

A small tab on the rail's right edge collapses it. The tab shows **‹** when the rail is open,
with the accessible name *Collapse controls*. It shows **›** when the rail is closed, with the
accessible name *Open controls*. The rail opens by default and is headed **WHAT THEY SAW** /
**Command & visibility**.

### 4.2 Point of view

The **Point of view** list starts with **Full map · no observer**. Below that, each leader is
grouped under **7th Cavalry** or **Lakota-Cheyenne coalition**. The list is disabled until the
day has loaded.

- Choosing a leader sets the observer for the POV halo and the Viewshed.
- Choosing **Full map · no observer** returns the picture to **reality**.
- Belief is computed for the observer's **side**. Switching between two leaders on the same side
  moves the halo and the Viewshed, but the Belief markers stay the same. Per-commander belief is
  a v2 item (§4.7).

### 4.3 POV halo (D141)

The gold halo marks the unit the selected observer is with. It is hidden when:

- there is no observer;
- the observer is dead;
- the observer's unit has been destroyed or has left the field;
- the unit is shown only as a ghost.

In Split the halo is drawn in each half where that unit appears.

### 4.4 Picture modes

The **Picture** buttons are **reality**, **belief** and **split**.

- **reality** shows the live simulation: every unit at its true position.
- **belief** shows what the observer's side knows (§4.5).
- **split** divides the map at its midpoint.
  - The left half is labelled **REALITY** and the right half **BELIEF**, with a vertical line
    between them.
  - Each half draws only its own layers.
  - A hover or click can only reach things drawn in the half under the pointer.
  - This is a midpoint-cut divided map, not two full side-by-side maps.

Choosing **belief** or **split** with no observer selects **Lt. Col. G. A. Custer**
automatically. The caption under the buttons reads
**Solid: spotted · dashed: last known · unseen: absent**.

### 4.5 Belief perspective integrity (D143)

**Friendly units** are shown live, with all fields.

**Enemy units** depend on what the side knows:

- **Spotted.** A solid marker at its current spotted position.
  - **Order** reads **Unknown**.
  - The other rows show the true simulated values.
- **Last known.** A plain dashed grey ring (the **ghost**) at the last-seen position. Its
  tooltip has a dashed border and keeps only the name and side.
  - **Strength**, **Formation**, **State**, **Morale**, **Order** and **Outcome** all read
    **Unknown**.
  - A note reads *Last seen HH:MM at this position — knowledge may be stale.*
  - Ghosts show no strength bar, morale edge, glyph or assignment.
- **Never seen.** Absent from the map.

**Encounters in Belief.** A contact appears only when one end is friendly and the enemy end is
currently spotted by the side. The line runs from the friendly unit to the enemy's spotted
position. The engine opens contact when either side spots, so the selected side may not know
about a fight that is happening. In Split, Belief contact dots are clipped to the Belief half
and can only be hit there.

**Falls and reintegration rings in Belief.** These show only events that happened to the
side's own units: its losses, destructions, leader and courier deaths, and rallies.

**Honest v1 limits.**

- **No estimation error.** Spotted enemies still show true strength. The view has no model of
  estimation error.
- **Deferred to v2.** Listed in [V2-BACKLOG.md](V2-BACKLOG.md):
  - per-commander belief;
  - a full Split side-by-side comparison;
  - perspective-scoped losses and destroyed readouts.

### 4.6 Viewshed

The **Viewshed** switch shows **ON** or **OFF**. It is disabled until an observer is chosen.

- **When ON.** The map darkens. Terrain the observer can see from their current position stays
  lit, and terrain masked from them stays in shadow. The lighting updates each tick with a
  300 ms cross-fade (`VIEWSHED_CROSSFADE_MS`).
- **In Split.** The shading covers the whole map, both halves.
- **Timing readout.** The rail footer shows the full-day compute time and the latest viewshed
  time, for example *Full day … ms · viewshed … ms*. Before the day has loaded it shows
  **Loading terrain and reconstruction…**.

### 4.7 What Belief does not yet do

v1 Belief is side-level. The flagship v2 idea is per-commander belief, in which knowledge
travels by courier. The losses panel and the **Destroyed** roster stay whole-simulation
readouts in every mode (§6).

---

## 5. Event index (D140) and bottom timeline

### 5.1 Event index

The index sits in the left rail below the Viewshed switch and starts **closed**.

- **Heading.** Reads **Decision index**, **Engagement index** or **Observation index**,
  depending on the chosen category. It also shows the entry count and **+** or **−**.
- **Categories.** Three buttons: **Decisions**, **Engagements**, **Observations**.

| Category | Entries | Clicking an entry |
|---|---|---|
| **Decisions** | Every scenario order, badged **ORDER**, plus engine events badged **EMERGENT** (*Leader killed · …* and *Camp defense activates · …*). Each shows time, label, the issuing leader and *to* its recipients. The explainer reads: *ORDER reconstructs a historical instruction. EMERGENT is engine-generated.* | Jumps the clock to the entry. When the entry names a leader, it also sets the observer to that leader, switches to **belief** and turns **Viewshed ON**. For ORDER that is the issuer. For EMERGENT it is the leader killed, or the leader attached to the activating camp. |
| **Engagements** | The first simulated contact for each pair of units, with *First state · …*. | Jumps the clock. *Your point of view stays the same.* |
| **Observations** | Historical sightings and non-sightings from the scenario, with *Historical · seen* or *not seen* and the observer. The two Crow’s Nest observations appear only in the accuracy report, because the Nest lies outside the map. | Jumps the clock. *Your point of view stays the same.* |

The selected entry stays highlighted and scrolled into view.

**Keyboard.** Inside the list:

- **ArrowDown** / **ArrowUp** move focus to the next or previous entry.
- **Home** / **End** move to the first or last entry.
- These keys only move focus. Press **Enter** or **Space** to activate the focused entry.
- The keys are ignored when Alt, Ctrl or Meta is held.

### 5.2 Timeline

The bar along the bottom has these controls, from left to right:

| Control | Behaviour |
|---|---|
| **PLAY** / **PAUSE** | Starts or stops playback. Playback stops by itself at 21:00. Pressing PLAY clears the selected index entry. |
| Clock | The current scenario time as HH:MM, with :30 added on half-minute ticks. |
| Scrubber | Range input labelled *Simulation time*, from 03:00 to 21:00 in one-tick steps. It is marked **03:00**, **12:00** and **21:00**. Dragging seeks instantly and pauses playback. |
| Event tick-marks | Small marks above the scrubber. **Orders**: taller blue. **Spotting changes**: short grey. **Camp-defense activations**: red. **Losses**: faint short marks. **First engagements**: brown. **Morale breaks and routs**: slanted red. **Unit destructions**: small diamonds. **Leader deaths**: small circles. **Scout withdrawals**: dashed. |
| **Speed** | Logarithmic slider labelled *Playback speed*, from **1×** to **120×**. The default is **4.0×**, and the readout shows one decimal below 10×. Every quarter second, playback advances by about the multiplier's number of 30-second ticks. |

**Contact speed cap.** While any engagement is active, playback is capped at **8×**
(`ENGAGEMENT_SPEED_CAP = 8` in `app/lib/combat-ui.ts`), so fights stay watchable. A status line
appears under the slider:

- **contact · capped at 8×** when your chosen speed is above the cap;
- **contact · ceiling 8×** when it is not.

The cap changes only display pacing, never simulation time.

---

## 6. Live losses panel (D141)

The **losses** button at the bottom right shows the running total and **+** or **−**.

**Opening the panel** shows two things:

- **Side summary.** One box per side, **7th Cavalry** and **Lakota-Cheyenne coalition**. Each
  gives total losses and *N killed · N wounded*.
- **Per-unit table.** Columns **Unit**, **Losses**, **Killed**, **Wounded**. It lists only units
  that have losses, grouped by side with the largest first. The header row stays fixed while
  you scroll.

**Updates.** The numbers follow the displayed clock. Seeking backwards lowers them.

**Shared space.** While the panel is open it shares the right column with the parameters panel.
Both stay scrollable.

**Global in every mode.** In v1 the losses panel and the **Destroyed** roster (§7.3) count the
whole simulation, even in **belief** and **split**. They do not reflect what the observer's
side knows. A side-scoped ledger is deferred to v2 ([V2-BACKLOG.md](V2-BACKLOG.md)).

---

## 7. Simulation parameters, variants and the accuracy report card (D132–D143)

### 7.1 The panel and its tab

The right-hand panel `#parameters-panel` is headed **MEASURED WORLDS** /
**Simulation parameters**. It is expanded by default.

**The tab** is a separate small button on the panel's left edge:

- It shows **›** with the accessible name *Collapse parameters* when the panel is open.
- It shows **‹** with the accessible name *Open parameters* when the panel is closed.

**Collapsing** hides the panel but keeps it mounted, so its state is preserved. That state
includes an accuracy report that has already been loaded.

- The map title and landmark labels re-flow at once.
- An open tooltip is moved rather than closed.
- The **Accuracy report card** button is inside the panel, so open the panel to reach it.

**At widths of 850 px or less**, the panel narrows and the tab moves to the top-right corner
above it.

### 7.2 Seed and active variants

- **Seed.** Choose one of the 50 registered seeds, **18760600** to **18760649**. The default is
  18760600.
- **Active variants.** Lists the selected variant labels, or **Baseline · none**.

Changing the seed or any variant re-runs the whole day. Playback pauses, the clock keeps its
current time, and the index selection clears.

### 7.3 Destroyed roster

The line **Destroyed: …** lists units destroyed by the displayed time, with a count, or
**none (0)**. It reads **pending** while a run loads.

The note beneath it reads:

> Individual unit outcomes may differ in the browser. The headless engine run is the
> authoritative reference; full browser/headless parity is planned for v2.

This is the WO-D134 disclosure. A recorded case at 21:00 on seed 18760600 with
`v-organized-last-stand`:

- the browser showed 5 units destroyed;
- the direct headless run and a save/load headless run each destroyed 6;
- the difference was Company D (`co-d`), which survives in the browser.

The cause is unknown (`docs/METHODS.md` §7; `docs/WO-D134.md`).

The v1 closeout variant-pair check (D144, 2026-12-15, seed 18760600) found a smaller
difference on the **baseline**:

- **21:00 casualties.** The browser showed 242 for the 7th Cavalry and 199 for the coalition.
  The headless run showed 240 and 205.
- **Destroyed units.** Both runs destroyed the same five units.
- **Company F.** At 17:30 the browser still had Company F (`co-f`) alive, while the headless run
  had destroyed it at 17:22.
- **v-mtc-crossing.** The browser matched the headless run at each time captured (16:01 and
  21:00).

The cause is unknown. The headless run remains the authoritative reference.

### 7.4 Scenario variants

Each variant under **Scenario variants** shows:

- a checkbox;
- its label;
- a one-line description of the change;
- *Proponents: …*.

The panel does not block any combination of the seven, because no variant currently declares
an exclusion. If one did, the panel would disable the conflicting checkbox. Not every
combination has been checked for how its patches interact. For example, **Medicine Tail:
serious crossing attempt** and **C Company divided between wings** both modify the same
Yates-wing order.

**Historical interpretations** (disputed readings of what happened):

| Label | Proponents |
|---|---|
| **Medicine Tail: serious crossing attempt** | Utley (older view) |
| **Organized last stand** | traditional accounts |
| **C Company divided between wings** | pre-Fox theory |
| **South Skirmish Line markers valid (Michno)** | Michno |
| **Weir advance ordered** | RCOI ordered-vs-initiative dispute |

**Counterfactual branches** (what did not happen, labelled as such):

| Label | Proponents |
|---|---|
| **COUNTERFACTUAL: Reno holds the timber** | counterfactual |
| **COUNTERFACTUAL: Benteen comes quick** | counterfactual |

**Reset to baseline** clears every variant **and** returns the seed to 18760600.

### 7.5 Accuracy report card (D139)

The **Accuracy report card** button in the panel header opens a dialog. Close it with **Close**
or Escape.

**Opt-in and pinned.** The dialog loads only when opened. It fetches a pinned headless reference
for scenario content stream `68325eff`: 50 registered seeds, 18760600 to 18760649, each run
from 03:00 to 21:00 with no variants. Moving the clock leaves the scores unchanged.

**Fail-closed integrity.**

- Before anything is shown, the payload's SHA-256 and its combined input digest are checked
  against values pinned in the app.
- While checking, the dialog reads **Verifying the headless reference…**.
- If the check fails, it reads *Accuracy report unavailable. The reference data could not be
  verified.* and offers **Retry**. No partial scores are shown.

**Playback identity.** The top line restates your current seed and clock.

- **With no variants**, it adds that seed's own *Headless full-day composite*. That seed is
  marked **Playback** in the seed list.
- **With variants**, it reads **Variant playback · no matching headless score in this
  campaign** and lists the active variants.

**Selected baseline.** This is always seed 18760600, run headless and unmodified.

- In the current reference it reads **Calibration criteria unmet.**
- C1, C2 and C3 show **FAIL**, and C4 shows **PASS**.
- *0 of 50* registered runs passed C1–C4 together.

| Gate | Criterion (as shown) | Runs passing |
|---|---|---|
| C1 · Checkpoints | Within both distance and time tolerances for ≥70% of HIGH and ≥50% overall. | 0/50 |
| C2 · Casualties | Killed and wounded on both sides within inclusive bounds and every flagship end state exact. | 0/50 |
| C3 · End states | Every HIGH end state reached by its specified minute. | 0/50 |
| C4 · Observations | ≥80% of HIGH and MEDIUM observations match, including expected non-sightings. | 50/50 |

**C5, identical runs for the same seed.** The card reads **Limited headless evidence · no 50-run
C5 result.** It cites only the limited prior headless checks. They do not establish browser
parity.

**Further sections.**

- **Distribution**: composite statistics across the 50 runs, with no passing mark.
- **Crow’s Nest**: the two off-map observations.
- **Item details**: per-item HIT or MISS with sources. A **Detail seed** selector appears when
  your playback seed differs from the baseline.
- **Limits**: includes the D134 browser comparison.
- **Provenance**: hashes and the command to reproduce the comparison.

---

## 8. Honest limits and further reading

- **Points, not formations.** Units are dimensionless points, so companies under one order can
  share a spot. Terminal positions have no historical calibration.
- **Browser and headless can differ.** The headless engine is the reference (§7.3).
- **Belief is side-level** and shows spotted enemies at true strength. Losses and the Destroyed
  roster are global (§4.5, §6).
- **Terrain is modern.** Some load-bearing citations are still awaiting primary-source reading
  (O5).

**Further reading.**

- [Scenario README](../data/scenarios/little-bighorn-1876/README.md): sources, calibration and
  disclosures for the Little Bighorn scenario.
- [METHODS.md](METHODS.md): claims, source hierarchy, verification and §7 *Threats to
  validity*.
- [IMPLEMENTATION_HISTORY.md](IMPLEMENTATION_HISTORY.md): how the build reached v1.
- [V2-BACKLOG.md](V2-BACKLOG.md): deferred features, including per-commander belief and the
  Split side-by-side comparison.
- [PRELIM-USERS-GUIDE-M3B.md](PRELIM-USERS-GUIDE-M3B.md): the frozen M3-B guide.

---

## Appendix — Sources checked for this guide

Each source was checked at commit `db1923b` on 2026-12-15. Files marked *(in part)* were
read only in the sections that this guide cites.

- `app/battle-view.tsx`
- `app/battle-map.tsx`
- `app/accuracy-report.tsx`
- `app/styles.css`
- `app/lib/legend-data.ts`
- `app/lib/company-identity.ts`
- `app/lib/perspective-view.ts`
- `app/lib/label-layout.ts`
- `app/lib/variants-panel.ts`
- `app/lib/decision-index.ts`
- `app/lib/combat-ui.ts`
- `app/lib/map-interactions.ts`
- `app/lib/map-hit-priority.ts`
- `app/lib/pov-controls.ts`
- `app/lib/playback-session.ts`
- `app/lib/viewshed-presentation.ts`
- `app/lib/accuracy-report.ts` *(in part)*
- `app/lib/accuracy-pin.json`
- `app/sim-worker.ts` *(in part)*
- `public/accuracy/d139.json` (pinned reference; gate counts computed from it)
- `data/scenarios/little-bighorn-1876/scenario.json` (clock, sides, leaders, units, orders,
  landmarks, fords, cover, river correction, variants)
- `data/terrain/little-bighorn-1876/manifest.json` (contour intervals, terrain resolution)
- `engine/src/clock.ts` and `engine/src/state.ts` *(in part)*
- `docs/WO-D143.md` *(in part: §1 Legend, §2, §3, §7)*
- `docs/V2-BACKLOG.md`
- `docs/METHODS.md` *(in part: §7)*
