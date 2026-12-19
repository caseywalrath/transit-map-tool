# Transit Map Builder

## Run

Open [Transit Map Builder.html](Transit%20Map%20Builder.html) directly. This self-contained build includes the UI, icons, typeface, import code and licenses. It works offline except for street tiles.

For development, use Node.js 24 with pnpm. Run `pnpm install`, `pnpm build`, `pnpm test` and `pnpm start`. Open [the local editor](http://127.0.0.1:4173). Rebuild after changing TypeScript or updating the standalone copy.

## Structure

| File | Responsibility |
| --- | --- |
| `index.html`, `styles.css`, `mark.svg` | Editor shell, responsive layout, animation and brand |
| `src/model.ts` | Project schema, IDs, validation, route service, Harbor City and Juniper Bay examples |
| `src/styles.ts` | Map presets, per-mode rendering rules, typefaces, palette generation, color resolution, landmark choices and grid sizes |
| `src/colorPicker.ts` | Swatches, native color selection, RGB and hex input, and synchronization with the sidebar form |
| `src/geometry.ts` | Grid, octilinear segments, diagram layouts, terminal badges, label placement and map projection |
| `src/corridors.ts` | Collinear spans, shared lane ordering, variable line widths and transitions |
| `src/render.ts` | Network SVG, labels, grid and optional background tiles |
| `src/features.ts` | Basemap feature types, drawing defaults, project migration and validation |
| `src/scenery.ts` | Curved basemap paths, fills, symbols, labels and vertex handles |
| `src/baseUI.ts` | Basemap tools, layer stack and feature inspector |
| `src/vehicles.ts` | Mode roundels, departure scheduling and motion along the rendered tracks |
| `src/ui.ts` | Header, tool buttons, controls, icons, route list, sidebar editors, route previews and shortcuts |
| `src/contextMenu.ts` | Right-click menus for the map, routes, stops, zones, labels, basemap features and drawing in progress |
| `src/app.ts` | Pointer, keyboard and touch handling, contextual header bar, extend handles, context menu actions, sidebar state, selection, history, dialogs and storage |
| `src/files.ts` | SVG, PNG and JPEG output |
| `src/simplify.ts` | Network graph, stop scoring and whole-network stop simplification |
| `src/schematic.ts` | Whole-network layouts: compact scaling, greedy 45° straightening with refinement, the octilinear grid-graph schematic, and warping |
| `src/compress.ts` | Space compression: radial falloff, density bands, shortened bridge runs, closing empty grid rows and columns, and nearest-stop carrying |
| `src/pipeline.ts` | The Simplify network steps in order, with each step's result cached, plus presets and preview statistics |
| `src/gtfs.ts` | GTFS and GTFS-Flex ZIP import: stop merging, trip patterns and service areas |
| `build.mjs` | esbuild browser bundle, licenses and standalone HTML generation |
| `serve.mjs` | Optional local server for the separate files |
| `test/geometry.test.ts` | Layout, transfer, validation, route badge and geometry tests |
| `test/simplify.test.ts` | Stop scoring, detail levels and shape point thinning tests |
| `test/schematic.test.ts` | Straightening, grid layout, segment checks, scaling and warping tests |
| `test/compress.test.ts` | Compression methods, nearest-stop search and the cached Simplify pipeline |
| `test/gtfs.test.ts` | GTFS import, stop merging, trip pattern and Flex zone tests |

## GitHub Pages

`.github/workflows/pages.yml` builds the app on pushes to `main` and publishes the static output through GitHub Pages. The Pages source must be set to GitHub Actions. The project site is `https://caseywalrath.github.io/transit-map-tool/`. Browser storage is scoped to the site origin, so projects saved in a local copy must be exported as JSON and imported on the published site.

## Sidebar editing

The left sidebar switches between the network or route navigator and a single inline editor. The editor keeps its form mounted when the map redraws, preserving focus and draft values during pan and zoom. Selecting a route in the list or on the map opens [route settings](route-settings.png): badge and name, color, mode, frequency, days and stop service. Actions on the route live in the header bar and the panel's More button, so the form holds settings only. Stops, labels, service zones, layers and map style share the same sidebar.

A route's badge follows its name until the badge is edited. The first number in the name becomes the badge (Route 12 Rapid gives 12), otherwise the initials of up to three words (Harbor Night Owl gives HNO). New routes start as Route N with badge N. Typing in the badge field unlinks it. The link button beside the field matches it to the name again. Routes store this as the optional `autoCode` flag. Duplicates and variants keep a distinct numeric badge and start unlinked. GTFS imports use `route_short_name` when present and stay unlinked.

## Simplify network

Simplify network (project menu) opens a sidebar panel that reduces a whole network, typically after a GTFS import. The panel runs three steps in order (stops, compress space, lines) and shows the result on the map as settings change; Apply keeps it as one undo step, and Cancel, Escape, Undo or opening anything else puts the original map back. Presets (Geographic, Tidy, Diagram, Poster) set every control at once, and the preset row clears when a control moves away from all of them. Each step's section header shows its result: stations kept, the change in map area measured in typical station gaps squared, and the layout time or chains left off the grid. The routes form a graph of stops. Terminals, junctions where routes join or split, and stops a route visits twice are structural and always stay. The other stations are scored: timepoint 2, a name such as Transit Center, Station, Hospital or College 1.5, 1 for each extra route, and up to 1.5 for trips on a log scale. The Stop detail slider keeps that share of them, highest score first, and skips a station closer than twice the typical stop spacing (scaled by the remaining detail) to one already kept.  Dropped stations become shape points (bends). With thinning on, Douglas–Peucker then removes shape points from each stretch between stations or junctions; the tolerance is half a grid cell plus up to half the typical stop spacing at low detail. Every route on a shared stretch loses the same points, so shared track stays shared.

Compress space (`src/compress.ts`) runs before the lines step and gives up true distances to pull empty space in. Every method moves stops, zone corners, labels and basemap points by the same rule, and each shrinks space by a positive factor only, so stops keep their order along a line and parallel lines keep their order. Longest run first finds the runs between stations that are a network's only link between two parts (bridges, by Tarjan's low-link), such as a spur out to another town, and shortens each longer than that many typical station gaps by sliding the smaller part along the run's chord; shape points on the run slide in proportion and zones follow by nearest-stop carrying. Even out empty gaps then rescales each axis separately by the local density of stations along it (a Gaussian kernel of three quarters of a typical gap, or 1/60 of the extent), down to 1 − 0.8 × strength in empty bands, which keeps horizontal and vertical lines straight. Compress outskirts last shrinks space with distance from a centre: the local scale is 1 inside the core and falls on a Gaussian of width σ towards 1 − 0.75 × strength, and the new distance is its integral, edge × r + (1 − edge) σ √(π/2) erf(r / σ√2). Core size sets σ from 0.35 to 1.65 times the median station distance from the centre. The centre starts at the trip-weighted middle of the stations; a ◎ handle with a dashed ring at the core's edge can be dragged on the map, and Centre on the busiest stops resets it. The handle and ring are placed by the best-fit scale and shift from the compressed stops to the laid-out ones, and a drag maps back through that fit, the inverse of the radial rule (by bisection) and nearest-stop carrying, so the centre is stored in the original coordinates.

Every preview starts from the map as it was when the panel opened, and each step keeps its result until a setting it depends on changes, so a compression slider reruns compression and lines but not stop selection. A layout that took longer than 120 ms waits until a slider is let go: while it moves, the map shows the stops where compression puts them, scaled as the layout will scale them, and slider moves are drawn at most once per frame. Holding C, or the Hold to compare button, shows the original map fitted to the screen. On the Metro Mobility feed every step together takes 50–150 ms; on the 194-route Rochester feed compression takes about 30 ms and the 45° layout about 1.5 s, and drawing that map takes about 250 ms of each preview.

Lines set to 45° lines then redraws the network (`src/schematic.ts`). The map first scales about its middle so the typical stop spacing is four grid cells. Stops are then placed busiest corridor first: from a placed neighbor, each next stop goes a whole number of grid steps along one of the eight directions, at the spot nearest its real position plus a bend penalty against the line arriving there (0.3, 1 and 3 times the spacing for 45°, 90° and 135°). Spots on another stop, within half a cell of another stop's line, overlapping a drawn line or leaving a stop in the same direction as another of its lines are ruled out, and a crossing the real network does not have costs three spacings. Edges that close a loop in the network can stay crooked, so a refinement pass moves each stop with a crooked edge to the grid point within four cells that best straightens its edges, counting bends at its neighbors, for up to four passes. Zones, labels and basemap shapes then shift by the inverse-distance-weighted shift of their eight nearest stops, and shape points left on a straight run are removed. The street map turns off, as it no longer lines up. Routes that share a street but stop at different corners keep separate, alternating stations, which can zigzag.

Lines set to Grid lays the network out as a diagram, after Bast, Brosi and Storandt's octilinear grid graphs. The map scales so the typical stop spacing is six grid cells. The network reduces to structural stops and the chains of stations between them (a chain that would return to its own start gets its middle station made structural); shape points inside chains are dropped. Chains are routed one at a time, growing outward: loops between two placed stops first, then chains from placed stops, busiest first. Each is an A* search through a grid of two-cell spacing over states of grid point and arrival direction: a hop costs 1 (1.15 diagonally), a 45° bend 1, a 90° bend 2.5, sharper turns are not allowed, moving an unplaced structural stop costs 1.5 per cell from its position within three cells, and each hop short of what the chain's stations need to sit two grid steps apart costs 3. A structural stop is never placed next to another stop. Used grid edges, the grid points where a path turns, stops and the exits used at each stop are closed to later chains, as are diagonals crossing a used diagonal; a later path may cross an earlier one only where both run straight, at a cost of 4. The search stays within a box around both ends with a budget of 300,000 states, and a failed chain retries once with a five-cell search and 135° turns at a cost of 8. Stations then spread evenly along their chain's path on whole grid steps, stepping aside from crossings, and path corners become shared shape points. A chain that still fails keeps a straight connection between its ends, which can be crooked. Junctions with more than eight neighboring chains cannot give each its own direction, so some of their chains fail; on the 194-route Rochester feed about one chain in eleven does.

Close empty rows and columns runs after either 45° layout. Between two neighboring levels of stops, a horizontal band crossed only by vertical lines can shrink without changing any angle, and so can a vertical band crossed only by horizontal lines. Each such band is cut down to two grid cells in whole grid steps, rows first, and everything beyond it shifts in; points inside a band scale with it.

## Header and contextual bar

The 48px header holds the brand mark (which opens the project menu), the project name and menu, an icon-only save status, the contextual bar in the middle, then undo, redo and Export. Projects save on every change. Ctrl S (Cmd S) saves immediately and confirms with a toast. The project menu offers Rename, Save a copy, New, Open, the two demos, Download, Import, GTFS import, Simplify network and Clear map.

The bar replaces the floating map toolbar and changes with the selection:

| State | Bar contents |
| --- | --- |
| Nothing selected | Select & pan, Stop, Text, Landmark, then Erase. Draw route (L), Draw zone (P) and the Bend tool (B) keep their shortcuts. Draw route and Draw zone are also in the sidebar and the map menu. |
| Route | Route chip with its badge, Settings when the editor is closed, Extend (or Draw route when empty), Add stop, Bend, Route view, More (Duplicate, Add variant, Hide, Delete) and Done. |
| Stop | Stop chip with the badges of the routes serving it, Settings, Extend from here, Show or hide label, Make bend, More and Done. A bend offers Make stop and Delete. |
| Zone, label, landmark, basemap feature | Chip, Settings, Duplicate, a visibility toggle where it applies, More and Done. |
| Drawing a route | Route chip with its stop count, Undo point, Bend next, then Done (or Cancel before the first point). |
| Drawing a zone or basemap shape | Corner or point count, Undo, Snap for shapes, Discard and Finish (enabled from three corners for zones). |
| Bend tool, route view | Chip with Done or Back to network. |

Selected routes, zones and the drawing states tint the bar with the item's color. Done and Escape clear the selection, or return the sidebar to the list first when an editor is open. When the state changes the bar pulses a ring in the accent color, the chip slides in and the buttons rise in a 22ms stagger; the reduced-motion setting replaces all of this with a short fade. A polite live region announces the new state. Keyboard focus stays on the same action when it survives the change, and otherwise moves to the bar's main button. Below 1240px the secondary buttons become icon-only with tooltips. Below 740px the bar floats as a pill under the header and hides while the sidebar is open over the map.

A selected route shows a violet plus handle past each end, beyond its terminal badge. Clicking one continues drawing from that end. The handles share the route's context menu.

## Where settings live

Settings that change the exported map stay in the sidebar footer. Editing aids that never appear in an export sit beside the canvas.

- **Layers** (network view only) holds feature drawing, layer visibility and locks, the basemap feature list and the street map. The footer row shows a Street map tag while tiles are on.
- **Map style** holds presets, Dark map, Show on map (Stop and zone labels, Route badges), Style by mode and Customize style.
- The lower-right **View** button opens a [compact panel](view-panel.png) directly above it with Grid size, Show grid, Snap to grid, Animated vehicles and Dark interface. The magnet beside it toggles snapping directly. The panel keeps the active sidebar editor and drawing draft intact, and its controls stay mounted during map redraws so the slider retains focus throughout a drag. Escape closes it first and returns focus to the button. Clicking outside or tabbing away also closes it.
- Clear map is in the project menu.

Valid edits to existing items apply immediately. Consecutive keystrokes in a field share an undo step. Undo and redo rebuild the editor against the restored project. Done, Back and Escape return to the list. Draw route and the Extend handles enter drawing mode immediately, with the drawing controls in the header bar. The optional sidebar fields set initial properties until the first point creates the route. Leaving the tool before that point creates no route. Subsequent points save individually. Service zones and basemap features use temporary points with undo and redo until Finish, Enter or double-click. Clicking the first vertex closes a polygon. Escape discards unfinished shapes. A selected zone shows a + handle midway along each edge longer than 30 units: click it to add a corner there, or drag it to place the new corner, as with basemap shapes. New text labels and landmarks keep their drafts until submitted. Project operations, export and help still use dialogs.

## Context menus

Right-click the map or an item in network view to open a menu at the pointer. Control-click works on a Mac. On touch screens press and hold for about half a second. Shift F10 or the Menu key opens the menu for the selection, or for the middle of the map when nothing is selected. Arrow keys, Home and End move through the items. Escape closes the menu and returns focus to the map, or to the header button that opened a popup menu, without clearing the selection. Right-clicking an item selects it but leaves the sidebar on the list until an action needs an editor. Each action records a single undo step.

- **Map**: Start route here, Start zone here, Add label here and Add landmark here begin at the clicked grid point. Center here, Zoom in, Zoom out and Fit map adjust the camera. Show grid and Snap to grid share their state with the View panel. A shortcut to Layers follows. Exit tool appears while a tool other than Select & pan is active.
- **Route**: Edit route, Add stop here, Add bend here, Extend start or end, Open in route view, Duplicate, Add variant, Hide route and Delete route. Add stop here inserts a stop at the nearest grid point on the clicked segment and opens its editor. A route badge adds Reset badge position and Hide route badges.
- **Stop** or **stop label**: Edit stop, Extend for each route that ends there, Show or hide label, Reset label position, Duplicate label, Convert to bend and Delete stop. A bend offers Convert to stop and Delete bend.
- **Service zone**: Edit zone, Remove corner on a vertex, Add corner here on a + handle, Duplicate, Duplicate label, Hide zone and Delete zone.
- **Label or landmark**: Edit, Show or hide name for landmarks, Duplicate and Delete.
- **Basemap feature**: Edit, Bring to front, Bring forward, Send backward, Send to back, Reverse path for line features, Duplicate, Include in exports, Lock, Hide and Delete. Remove vertex appears on a vertex handle and Add vertex here on a plus handle. Locking or hiding points to Layers, where the feature can be restored.
- **Drawing**: While a route, zone or basemap shape is in progress the menu offers Finish, Undo last point, Next point is a bend or Snap vertices to grid, and Exit or Discard.
- **Also here** lists up to four other editable objects under the pointer, such as routes that share a corridor or a park beneath a line. Choose one to switch the menu to it.

Items show their keyboard shortcuts. Items that would change a hidden or locked layer are disabled, and items on a hidden or locked layer cannot be targeted. Route view offers only camera controls and Back to network.

## Project data

Each version 1 project owns its routes, stops, zones, free labels, basemap features, grid preferences, layer states, style overrides, vehicle preference and street map settings. New fields are optional for older projects. Routes store ordered stop IDs. Moving a stop updates every connected route. A crossing alone does not create a transfer. Each route may also list skipped stop IDs. Skipped stops and bend points retain path geometry and stay out of the service count and straight-line diagrams. A service choice applies to all visits to the same stop on one route.

Network coordinates use SVG units. The grid slider offers Fine, Small, Medium, Large and Wide at 8, 12, 24, 36 and 48 units respectively. Medium is the default. Older grid intervals remain active until the slider changes. Changing the grid affects snapping and dots. Stored coordinates stay in place. Route view derives positions from the network or stop order, then applies independent width and height factors. The camera and diagram controls are session state.

## Basemap and layers

Open [Layers](basemap.png) in network view. The drawing order from front to back is labels and landmarks, routes and stops, service zones, ordered basemap features and the optional street reference. The four editable groups have visibility and lock controls. The street reference stays underneath. Isolated route diagrams omit the basemap.

- Select River, Stream, Lake, Coast, Park, District, Road, Highway, Boundary, Path or Polygon to begin drawing. Each has defaults for curvature, paint and snapping. The magnet in the drawing guide controls feature snapping independently of transit snapping.
- Select a shape or layer row to edit its properties. Drag the body to move it or a vertex to reshape it. Click a plus to insert a point. Select a vertex and press Delete to remove it. Hide vertices for label work. A path label uses SVG textPath and can slide along and away from the centerline. Reverse path changes its reading direction. A free label moves relative to the feature center.
- The feature array stores the frontmost item first. Move up and Move down reorder entries. Each feature can be duplicated, locked, hidden or excluded from export. Area outlines, line widths, transparency and curve settings update immediately.
- Existing projects with scenery enabled and no feature array receive an editable Harbor River and two parks on load. An empty feature array stays empty. The basemap panel offers Add Harbor City scenery when empty. River extensions continue to the viewport edges and are excluded from fit and export bounds.

## Shared tracks and limited service

Open **Shared routes demo** in the project menu to explore [Juniper Bay](shared-routes.png). Five lines run together through Market St. Select the stop and toggle **Stops** or **Passes** per route. The route editor also offers a **Stop service** list. **Add variant** copies a route with shared stops and independent bends. **Duplicate** creates a separate offset copy.

Layout splits coincident track at overlap boundaries. Lane order follows connected bends and uses branch approach angles and the number of converging routes to reduce crossings. Shared tracks compress proportionally to fit 22 drawing units. Each lane's offset accounts for the widths of its neighbors. Shared stops span the lanes, while limited stops mark only the serving lanes and show small route codes by the label. Route selection dims other lines sharing the corridor. Coincident endpoint codes form compact stacks. These adjustments affect the drawing only. Very dense networks, conflicting branch orders and manually positioned labels may still require adjustment.

## Drawing and appearance

- **Select & pan** moves objects and pans on empty space. Space plus drag pans with any tool. **Bend route** (B) inserts a bend by clicking or dragging a segment. The route editor scopes this tool to one route. Use the bend toggle or Alt during route drawing for a single bend.
- **Add landmark** (M) saves a free label with a preset icon and optional visible name. Select a landmark, free label, stop or zone to edit its text style. Drag the corner handle to resize. Duplicating a stop label or zone name makes an independent text label.
- **Map style** offers Harbor, Underground, Midtown, Atlas, Citrus, Sorbet, Signal and Fjord. Customize style changes the palette, paper and text colors, corner radius, line width, stop markers and font. Each project retains overrides per preset, with separate paper and ink for light and dark maps. Dark interface, in the View panel, initially follows [Dark map](dark-mode.png) and can be set independently. Explicit route colors and imported feed colors take priority. DM Sans is embedded. Alternate fonts use the browser's installed fonts and fallbacks.
- **Map style → [Style by mode](mode-styles.png)** sets line width (40–140% of preset width), ordinary stop size (60–135%) and solid, dashed or dotted strokes independently for each mode. Bus defaults to 75% width and 85% stop size. BRT and the other modes default to 100% for both. Transfer symbols retain their own sizing. Existing projects inherit these defaults. The optional project fields `modeStyles` and `modeHierarchy` persist across preset changes. Switching off **Use mode styles** applies uniform styling while retaining edits. Reset restores one mode. Network views, route diagrams and exports share the same rendering rules.
- **[+ More colors](color-palette.png)** expands the 12 base swatches with 12 blends, 12 tints and 12 shades derived from the active palette, including customized colors. Routes, zones, labels and landmarks share this control. The pipette opens the browser's color picker. Six-digit hex (with or without #) and RGB channels from 0 to 255 update the same input. An incomplete or invalid field reverts to the last valid color on blur. A manually changed route color stays fixed across style changes.
- **View → Animated vehicles** enables up to three moving vehicles at a time. Reduced motion defaults to off for the animations. Each vehicle is a route-colored roundel with an upright front-view pictogram for its mode (Other shows a plain dot). Only a small pointer turns with the heading, so the pictogram never flips. Vehicles draw at 1.2× the icon size, scaled against zoom between 0.6× and 1.9× so they hold a steady screen size. The route list, the route editor's Mode label and the Style by mode cards reuse the same disc. Vehicles follow the actual SVG runs. Two seconds represent one service minute, with a ten-minute default for missing frequencies. The cap and trip duration can delay departures. This is a visual preview of frequency and does not simulate a timetable. Motion stays out of exports.

The editor stores projects in browser local storage under `transit-map-v1:<id>`. The current project ID uses `transit-current-v1`. Undo keeps up to 80 snapshots in memory. Browser storage can be specific to the file location or web origin. Download a project JSON file to back it up or move it between devices.

## Verification

Run `pnpm test` for geometry and model checks. For browser regression testing, open the standalone HTML in a fresh browser profile. Compare the initial screen with [the desktop preview](preview.png). Select a route and check the bar tints and animates, the More menu opens and Escape closes only the menu. Click an Extend handle, add points and press Done. Rename a new route and confirm the badge follows, then edit the badge and confirm the link button relinks it. Repeat at 1100px and 390px wide and with Dark interface. Draw a route, add a bend, join a shared stop, duplicate a route, edit the service metadata and use undo and redo. Add a variant and skip a stop. Check both straight-line orientations. Change the style, place a landmark, resize a label and export the SVG, PNG and JPEG. Reload the page, then reopen a downloaded JSON project. Use a small GTFS ZIP to check stop ordering and map alignment.

Right-click empty map, a route, a shared stop, a zone, a landmark and a basemap feature. Add a stop and a bend from the route menu, reorder and lock a feature, then undo each step. Open the menu with Shift F10 on a selected stop and move through it with the arrow keys. Press and hold on a touch screen and check that a short tap still selects and a drag still pans.

Also verify a saved map without a feature array. Move a river vertex, insert and remove a point, reposition a curved label, change layer order and verify lock and export behavior. Switch presets after customizing one, then switch back. Check both dark switches, animated vehicle colors, the three-vehicle limit and reduced motion. Repeat drawing and editing with a narrow viewport.

Change Bus to a dashed line, confirm that BRT stays solid and inspect a mixed-mode shared corridor. Disable and re-enable mode styles, change presets, export and reload. Switch a running route between modes and compare each vehicle with its preview. Check the swatches, browser picker, RGB and hex for matching colors and test undo with the palette expanded.

## Prototype scope

- A new session opens the editable Harbor City sample. Use the project menu for a blank map or a new demo copy.
- GTFS import merges feed stops into stations: by parent station, by matching names within 200 m (street order, direction suffixes and bay numbers are ignored, so both sides of an intersection join) and by any name within 25 m. Each route uses its most common stop sequence in its busiest direction, with short runs that only the other direction serves folded in; longer one-way detours are left out. Service days combine all of the route's trips, and frequency is the shortest headway in frequencies.txt. Stations keep the number of trips that call there and whether the feed marks them as timepoints, for stop simplification. GTFS-Flex service areas (stop_times rows with a `location_id` and no `stop_id`) become one service zone per polygon for each route, taken from `locations.geojson` across all of the route's trips: outer rings only, simplified to at most 240 vertices, typed Paratransit when `eligibility_restricted` is 1 and Microtransit otherwise. Branches, alternate patterns, service exceptions, shape matching and Flex location groups are outside the importer. Limits are 60 MB compressed, 220 MB of selected text files, 200 routes and 3,500 stations.
- Automatic label placement uses approximate text bounds for up to 350 stops. GTFS starts with labels off for 90 or more stops. Drag labels for manual adjustments.
- Street map uses OpenStreetMap tiles. The Street map switch at the bottom of Layers enables requests for the visible area. While it is on, latitude, longitude, map zoom and opacity appear under it and apply as you type, and Go to location recenters the camera on that point. Harbor City is fictional. The default street reference is Denver. Imported feeds use their geographic center.
- Exports include visible artwork in the active view. The basemap checkbox and per-feature export flags control background artwork. Exports omit grid dots, vehicles, editing controls and online tiles. Raster images are limited to 8,192 pixels on either side.
- Project data and GTFS files stay in the browser. No backend or shared project service is required.
