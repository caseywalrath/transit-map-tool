# Transit Map Builder

Conventions, including American English spelling, are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Run

Open [Transit Map Builder.html](Transit%20Map%20Builder.html) directly. This self-contained build includes the UI, icons, typeface, import code and licenses. It works offline except for street tiles.

For development, use Node.js 24 with pnpm. Run `pnpm install`, `pnpm build`, `pnpm test` and `pnpm start`. Open [the local editor](http://127.0.0.1:4173). Rebuild after changing TypeScript or updating the standalone copy.

## Structure

| File | Responsibility |
| --- | --- |
| `index.html`, `styles.css`, `mark.svg` | Editor shell, responsive layout, animation and brand |
| `src/model.ts` | Project schema, IDs, validation, route service, Harbor City and Juniper Bay examples |
| `src/styles.ts` | Map presets and fixed styles, per-mode rendering rules, typefaces, palette generation, color resolution, landmark choices and grid sizes |
| `src/bespoke.ts` | Drawing for the fixed styles: paper textures, line treatments (glow, gilt casing, frost, hand-drawn wobble, marker with hand-drawn lines and pen strokes, pixel stair steps, blueprint dashes, train-car spaces, each split into edgings drawn under every route and the line on top), stop and badge shapes (including scribbled Doodle stations), the compass, title block, frame and board ornaments, map furniture including the destination-ticket panel, mountain peaks and hills, the blueprint dimension line and the Art Deco legend frame |
| `src/colorPicker.ts` | Swatches, native color selection, RGB and hex input, and synchronization with the sidebar form |
| `src/geometry.ts` | Grid, octilinear segments, laying out each route's legs (main line and branches) for the network and Route view, arrowheads at route ends, label placement and map projection |
| `src/branches.ts` | A route as a tree: its legs, journeys, stops and edges, branch order and names, and end caps |
| `src/diagram.ts` | Route view's horizontal and vertical diagrams: the spine, anchor and stretches walked out from it with saved turns and bends, connecting-route lanes and arrows, and where labels and chips go |
| `src/detours.ts` | Whether a connecting route strays from a Route view diagram's line between two stops, and the loop drawn beside the line for it |
| `src/shaping.ts` | Shaping a horizontal or vertical Route view: turning and lengthening a stretch, a bend or an arrow by drag, menu or arrow keys; adding and removing bends; and Straighten here |
| `src/segmentLabels.ts` | Labels anchored to a stretch of route: the path through the route, the piece, orientation, side and fit, and dragging along the line |
| `src/badges.ts` | Automatic route badge placement along the lines for the current view, and the start-of-line badge for each route in Route view |
| `src/corridors.ts` | Collinear spans, shared lane ordering, variable line widths and transitions |
| `src/render.ts` | Network SVG, labels, grid and optional background tiles |
| `src/features.ts` | Basemap feature types, drawing defaults, project migration and validation |
| `src/scenery.ts` | Curved basemap paths, fills, symbols, labels and vertex handles |
| `src/baseUI.ts` | Basemap tools, layer stack and feature inspector |
| `src/connections.ts` | The routes a rider can change to at each stop of a route, for Route view |
| `src/vehicles.ts` | Route-colored circles and each fixed style's own vehicle, departure scheduling and motion along the rendered tracks |
| `src/world.ts` | Diorama snapshot of the network and landmark symbols, station distances, terminal extensions, car positions and ride timing |
| `src/neighborhoods.ts` | Districts, station catchments, street growth, access streets, turnarounds and street sections by neighborhood and mode |
| `src/stations.ts` | Served routes grouped by station, facility search, platform placement and clearance against every guideway |
| `src/traffic.ts` | Seeded lanes, intersection conflicts, crossing priority, braking, queues and the fixed-step street simulation |
| `src/walking.ts` | Platform access, weighted searches for sidewalk and transfer paths, footbridge placement and pedestrian trips |
| `src/passengers.ts` | Platform queues, stop alignment, door selection, boarding, alighting and transfers between services |
| `src/landmarks.ts` | Landmark candidates from map symbols, station names and neighborhood types, with a search for available lots |
| `src/porcelain.ts` | Street markings, sidewalks, clearance masks, footbridges, street-facing lots, vegetation, stations, tracks, landmarks, vehicles and instanced cars and pedestrians |
| `src/diorama.ts` | Explore 3D dialog, WebGL renderer, neighborhood selection and overrides, camera controls, station labels, playback and cleanup |
| `src/flourish.ts` | Editor-only animations laid over a redraw: new stops drop in and lines draw themselves along new stretches |
| `src/whimsy.ts` | Names for new stops and routes, and the wording of failure messages |
| `src/ambient.ts` | Editor-only ambient motion for fixed styles on a canvas over the map, style-switch transitions and the Miyamoto label typewriter |
| `src/ui.ts` | Header, tool buttons, controls, icons, route list, sidebar editors, route previews and shortcuts |
| `src/contextMenu.ts` | Right-click menus for the map, routes, stops, zones, labels, basemap features and drawing in progress |
| `src/app.ts` | Entry point: binds the late calls in `src/hooks.ts`, renders the sidebar list, header and map (`render`, `draw`), installs the modules' listeners in a fixed order and starts up |
| `src/state.ts` | Shared editor state (project, view, layout, tool, selection, drawing in progress, history, open editor, context menu) read as live bindings and changed through its setters, plus item lookups |
| `src/dom.ts` | The fixed page elements, the toast and small DOM helpers |
| `src/hooks.ts` | Late-bound calls from a module into one above it (bound by `src/app.ts`), so modules import each other without cycles |
| `src/inlineName.ts` | On a phone, the field over the map where a new label or landmark, or the selection from the peek bar's Rename, is named while the settings sheet stays down |
| `src/sheet.ts` | The sidebar as a drawer and as the phone's bottom sheet: heights, dragging, swiping a panel back, the peek title and its Rename and Color shortcuts, and room for the on-screen keyboard |
| `src/undoPill.ts` | The pill that names the last change with Undo, and after an undo Redo: above the peek bar on a phone, at the foot of the map elsewhere |
| `src/changeLabel.ts` | Names an undo step by comparing the project before and after it ("Moved Market St", "Deleted 3 items") |
| `src/quickColor.ts` | On a phone, the swatches the peek bar's Color shortcut opens over the map |
| `src/camera.ts` | Screen and map coordinates, zooming, eased flights, flicks, fitting the map and the Fit button |
| `src/bar.ts` | The header, its contextual action bar and More menu, the extend handles at a route's ends and the browser theme color |
| `src/menus.ts` | Popup menus and action sheets, their keyboard and swipe handling, the project menu and tooltips |
| `src/context.ts` | Map context menus: what is under the pointer, opening by pointer, long press or keyboard, and their actions |
| `src/modal.ts`, `src/exportDialog.ts` | The modal dialog and help, and the Export map dialog |
| `src/projects.ts` | Saving on the device, undo and redo, and opening, copying, downloading and importing projects |
| `src/drawing.ts` | The drawing tools: routes by clicks or strokes, stops on lines, bends, zones, basemap shapes, the pointer preview and leaving a tool |
| `src/editors.ts` | Sidebar item editors (route, stop, zone, label, basemap shape), opening and closing panels and their browser-history entry, and item actions such as delete, duplicate, straighten, lane swaps, transfers and vertices |
| `src/panels.ts` | Map options, Style by mode, Layers, inset and legend panels, and switching between the network and Route view |
| `src/multiSelect.ts` | Multi-selection: shift-click, picking by touch and area selection, the shared settings panel, arranging, merging and deleting, and the selection outline |
| `src/endDrag.ts` | Dragging a route's end handle: what letting go would do, its preview and applying it |
| `src/simplifyPanel.ts` | The Simplify network panel, its map preview, compression center handle, hold to compare and Apply |
| `src/streetAdjust.ts` | Adjusting the street map under the network by dragging, pinching and scrolling |
| `src/viewDock.ts` | Explore 3D and the Grid panel at the map's lower right |
| `src/input.ts` | Map pointer, touch, wheel and keyboard input: picking, dragging, panning, pinching, marquee selection, tool clicks, label sizing and inset frames |
| `src/actions.ts` | What each `data-act` button, switch and field does, and renaming the project in the header |
| `src/files.ts` | SVG, PNG and JPEG output |
| `src/routeEnds.ts` | Moving a route's end: trimming to an earlier stop, ending at another stop, a new end stop, and releasing stops that leave the route |
| `src/junctions.ts` | Junctions: bends several routes share, finding a bend to join, joining, detaching and the junctions among Route view's routes |
| `src/simplify.ts` | Network graph, stop scoring and whole-network stop simplification |
| `src/schematic.ts` | Whole-network layouts: compact scaling, greedy 45° straightening with refinement, the octilinear grid-graph schematic, and warping |
| `src/gridAlign.ts` | Putting a compressed network back on the grid by whole rows and columns |
| `src/compress.ts` | Space compression: radial falloff, density bands, shortened bridge runs, closing empty grid rows and columns, and nearest-stop carrying |
| `src/insets.ts` | Inset frame resizing and pointer-centered zoom |
| `src/pipeline.ts` | The Simplify network steps in order, with each step's result cached, plus presets and preview statistics |
| `src/gtfs.ts` | GTFS and GTFS-Flex ZIP import: stop merging and station names, laying trip patterns onto a route tree (main line and branches), pattern rows for splitting a route, timetable headways and service areas |
| `build.mjs` | esbuild browser bundle, licenses and standalone HTML generation |
| `serve.mjs` | Optional local server for the separate files |
| `test/geometry.test.ts` | Layout, transfer, validation, route badge and geometry tests |
| `test/badges.test.ts` | Route badge placement: coverage, clearance, zoom, panning, corridor stacks, the Route view start badge and the migration of older projects |
| `test/simplify.test.ts` | Stop scoring, detail levels and shape point thinning tests |
| `test/schematic.test.ts` | Straightening, grid layout, segment checks, scaling and warping tests |
| `test/compress.test.ts` | Compression methods, nearest-stop search and the cached Simplify pipeline |
| `test/gtfs.test.ts` | GTFS import, stop merging, route trees and branches, pattern rows and splitting, headways and Flex zone tests |
| `test/connections.test.ts` | Route view connections and their chips, project validation for insets and badges, inset resizing and zoom, source handles and filters, and microtransit schedules |
| `test/tools.test.ts` | Editing tools: the 45° lock, straightening, loops, lane swaps and transfer validation |
| `test/junctions.test.ts` | Joining and detaching bends and running routes together from a junction in Route view |
| `test/routeEnds.test.ts` | Trimming, moving and detaching route ends, branch limits and stops leaving a route |
| `test/routeInk.test.ts` | Fixed-style line ink split into edgings and the line |
| `test/whimsy.test.ts` | Names for new stops and routes, color-name changes, failure messages and vehicle pacing |
| `test/world.test.ts` | Ride timing, rebuilding from edits, district precedence, street hierarchy, station service, compact layouts and land protection |
| `test/e2e/` | Playwright browser tests and accessibility checks |
| `src/breakpoints.ts` | Screen-width breakpoints shared by TypeScript; they must match the media queries in `styles.css` |
| `src/tokens.ts` | The editor accent (`var(--violet)`) used by SVG overlays drawn from TypeScript |
| `src/storage.ts` | Device preferences in local storage under the `transit-map-pref:` prefix, with a one-time move of the old bare keys |
| `stylelint.config.mjs` | Stylelint rules that keep `styles.css` on its design tokens |
| `playwright.config.ts` | Browser test setup: serves the built app, desktop and phone projects |
| `tsconfig.json`, `tsconfig.test.json` | Type checking for the app, and for the tests with Node types |
| `sw.js` | Service worker for offline use of the published site |
| `.github/workflows/ci.yml` | Tests, type check, lint and build-output check on pull requests and pushes |
| `docs/` | Behavior reference (`docs/behavior/`), screenshots (`docs/images/`), design mockups (`docs/mockups/`) and feature plans (`docs/plans/`) |
| `CONTRIBUTING.md` | Project conventions and workflow |
| `CHANGELOG.md` | Notable changes by release |

## Data flow

The project model (`src/model.ts`) is saved in `localStorage` and drives everything else. Each redraw runs the render pipeline (layout in `src/geometry.ts`, corridors, then `src/render.ts` with the style code in `src/styles.ts` and `src/bespoke.ts`) and produces the SVG shown in the editor and exported by `src/files.ts`. The build (`build.mjs`) bundles the TypeScript with esbuild, embeds the fonts as base64 and writes the single-file `Transit Map Builder.html` along with `dist/`.

Editor modules share state through `src/state.ts`: they read its exports as live bindings and change them only through its setters, since an imported binding cannot be assigned. A module imports only modules below it; the few calls back up (to `render`, `draw` or an editor) go through `src/hooks.ts`, which `src/app.ts` binds at startup. Listeners on shared elements (the map, the document, the sidebar form) live in `install…()` functions that `src/app.ts` calls in a fixed order, because listeners on one element run in the order they were added.

## Diorama mode

The optional [Diorama mode](docs/behavior/diorama.md) runs client-side with Three.js and WebGL 2. Both builds bundle the renderer. Opening Explore 3D takes a fresh network layout and reuses its tracks, line colors and stops. Closing the dialog cancels the animation loop and releases the WebGL resources. The city seed and density use device preferences keyed by project ID.

In Orbit mode, `src/diorama.ts` anchors left drag to the tabletop under the pointer. Three.js OrbitControls handles panning near the horizon, rotation, tilt, zoom and touch gestures. Right drag moves the camera and its target together along the vertical Y axis, preserving the viewing angle and zoom.

The ride path and the physical deck share a centerline. Non-loop decks extend past the terminal to support the whole vehicle. Platform planning tests each rotated footprint against the full deck centerlines and previously placed platforms. The ground pass reserves platforms and station buildings. A separate walking mask distinguishes sidewalks, roads, water, busways and obstacles. The local path search starts at platform access points, favors sidewalks and adds striped crossings, waterfront boardwalks and short footbridges. Footpaths reserve space before landmarks and ordinary lots. A vehicle exclusion mask keeps driving lanes away from guideways and station infrastructure.

Cars and pedestrians share a 30 Hz simulation driven by the playback speed and pause control. Spatially indexed samples of offset lanes and ground-level walking paths identify conflicting intervals. Vehicles reserve adjacent crossings together and maintain following distance. Existing reservations take precedence, followed by pedestrians, road rank and arrival time. Waiting increases priority. Both groups use dynamic instanced meshes outside the static shadow cache. Traffic, pedestrian and landmark visibility are project-specific device preferences. Rebuilding the street plan restarts local trips while transit playback continues.

Each drawn leg has a vehicle and an onboard passenger list. Each station has a queue for each route with a platform. The ride clock maps the original stop distances to the planned platform centers and supplies the same pose to the vehicle, camera and passenger logic. During a 4.8-second stop, only aligned doors open. Alighting precedes boarding. One-way walking trips release street reservations on completion and remain idle until another rider needs them. Transfers retain rider identity through the walk and the connecting queue. Rebuilding the street plan resets passengers. Passenger state is local to the open scene.

Neighborhood overrides use the project and station or feature ID in device preferences. The street generator traces cross streets from stations first, then adds collectors between stations and local streets off collectors. A spatial index of samples detects nearby roads. The ground mask keeps proposed streets clear of parks and water, then reserves streets and stations before laying out lots. Type changes and regeneration rebuild the ground and buildings. Density changes reuse the street plan. Playback continues during these changes.

Street sections use the mode and local neighborhood to set pavement and sidewalk widths along a corridor. The station planner groups the network layout's served calls by stop and route ID, so a branch junction or loop contributes once per route. It reserves platform footprints before searching for nearby space for halls, plazas and parking. Station models belong to the ground group. A neighborhood change replaces that group while tracks and moving vehicles stay mounted.

## GitHub Pages

`.github/workflows/pages.yml` builds the app on pushes to `main` and publishes the static output through GitHub Pages. The Pages source must be set to GitHub Actions. The project site is `https://caseywalrath.github.io/transit-map-tool/`. Browser storage is scoped to the site origin, so projects saved in a local copy must be exported as JSON and imported on the published site. The site has a web app manifest (`manifest.webmanifest`, icons in `icons/`, drawn from `icons/app.svg`), so Add to Home Screen opens it full screen; the standalone HTML file leaves the manifest out.

## Behavior reference

Detailed behavior is documented by area in `docs/behavior/`:

- [Sidebar editing](docs/behavior/sidebar.md)
- [Simplify network](docs/behavior/simplify-network.md)
- [Header and contextual bar](docs/behavior/header-bar.md)
- [Where settings live](docs/behavior/settings.md)
- [Context menus](docs/behavior/context-menus.md)
- [Project data](docs/behavior/project-data.md)
- [Basemap and layers](docs/behavior/basemap-layers.md)
- [Shared tracks and limited service](docs/behavior/shared-tracks.md)
- [Drawing and appearance](docs/behavior/drawing-appearance.md)
- [Map detail and imports](docs/behavior/map-detail-imports.md)
- [Verification](docs/behavior/verification.md)
- [Prototype scope](docs/behavior/prototype-scope.md)
