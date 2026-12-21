# Plan: end caps, line styles, segment labels, branches and combined Route view

Status: implemented (all eight phases). Mockups: [segment labels](../mockups/segment-labels.html) and [branches, end caps and the combined Route view](../mockups/branches-route-view.html), which includes turning stretches and arrows by dragging in Route view.

## Goal

Let a user reproduce a schematic like a BRT corridor sheet in two ways:

- **Network view**: lines that continue off the map, branches drawn in their own style, and road names and headway notes on the line.
- **Route view**: two or more routes compressed into one diagram that branches and bends, with connecting routes shown either as chips or as arrows that continue off the diagram.

The reference is a corridor where BRT North and BRT South overlap through the middle and each splits in two at its outer end. In this plan that is **two routes, each with two branches**. The parts that only one branch serves are drawn dotted because each branch runs every 30 minutes.

## Principles

- **One route stays one route.** Branches belong to their route: one row in the route list, one code, one color, one legend entry. They show only in Route settings and on the map.
- **No overlapping patterns.** A branch leaves its parent at a stop and never runs back over it, so a route is a tree. Lanes are never duplicated and lane merging isn't needed.
- **Projects without the new fields draw exactly as before.** The trunk keeps the route's id everywhere in the drawing. Each phase must leave the existing tests and screenshots unchanged.
- **Every new saved field is optional.** Each one gets validation in `src/model.ts`, defaults in `prepare()` in `src/features.ts`, a `CHANGELOG.md` note and an update to `docs/behavior/`.

## Phases

The phases are ordered so each ships something usable on its own. Phases 1 to 3 don't depend on branches. Phase 4 is the big one.

| Phase | Ships | Saved shape | Main files |
| --- | --- | --- | --- |
| 1 | End caps | `Route.ends` | `model.ts`, `render.ts`, `bespoke.ts`, `badges.ts`, `editors.ts`, `ui.ts` |
| 2 | Line style per route | `Route.pattern` | `geometry.ts`, `styles.ts`, `editors.ts`, `multiSelect.ts` |
| 3 | Segment labels | `Note.on`, `Note.italic` | new `segmentLabels.ts`, `render.ts`, `input.ts`, `contextMenu.ts`, `editors.ts` |
| 4 | Branches (network view) | `Route.branches` | new `branches.ts`, then every module that reads `r.stops` |
| 5 | Combined Route view, saved per route | `Project.routeViews` | `model.ts`, `geometry.ts`, `panels.ts`, `badges.ts`, `connections.ts`, `render.ts` |
| 6 | Connecting-route arrows | `routeViews[id].arrows` | `geometry.ts`, `connections.ts`, `render.ts`, `panels.ts` |
| 7 | Shaping horizontal and vertical diagrams | `routeViews[id].shape`, `.arrowShapes` | `geometry.ts`, `input.ts`, `render.ts`, `panels.ts`, `contextMenu.ts` |
| 8 | GTFS branches | none | `gtfs.ts`, `projects.ts` |

---

## Phase 1: End caps

**User-visible.** Route settings gets **Start** and **End** selects, each offering *Terminus* (the default) or *Arrow*. An arrow says the line continues beyond the map. Any text beside the arrow is an ordinary label.

**Data.**

```ts
type Cap = 'terminus' | 'arrow'
Route.ends?: {start?: Cap, end?: Cap}   // missing means terminus
```

Phase 4 adds `end?: Cap` to each branch. A branch has no start, because it leaves its parent at a stop.

**Drawing.**
- If the route ends at a **bend**, the arrowhead sits on that point.
- If the route ends at a **stop**, the line carries on past the stop in the direction of the last piece of line, then ends in an arrowhead. The extra length is `0.75 × grid`.
  - The stop keeps its normal marker.
  - The arrow is drawn on the route's own lane, so shared corridors work.
- The arrowhead is a filled triangle in the line color, about 2.2 × the line width long and 2 × wide, drawn by a new `arrowCap()` in `render.ts`.
  - Fixed styles that redraw lines in `bespoke.ts` get a matching cap: glow keeps its halo, gilt keeps its casing, pixel uses stair steps, blueprint uses an open chevron and Wien ends its car row in a pointed car.
  - Any style without a cap of its own falls back to the plain triangle.
- In Route view's horizontal and vertical layouts, an arrow end runs one half step past the last stop.
  - The start badge (`endBadge` in `badges.ts`) already extends the first segment past the first stop. With an arrow at the start, the badge moves out beyond the arrow tip.
- End-of-line codes (`badges.ts`) sit just beyond the arrow tip instead of on the stop.
- Vehicles still turn back at the last stop. They don't drive out to the arrow.

**Menus.** A route's right-click menu gets *Arrow at start* and *Arrow at end* as check items, grouped under **Ends ▸** on desktop and as two plain rows in a phone's action sheet, which has no submenus. The same pair goes in the route bar's More menu.

**Tests.**
- `test/geometry.test.ts`: where the arrow tip falls when the route ends at a stop and when it ends at a bend; that the tip is offset to the route's lane on shared track.
- Validation of `ends`.
- An e2e test that changes End to Arrow and finds the cap in the SVG.
- Screenshot check across the fixed styles.

---

## Phase 2: Line style per route

**User-visible.** Route settings gets **Line**: *Mode default*, *Solid*, *Dashed* or *Dotted*. This lets a single route draw dotted without changing its mode.

**Data.** `Route.pattern?: ModeStyle['pattern']`. Missing means the mode's pattern.

**Code.**
- `layout()` builds `styles` from `modeStyle(p, r.mode)`. It becomes `{...modeStyle(...), pattern: r.pattern ?? mode.pattern}`.
- Everything downstream already reads `d.styles.get(id).pattern` (`render.ts`, the legend). Styles that set their own dashes in `bespoke.ts` (Blueprint) keep their own dashes and ignore this.
- The legend sample draws the route's own pattern.
- Multi-select editing gets the same field.

**Phase 4** gives each branch the same field. **Width per route** is out of scope until someone asks for it.

---

## Phase 3: Segment labels

See [the mockup](../mockups/segment-labels.html).

**User-visible.**
- Right-click the line between two stops and choose **Add label here**. That opens the label editor, with italic on and the muted label color.
- The label sits beside that stretch of line and follows it into Route view.
- Dragging it along the line moves it along the stretch. Dragging across the line switches sides. Dragging well away from the line offers **Detach**, which turns it into a free label. On touch screens a drag never detaches; Detach is in the label's settings and its press-and-hold menu.
- Label settings show "On BRT South, Colfax & Federal to Decatur-Federal", with **Side** (Auto, Left, Right), **Mark** and **Detach**.
- **Mark** draws a dashed tick across every lane with the text at its end. It is meant for headway changes, fare boundaries and similar notes.

**Data.**

```ts
Note.italic?: boolean
Note.on?: {
  route: string,           // route id
  from: string, to: string, // stop ids on that route, trunk or any branch
  t?: number,              // 0..1 along the stretch, default .5
  side?: 'left' | 'right', // missing means automatic
  mark?: boolean
}
```

`x` and `y` stay on the note. They hold its last position in network view, so detaching it, or deleting its route, leaves it where it was drawn.

**Placement**, in a new `src/segmentLabels.ts`. The input is the Drawing (`d.stops` and the route's lanes from `d.tracks` and `d.bands`), so the same code serves network view and every Route view layout.
1. **Polyline.** Take the route's lane between `from` and `to`. On a branched route, that is the one path through the tree between the two stops.
2. **Piece.** Choose the longest straight piece of that line. If `t` is set, use the piece containing that point instead.
3. **Orientation.**
   - Horizontal pieces get horizontal text, centered.
   - Vertical pieces get upright text beside the line, with start or end alignment depending on the side.
   - Diagonal pieces get text rotated along the line, flipped when needed so it never reads upside down.
4. **Distance.** The offset is measured from the outermost lane of the band at that point, so the label never sits on another route.
5. **Automatic side.** Score both sides against stop label boxes, connection chips and other segment labels, using the same box test as `autoLabels`. Take the side with the lower score. When two labels share one stretch, the second takes the other side.
6. **Too long.** If the text is longer than the piece minus the stop clearances, it is left out of drawings and exports. In the editor it shows a dashed outline in `accent`.

**Code.**
- `render.ts` draws anchored notes through `segmentLabels.ts` in both views. Free notes stay network-only, as now.
- `input.ts` handles dragging an anchored note: project the pointer onto the stretch to get `t`, and use the sign of the cross product for `side`.
- `contextMenu.ts` adds **Add label here** to the route line menu. It uses `segmentAt` to find the two stops on either side.
- `editors.ts` adds the "On …" row to the label editor.
- **Upkeep.** Each of these goes in the same helper that removes stops from routes:
  - If a stop is deleted, the anchor moves to the neighboring stop on the same side.
  - If the route is deleted, the note detaches.
  - If merging routes leaves `from` and `to` on different routes, the note detaches.

**Tests.**
- Placement for each orientation; a two-lane band; choosing the longest piece; flipping so text isn't upside down.
- What happens to the anchor when stops or routes are deleted.
- Validation.
- e2e: add a label from the menu, check it appears in Route view, and drag it to the other side.

---

## Phase 4: Branches (network view)

### User-visible

- A stop's right-click menu, and its top bar, gets **Add branch** for every route that calls there. If more than one route calls there, it becomes a submenu named by route on desktop. On a phone, choosing Add branch in the action sheet opens a second sheet that lists the routes.
  - It starts the line tool from that stop, drawing a new branch.
  - Finishing with no stops cancels it.
- **Extend** stays as it is and only lengthens the trunk, or a branch when started from that branch's end.
  - At a route's last stop, the menu offers both Extend and Add branch.
  - A branch from the last stop is how a route forks at its end, as BRT North does at 112th, where both arms are branches. A single branch from the last stop is also how a route changes style partway along.
- Branches can start from other branches.
- **Route settings** gets a **Branches** list: *Main line* first, then each branch, named "To Littleton" after its last stop unless the user renames it. Each branch opens a small editor with:
  - Name
  - Line (from phase 2)
  - Frequency
  - Days of service, limited to the route's own days
  - End cap (from phase 1)
  - Delete branch
- **Map.**
  - Clicking any part of the route selects the route.
  - The selection outline covers the whole tree, and the branch under the pointer is highlighted.
  - Extend handles appear at every branch end.
- **Route list.** The mode line reads "Bus · 2 branches".
- **Service day filter.** A branch that doesn't run on the chosen day is hidden, together with any branches that start from it.
- **Loop routes** can't have branches in this phase. Add branch is disabled on them, with a tooltip saying so.

### Data

```ts
type Branch = {
  id: string,
  from: string,           // the stop it leaves from, on its parent
  parent?: string,        // branch id; missing means the main line
  stops: string[],        // after `from`; bends allowed, at least one stop
  name?: string,
  pattern?: ModeStyle['pattern'],
  frequency?: string,     // missing means the route's frequency
  days?: string[],        // a subset of the route's days; missing means all of them
  end?: Cap
}
Route.branches?: Branch[]
```

**Validation:**
- `from` must be on the parent's line.
- Every id in `stops` exists.
- Each branch has at least one stop that isn't a bend.
- No parent loops.
- `days` must be a subset of the route's days.
- `skipped` may name stops on any branch.

### Core helpers (`src/branches.ts`)

- **`legs(r)`** returns the pieces of line that don't overlap: the main line, then each branch as `[from, ...stops]`.
  - The main line keeps `id = r.id`. Each branch leg's id is `r.id + '/' + b.id`.
  - `legOf(id)` maps a leg id back to its route and branch.
- **`journeys(r)`** returns one stop list from the start to each end of the tree. Vehicles, stop order, connections and Route view use these.
  - The main line's own end counts as a journey end only if no branch leaves from its last stop.
- **`allStops(r)`**, **`edges(r)`** and **`hasStop(r, id)`** replace the many `r.stops.includes(...)` and pairwise loops.

### Layout and corridors

- `layout()` loops over `legs(r)` instead of routes. As a result, `segments`, `tracks`, `runs`, `styles` and `colors` are keyed by leg id.
  - `d.routes` stays a list of routes.
  - A new `d.legs: Leg[]` (`Leg = Route & {leg: string, branch?: Branch}`) drives drawing.
- **Lane continuity at a fork.** `corridors()` must treat a branch leg as continuing from its parent at `from`, in the same way it treats consecutive segments of one route. That way a branch leaves the side of the band its parent was on, without a jog. A test is needed for this.
- `service`, `calls` and `counts` stay keyed by route id, because they describe service at stops.

### Modules to audit

About 200 references to `r.stops` or `path(r)`. Each needs one of three changes:

| Module | Change |
| --- | --- |
| `geometry.ts` | Loop over legs (above). |
| `corridors.ts` | Continuity at forks. |
| `render.ts` | Draw legs. `data-route` stays the route id and a `data-branch` is added. The route-end positions used for the dimension line come from every leg end. |
| `badges.ts` | Place badges along legs. Count coverage per route so a long branch gets a badge and a short one doesn't. |
| `vehicles.ts` | One service per journey, using the branch's frequency and days. |
| `connections.ts` | `hasStop`. |
| `drawing.ts`, `bar.ts`, `state.ts` | Drawing state gains `activeBranch`. Extend and Add branch write to the main line or to a branch. Extend handles go at every leg end. |
| `contextMenu.ts`, `context.ts` | Add branch; menus for branch ends. |
| `editors.ts`, `ui.ts` | Branches list and branch editor; deleting a stop removes it from branches and drops branches left empty. |
| `multiSelect.ts` | Merging routes refuses routes that have branches in this phase. Deleting and moving work on `allStops`. |
| `simplify.ts`, `pipeline.ts`, `schematic.ts`, `compress.ts`, `straighten.ts` | Build graphs from `edges(r)`. Where the code assumes a route is a single path (straightening runs, schematic paths), work per leg. |
| `flourish.ts`, `changeLabel.ts`, `whimsy.ts` | `allStops`, plus wording ("Added branch To Littleton"). |
| `files.ts`, `insets.ts` | No change expected. Verify. |
| `gtfs.ts` | No change in this phase. |

### Tests

- Unit tests for `legs` and `journeys`, including a branch from the last stop and a branch from a branch.
- Corridor continuity at a fork.
- Badges on branches.
- Vehicles running on branches at their own frequency.
- Validation and `prepare()`.
- Stop deletion trimming branches.
- e2e: add a branch from a stop menu, style it dotted, filter by day, undo and redo.
- **Regression:** with no branches, the drawing's SVG matches what it was before this phase, for both demo projects.

---

## Phase 5: Combined Route view

### User-visible

- Under the Route view route picker, **Add route** adds more routes to the diagram, shown as removable chips. Choosing another route from the picker replaces the whole set, as now.
- Choosing a route with branches shows its branches automatically.
- **Drawn layout.** The chosen routes are drawn on their real geometry, as a single route is now.
- **Horizontal and vertical layouts** become a branching diagram:
  1. The diagram graph is made of each chosen route's journeys: its stops that are neither bends nor hidden, with an edge between consecutive stops.
  2. If the graph contains a cycle (routes that split and rejoin), the view falls back to the drawn layout with a toast saying why.
  3. The **spine** is the longest path. Ties go to the path that follows the first chosen route. Spine stops are spaced evenly along the axis, as now (70 vertical, 96 horizontal).
  4. **At a fork,** the subtree whose real-world direction is closest to the spine carries straight on. This only happens at the spine's ends, because the spine is the longest path.
     - The other subtrees turn 90° toward the side they lie on in the network: the sign of the cross product in network coordinates, mirrored by Flip direction.
     - A subtree turns 90°, or 45° when a connecting-route arrow already takes that direction at the fork (Englewood beside Route 35 in the mockup).
     - The first stop of a turned subtree sits one lateral step out. Its remaining stops run parallel to the spine in a new column, like the slide's Englewood and Littleton branches.
  5. **Columns** on the same side stack outward so subtrees never overlap.
     - Labels go on the outer side of each column.
     - On the spine they stay where they are now: to the right of a vertical diagram, above a horizontal one.
  6. Where chosen routes share stops, the stops land on the same diagram points, so `corridors()` lays them out as lanes in the usual way.
- **Badges.** Each chosen route gets the start badge at its own first stop. When two first stops share a point, the badges stack.
- **Stops list.** Grouped by spine, then by branch, with the same eye buttons.
- **Connections.** `transfersAt` takes the whole set. Routes in the set aren't shown as connections.

### Data

Route view setups are saved with the project, one per primary route (decided):

```ts
Project.routeViews?: Record<string /* primary route id */, {
  routes?: string[],        // extra routes in the diagram
  arrows?: string[],        // phase 6
  layout?: Settings['layout'],
  flipped?: boolean,
  hiddenStops?: string[],
  connections?: boolean,
  shape?: Record<string, {turn: number, len: number}>,       // phase 7
  arrowShapes?: Record<string, {turn: number, len: number}>  // phase 7
}>
```

- Opening a route in Route view restores its saved setup. Without one, it uses today's defaults.
- `Settings` keeps the live copy (`routeId`, plus a new `routeIds`). Each change writes through to `p.routeViews[routeId]` as an undo step, with labels such as "Added BRT South to Route view".
- Choosing a different route from the picker now opens that route's own setup. This replaces today's rule that the layout carries over. A route with no setup inherits the current layout, so moving between routes still feels the same.
- Hidden stops move from the session into the setup. That replaces today's reset when another route is chosen.
- **Upkeep:** deleting a route removes its setup and removes it from every other setup's `routes` and `arrows`. Deleting a stop removes it from `hiddenStops`. Removing the last stop of a route used only as an extra drops it from `routes`.
- Validation: route and stop ids exist, `layout` is one of the three values, and the primary id isn't repeated in `routes`.
- `CHANGELOG.md`: Route view remembers each route's layout, direction, hidden stops, combined routes and arrows.

### Tests

- Tree layout: spine choice, turning direction, stacking columns, flipping, falling back on a cycle.
- Two routes sharing a stretch produce one band with two lanes.
- e2e: build the BRT example and check the diagram for horizontal and vertical.

---

## Phase 6: Connecting-route arrows

### User-visible

- In Route view, **Connecting routes** gains a choice for each route between **Chip** (the default) and **Arrow**.
  - Tapping a chip in the stop list also switches that route between the two.
  - The existing on/off switch for connections stays as it is.
  - Quick actions: *All chips* and *All arrows*.
- A route set to Arrow is drawn as a line through the diagram's stops it calls at. At each such stop, the drawing depends on that route's neighbor on each side, in its own stop order:

| Its neighbor on that side | Drawn as |
| --- | --- |
| A stop next to this one in the diagram | An extra lane along that stretch, like Route 36 between Yale Ave and Littleton |
| A stop that isn't in the diagram | A short line ending in an arrow, pointing toward that stop, with the route's badge at the tip |
| None, because the route ends here | Nothing on that side. The stop shows the route's terminus, and a shared station spans its lane. |

**Examples from the mockup:**
- **Through route.** Route 104 calls at 104th Ave and continues both ways beyond the diagram, so it gets an arrow west and an arrow east, each with its badge. A route that begins and ends off the diagram and calls at several of its stops gets a lane between them and an arrow at each end.
- **Shared terminus.** Route 112 starts at US 36 / Broomfield, as the US 36 branch ends, and runs beside it to 112th Ave as a second lane. The terminal station spans both lanes. At 112th Ave the next stop of Route 112 isn't in the diagram, so it leaves east with an arrow.
- **Real ends.** An arrow appears only where a route continues. Where a route really ends at a diagram stop, it ends there with its own end cap from phase 1. If that cap is Arrow because the route continues past its last mapped stop, it is drawn as an arrow too.

**What doesn't count:**
- Routes that cross the line without stopping aren't connections, so they aren't drawn, as now.
- A route that runs between two diagram stops without calling at the stops between them is drawn as a lane that passes those stops, like limited service in network view.

### Direction

- **Drawn layout:** the real direction toward that neighbor.
- **Horizontal and vertical layouts:**
  1. Rotate the real direction by the angle between the spine's real heading and the diagram axis, then snap to 45°.
  2. If the result points along the spine but the route isn't running alongside it, turn it 45° to the outer side.
  3. Arrows on the same side of a stop fan out 45° apart.
- **Labels:** a stop's label takes a side its lines and arrows leave free, as in phase 7.

### Data

- Saved in the route's setup as `arrows: string[]`, the routes set to Arrow (see phase 5).
- Each arrow is identified by its route, its stop and the neighbor it points toward, so a through route can have two at one stop. Phase 7 keys `arrowShapes` this way: route id + '@' + stop id + '@' + neighbor stop id.

### Tests

- The table above, case by case: lane, arrow, terminus, two arrows at one stop.
- A route that reaches a diagram stop and leaves again without calling between.
- Direction snapping and rotation, fanning, and turning an arrow off the spine.
- e2e: switch a route to Arrow and check its lanes, arrows and badges.

---

## Phase 7: Shaping horizontal and vertical diagrams

### User-visible

The reference look is BRT North's top end: US 36 goes off to the left at 112th Ave, while the Wagon Road arm carries on up to 120th Ave and then turns right.

- **Drag a stop.**
  - The stretch between it and the previous stop turns, in 45° steps, around that previous stop: straight on, then 45°, then square to the line.
  - The stretch's length snaps to the grid.
  - Everything beyond the stop turns with it as one piece: the rest of the line, its branches and its arrows.
- **Example: Wagon Road.** Drag Wagon Road P&R to the right. Its stretch from 120th Ave goes to 45°, then lies flat once the stop is level with 120th Ave.
- **Example: 112th Ave.** Drag 112th Ave until it is level with 104th Ave.
  - 112th Ave, 120th Ave and Wagon Road all swing round 90°.
  - The US 36 branch, which left square to the line, now runs parallel to the main line.
  - The Route 120 and Route 112 arrows turn with it.
- **The middle stop of the spine is the anchor** and doesn't move. Dragging a stop always moves the part of the diagram on the far side of it from the anchor. So dragging 112th Ave moves the top end, and dragging Yale Ave moves the bottom end.
- **Limits:**
  - A stretch can turn up to 90° either way from the one before it.
  - Its length is 1 to 8 grid steps; the usual spacing is 2.
- **Arrows:** drag an arrow's badge. Its direction snaps to 45° steps relative to its stop's line, and its length to grid steps.
- **Labels and chips:**
  - Stop labels take the first side that the stop's lines and arrows leave free. Stops away from the main line label outward, away from the anchor.
  - Shared stations turn with their line.
  - Labels on the line turn with their stretch.
- **Undo:** each drag is one undo step ("Turned BRT North at 112th Ave").
- **Resetting:** right-click a stop and choose *Straighten here*, or use **Reset shape** in the Route view panel.
- **Overlaps:** nothing prevents one part of the diagram from turning into another. In the mockup, US 36 swings into Westminster Station. The editor could flag overlaps later.
- **Drawn layout:** not affected.

### Data

Saved in the route's setup (phase 5), and shared by the horizontal and vertical layouts:

```ts
shape?: Record<stopId, {   // the stretch from this stop's neighbor nearer the anchor
  turn: number,            // −2..2: 45° steps relative to the stretch before it
  len: number              // grid steps, 1..8; 2 by default
}>
arrowShapes?: Record<string, {  // key: route id + '@' + stop id + '@' + neighbor stop id
  turn: number,                // −3..3: relative to the stop's line
  len: number
}>
```

- **Positions** come from walking out from the anchor. Each stretch's direction is the previous stretch's direction plus its `turn`, and its length is `len` grid steps. A 45° stretch moves `len` steps both along and across, so stops stay on grid points.
- **Defaults:** only stretches the user has changed are stored. Branches start square to their parent (turn ±2), or at 45° where a arrow already takes that side.
- **Changing the set of routes** can change the spine and its middle stop. Turns are kept per stretch, keyed by the stop on the outer end. If adding or removing a route makes the walk run the other way along a stretch, its turn is negated.
- **Upkeep:** deleting a stop gives its turn to the next stop outward. Deleting a connecting route removes its arrow shapes.

### Code

- `geometry.ts`: the straight layouts place stops by walking out from the anchor with `shape`, instead of spacing them along one axis.
  - Corridor lanes follow stretches at any of the 8 directions. Lane offsets are mitered at the corners.
  - Shared stations are rotated to sit across their line.
- `input.ts`:
  - Route view drags a stop or an arrow's badge. The angle from the pivot snaps to 45°, and the distance projected onto that direction snaps to grid steps.
  - Only the diagram is redrawn during a drag, and the view holds still until release.
- `render.ts`: stop labels and chips choose a free side from the directions taken at each stop, with outward-facing labels for stops away from the main line.
- `segmentLabels.ts`: unchanged, because it already follows the stretch's direction.

### Tests

- Walking out from the anchor.
- A rigid turn of everything beyond the dragged stop.
- A perpendicular branch ending up parallel after a 90° turn of its parent.
- Snapping of turns and lengths.
- Horizontal and vertical layouts sharing one shape.
- Negating turns when the walk direction changes.
- Upkeep when stops and routes are deleted.
- Validation.
- e2e: drag Wagon Road P&R and 112th Ave as in the examples, then undo.

## Phones and touch

The app's phone conventions are in `docs/behavior/context-menus.md` and `sidebar.md`:
- Press and hold opens an action sheet.
- Below 930 px a tap only selects, and settings wait behind the bar's Settings button.
- Below 740 px the sidebar is a bottom sheet with a peek bar, and the bar is docked.
- Touch picks within 22 px.
- Select & pan moves only what was selected before the finger went down; any other drag pans.

Every phase follows these. What each phase adds:

### Phase 1: End caps
- The Start and End selects fit the sheet's two-column row as they are.
- The arrowhead counts as part of its line for picking, so tapping it selects the route.

### Phase 2: Line style
- *Mode default, Solid, Dashed, Dotted* doesn't fit a 360 px sheet as text.
- Below 740 px the segmented control shows a short line sample for each option, with the name as its accessible label. Wider screens keep the text.

### Phase 3: Segment labels
- *Add label here* is in the route's press-and-hold sheet and is placed where the finger was held.
- On a phone the new label is named in the field over the map (`inlineName`), as new labels are now, with the sheet left down.
- Moving a label follows Select & pan: tap to select it, then drag.
  - Dragging along the line moves the label along its stretch; dragging across switches its side.
  - The label's sheet also has *Switch side*, so neither needs a precise drag.

### Phase 4: Branches
- **Add branch:**
  - It is in the stop's press-and-hold sheet.
  - On a phone, the docked bar has no room for another button, so Add branch goes in the bar's More menu when a stop is selected. Extend and Add stop stay in the bar.
  - Drawing a branch uses the line tool's taps, and Done in the bar finishes it.
- **Extend handles:**
  - On touch screens they appear only at the ends of the selected route's main line and branches, with 44 px targets.
  - Handles closer together than 44 px on screen are merged into the one nearest the finger.
- **Settings:** the Branches list and the branch editor are ordinary panels in the sheet. Swiping right steps back from a branch to the route.
- **Peek bar and undo pill:**
  - The peek bar names the route, not the branch. Rename and Color act on the route.
  - The undo pill names branch changes: "Added branch To Littleton", "Dotted To US 36".
- **Picking:** tapping a branch selects the route and highlights the branch under the finger, using the same 22 px pick radius.

### Phase 5: Combined Route view
- **Choosing routes:** on a phone, *Add route* opens an action sheet of routes. The routes already shown appear as chips with a 44 px remove target.
- **Default layout:** on a phone, a route with no saved setup opens in Route view as Vertical, which suits a portrait screen. Once a layout is saved, it is used everywhere.
- **Fitting:** every change of routes or layout refits the diagram to the space above the peek bar.

### Phase 6: Connecting-route arrows
- Each connecting-route row keeps its Chip | Arrow control at 44 px height. The list scrolls inside the sheet.
- Tapping a chip in the Stops list switches that route to Arrow, as on desktop.

### Phase 7: Shaping
- **Starting a drag:** following Select & pan, a one-finger drag turns a stretch only if its stop, or an arrow's badge, was selected before the finger went down. Otherwise one finger pans, and two fingers always pan and zoom. On desktop a mouse drag works on any stop straight away, as in the mockup.
- **Seeing under the finger:** while dragging on touch, the bar shows the current turn and length ("90° · 3 steps") and the anchor stop is outlined. Each snap gives a short vibration where the browser supports it.
- **Without a precise drag:** the stop's press-and-hold sheet, and the arrow keys for a selected stop, offer the same changes:
  - *Turn left* and *Turn right*, in 45° steps
  - *Longer* and *Shorter*
  - *Straighten here*

  An arrow's sheet offers the same for its direction and length. This is how a touch screen does what Alt-drag does with a mouse.
- **Context menu:** `docs/behavior/context-menus.md` currently says Route view offers only camera controls and Back to network. This phase adds the stop and arrow items above to the Route view menu.
- **Grid:** a phone starts new projects on the Large grid, so each step is a comfortable distance for a finger.

### Testing on phones
- Each phase adds e2e cases to the Playwright phone project as well as the desktop one:
  - Long-press flows through action sheets.
  - Tap-to-select before a drag.
  - Two-finger pan during Route view shaping.
- Each phase checks that its new controls fit a 360 px sheet without scrolling sideways.

## Phase 8: GTFS branches

Implemented. The importer lays each route's patterns onto a tree: a pattern that leaves the main line and doesn't come back, with at least a tenth of the busiest pattern's trips, becomes a branch with its own frequency and days, worked out from the timetable when the feed has no frequencies.txt. A second import step lets a person send a route's patterns to separate routes. See `docs/behavior/prototype-scope.md` and `docs/behavior/map-detail-imports.md`.

## Decided

- Route view setups are saved with the project (phase 5).

## Open decisions

1. Arrow at a stop: whether the line runs past the stop (proposed) or the user must end the route on a bend.
2. Branches on loop routes: disabled in phase 4 (proposed).
3. Merging routes that have branches: refused in phase 4 (proposed). Later it could merge one route in as a branch of the other.

## Every phase

- `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build && pnpm test:e2e`, with new e2e cases in both the desktop and phone projects (see Phones and touch).
- Commit `dist/` and `Transit Map Builder.html`.
- Update `docs/behavior/`: `drawing-appearance.md`, `shared-tracks.md`, `map-detail-imports.md`, `context-menus.md`, `sidebar.md`, `project-data.md`. Update the Structure table in `architecture_overview.md` for new modules.
- Add a `CHANGELOG.md` note for each new saved field, and keep older projects opening unchanged.
