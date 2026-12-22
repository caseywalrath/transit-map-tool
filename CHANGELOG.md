# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Route badges and the legend tell modes apart in every map style: outlined for Bus and Ferry, lined for BRT, solid for the rest. Style by mode has a Badge choice for each mode. Saved as an optional `badge` in `modeStyles`; older projects open unchanged in shape and take the new badges.
- With Snap on, Simplify network's compression sliders keep stops on the current grid and level and upright lines straight. Changing the grid while the panel is open updates the preview.
- Detaching a route from a junction moves its bend visibly off the junction, and small drags no longer rejoin it by accident. Detaching a route's end from a shared stop puts the new end off to the side. Saved as an optional `apart` flag on the detached bend; older projects open unchanged.
- In a horizontal or vertical Route view, a connecting route that leaves the line between two stops on the map is drawn as a loop beside it. Drag its badge, or use its menu, to set how far out it goes, switch sides or run it along the line. Saved as an optional `detours` map in each route's `routeViews` setup; older projects open unchanged.
- Badge frequency (Normal, Fewer or One per route) and Combine badges (one badge for same-color routes on shared track), beside Badge size, make route badges less intrusive. Saved as optional `badgeEvery` and `badgeMerge`; older projects open unchanged.
- In a horizontal or vertical Route view, a connecting route's arrow can turn straight back to run beside the line, and does so by itself when the route runs back along the line on the map. A saved arrow turn can now be −4 (180°) as well as −3 to 3; older projects open unchanged, but earlier versions reject a project that uses it.
- An arrow at a route's end can run on any distance past its last stop: drag the plus handle beyond the arrow on the network map, and back onto the stop to return it to its usual length. The saved project shape is unchanged.
- Bring to front and Send to back in a route's menu choose which line is drawn on top where routes cross, without reordering the route list. Saved as an optional `layer` on each route; older projects open unchanged.
- Route view badges can be dragged to a new place, and hidden from their menu (Hide badge), with Delete, or from the new Route badge switch in the Route section, which also brings them back. Reset position in the menu returns a badge to its usual place. Saved as an optional `badges` map in each route's `routeViews` setup; older projects open unchanged.
- GTFS import draws each route's patterns as a main line with branches, instead of keeping only its most common pattern. Branches get their own frequency and days, and frequencies come from the timetable when the feed has no frequencies.txt. A new Arrange patterns step can send a route's patterns to separate routes. Station names drop a trailing NB, SB, EB or WB, and nearby stops named W 112th Ave and 112th Ave, or 104th Ave and 104th Ave BRT, merge into one station. The saved project shape is unchanged.

- A route can end in an arrow, for a line that carries on beyond the map: Arrow at start and Arrow at end in the route's menu, or Start and End in its settings. Saved as an optional `ends` on each route (`{start?, end?}`, each `'terminus'` or `'arrow'`).
- A route can have its own line style, Solid, Dashed or Dotted, in place of its mode's. Saved as an optional `pattern` on each route.
- Routes can branch: Add branch in a stop's menu draws a new branch from there, and the route's settings list its branches, each with its own name, line style, frequency, days and end. Saved as an optional `branches` list on each route; older projects open unchanged.
- Add label here, in a route's menu, places a label beside that stretch of line, in network view and Route view alike. Drag it along the line or across to switch sides; its settings have Side, Mark across the line and Detach. Saved as optional `on` and `italic` fields on a label.
- Route view can show several routes in one diagram (Add route), and any connecting route as an arrow off the diagram instead of a chip. Horizontal and vertical diagrams branch where the routes do.
- In a horizontal or vertical Route view, drag a stop to turn the stretch before it in 45° steps and change its length, or drag an arrow's badge; the stop's menu and the arrow keys do the same, and Straighten here or Reset shape undo it.
- Each route's Route view setup (layout, direction, routes shown, arrows, hidden stops and shape) is saved with the project, as an optional `routeViews` keyed by route id.
- A second click on a branch opens its settings, and a branch's menu has Branch settings. Stop service is now a page of its own, opened from the bottom of Route settings.
- In a horizontal or vertical Route view, a branch's first stretch can now turn up to 135°, so it can angle back toward either end of the line it leaves.
- Branch settings open with a small diagram of where the branch leaves its line, in place of the "On … from …" line.
- On larger screens, the undo pill now appears at the foot of the map after each map edit, and the map's right-click menu leads with Undo and Redo, each naming its change.
- Horizontal and vertical Route views take bends: double-click the line, or choose Add bend in its menu, then drag the diamond to jog the line; the bend's menu removes it. Saved as an optional `bends` list on a stretch's turn in `routeViews`; older projects open unchanged.
- Route view's Reset scale and Reset shape become one Reset control. Reset distances returns stop spacing (Width, Height and every stretch's length) to the usual while keeping turns and bends, and no longer moves the map; Reset shape clears the whole shape.
- Doodle draws rivers between two hand-inked banks, highways as two pen lines and mountains as doodled peaks.
- Doodle cross-hatches zones in their color inside a hand-drawn dashed outline.
- Moderne's vehicle is a night train: a locomotive and two sleeper coaches with lit windows that bend round curves, in place of the gold bullet and its steam puffs.
- Doodle looks hand drawn throughout: lines taper and sway like a pen, corners turn unevenly, stations are loops drawn by hand, parks and water are hatched in loose strokes, and stop names sit at a slight tilt.
- Space between routes, under Customize style, adds a Small or Medium gap between routes that share a corridor. It is saved as an optional `laneGap` (1 or 2); older projects open unchanged.
- Bends of different routes snap together into junctions: place or drag a bend onto another route's bend and the routes share it, turn together and run side by side through it in Route view. Alt-drag a junction to pull one route off it, or choose Detach [route] in its menu. The saved project shape is unchanged.
- Drag a selected route's end handle to move where the route ends: back along the line to trim it, onto another stop to end there, or onto open map to give it its own end stop (a shared terminus stays put for the other routes). A click on the handle still extends. A stop's menu adds End and Start [route] here, and Detach [route] from this stop. The saved project shape is unchanged.
- Right-click a stop and choose Draw Route from here to start a new route at that stop.
- Zones have a Fill opacity slider with five steps, from the faint default tint to a solid one. It is saved as an optional `opacity` on each zone (10, 20, 30, 45 or 60); older projects open unchanged.
- On a phone, a pill above the peek bar names each change ("Moved Market St", "Recolored Crosstown") with Undo beside it, and after an undo offers Redo.
- On a phone, the peek bar holds shortcuts while an item is selected: Rename, and for routes, zones, labels and landmarks a Color dot that opens their base colors over the map, so neither needs the sheet raised.
- On a touch screen, Select more in the press-and-hold menu selects several items: each tap adds or removes one and a one-finger drag selects an area, until Done.
- On a phone, a new label or landmark is named in a field over the map, with the settings sheet left down.
- On a phone, Map style and Customize style open as panels of their own instead of expanding in place.
- On a phone a project opens zoomed in closer than on a larger screen, so its names are legible; Fit shows the whole map.
- On a phone, swipe an open panel to the right to go back. The browser's Back, including Android's Back gesture and Safari's edge swipe, now closes the open panel instead of leaving the page.
- The project menu's demo item is now named Harbor City and opens the Harbor City sample; the Shared routes demo is removed from the menu.
- Continuous integration that runs tests, the type check, lint and a build-output check on pull requests and pushes.
- Playwright browser tests and accessibility checks.
- A service worker for offline use of the published site.
- The browser theme color follows dark mode.
- An MIT license.
- `CONTRIBUTING.md`, `CLAUDE.md` and this changelog.

### Changed

- In Route view's sidebar, the route picker is a plain row without a box, lined up with the routes added below it, and long badges such as BRT-S stay on one line.
- Bus lines and stops draw at the same size as other modes by default, so existing maps show thicker bus lines. Widths set in Style by mode are kept.
- Corbusier, Moderne and Rohan fill the badges of modes set to Solid, where every badge was hollow before.
- Parallel routes too close together to fit side by side are drawn as lanes of one corridor instead of overlapping, and a crossing two routes can't avoid is put under a stop they share. Saved positions don't change. Maps with Swap lanes on may need it turned off where the automatic order is now right.
- Right-click menus are shorter. The map's menu no longer repeats Center, Zoom in, Zoom out, Fit map, Show grid, Snap to grid or Layers, which have their own controls; Route view menus drop the camera items too. A route's menu offers Extend and the arrow for the end nearer the pointer, named by its end stop, lists Swap lanes only for the routes beside it there, and leaves out Show route badges (in Route settings) and Open in route view (on the route bar). Include in exports moves to a basemap feature's settings, and Duplicate label to the bar's More menu for stops and to the zone's name for zones. Entries that could not act at that spot, such as Send to back for a route already at the back or Remove corner on a three-cornered zone, are left out instead of greyed.

- Shared track looks more even. Lines are thinned to no less than 75% of their width, so a busy corridor widens instead. A line no longer tapers along a straight stretch or into a bend: each straight leg keeps one width, and the change goes under the station mark where the line joins or leaves other lines, along the short diagonal where it moves into its lane, or around the curve of a corner. The saved project shape is unchanged.
- On the network map, corners of different routes that nearly meet are drawn as one point, so the routes share track instead of running slightly apart. Saved bend positions are unchanged.
- Lines sharing track keep one width through the whole shared stretch instead of thinning and widening at each merge, so merges no longer show notches or gaps between lanes.
- Simplify network: Even out empty gaps holds the compression center still and closes space in towards it, so a long line out one side no longer pulls the whole map towards the outskirts, and it measures busy areas against the busiest quarter of the map so long sparse lines no longer leave the core untouched. Longest run is now a percentage of the map's longer side. The panel drops its explanatory notes and step numbers.
- The Add stop icon is a plain ring, without the center dot.
- The Bend tool has a new icon: a straight line lifted into a corner, in place of the curve with handles, so it reads at toolbar size.
- The Map style gallery no longer lists the style in use; the Map style row already names it.
- Wien sets station names in semibold without the swallowtail ribbons behind them.
- Undo and redo on a narrow screen leave a lowered sheet or closed drawer as it was instead of opening it.
- On a phone the peek bar drops its chevron and a tap no longer raises the sheet; swipe it up instead. Enter or Space on its handle still opens it.
- A finger must move 10 px before it drags an item, up from 4 px, so a wobbly tap on a selected stop no longer nudges it. Pans still start at 4 px.
- On a phone, tapping the map no longer raises the settings sheet, not even a second tap on the selected item or a new label, landmark or route; the peek bar names the settings and a swipe up opens them.
- Drawing a route no longer draws a freehand stroke when dragging: a drag pans the map, clicks and taps place stops, a touch tap first previews the next stop and a second tap places it, and the last stop placed can be dragged to adjust it.
- Interface colors, type, spacing, radii, shadows, motion and z-index values now come from design tokens in `styles.css`; dark mode remaps the tokens.
- Screen-width breakpoints used from TypeScript live in `src/breakpoints.ts`.
- Editor overlays take the accent color from the stylesheet, so they follow dark mode.
- Fixed map styles have allusive names, like the standard styles: Vellum (was Parchment), Chiba (Cyberpunk), Corbusier (Blueprint), Miyamoto (8-bit), Dessau (Bauhaus), Moderne (Midnight Express), Doodle (Sketchbook), Solstice (Winter), Hallows (Halloween), Hanami (Cherry Blossom), Wien (Grand Tour) and Flux (Circuit Board). Rohan keeps its name. Saved projects are unaffected, since they store each style by key.
- Route badges sit on the lines only and place themselves for what is on screen: every visible route gets at least one, more appear as you zoom in, they keep clear of stops, labels and other badges, and routes sharing a corridor stack theirs together. End-of-line badges, dragging badges, Reset badge position and the mid-route badge density slider are gone; the Route badges switches and Badge size remain. Opening an older project drops its saved badge positions (`badges` on each route) and badge density (`badgeDensity`).
- Route view marks the route with a single, slightly larger badge at the start of the line, joined by a short stub: at the left or top of a horizontal or vertical diagram (following Flip direction), or past the first terminus in the drawn layout.
- Route view shows connecting routes as small chips at each stop instead of redrawing their lines: one per route that calls there, outlined for a walking transfer. Routes that pass without stopping no longer appear. Stops with connections draw as interchanges, the Stops list in the drawer shows the same chips, and Connecting routes is on by default. The per-route Show and Label checkboxes are gone.
- The service day filter is a row of buttons (All, Weekday, Saturday, Sunday) under the Routes heading, matching Days of service in route settings, instead of a dropdown.
- The long architecture overview is now a short structure guide; behavior is documented by area in `docs/behavior/`, and screenshots moved to `docs/images/`.
- Device preferences (sheet height, export choices, the gesture hint) are stored under a `transit-map-pref:` prefix; values saved under the old bare keys move over once.
- The editor code in `src/app.ts` is split into modules by area (state, sheet, camera, header bar, menus, projects, drawing, editors, panels, multi-select, input and actions); behavior is unchanged.

### Fixed

- A right-click in the first moments after the page loads opens the menu instead of being ignored.
- Hiding a stop in Route view no longer breaks a connecting route's line there into two arrows.
- In Moderne, Wien, Flux, Solstice, Chiba, Hallows and Doodle, a line's edging, halo or pad no longer covers part of the line beside it in a shared corridor: edgings are drawn under all the lines, so every lane shows at its full width.
- A project with a branch turned past 90° in Route view was rejected when reopened or imported; saved turns may now reach 135°.
- Moving vehicles no longer speed up while a route is being adjusted; a redraw used to advance their clock.
- On a touch screen, tapping a button or menu item no longer flashes gray before it acts: the browser's tap highlight is off and hover highlights apply only where a pointer can hover.
- Route badge and marker text stays readable on light route colors: white unless the color is too light for it (below 2.4:1 contrast), dark otherwise. Amber and cyan badges now take dark text, while green, orange and pink keep white, on the map, in exports and in the interface.
- A click in the sidebar in the first moments after the page loads is no longer ignored.

## [0.1.0]

### Added

- A schematic transit map editor that runs in the browser, with projects saved in local storage and export to SVG, PNG and JPEG.
- Network and Route views with drawn, horizontal and vertical layouts, transfers, loops and legends.
- Drawing tools: drag to draw routes, bends, shared stops and corridors with lane ordering, partial service, service zones and multi-select.
- A contextual header bar and right-click context menus for the map, routes, stops, zones, labels and basemap features.
- Basemap layers with curved features, landmarks, labels and an optional street map with an adjust mode.
- Map insets, Route View connections and service filters.
- Simplify network: stop ranking, 45° straightening, a schematic grid layout and space compression.
- GTFS and GTFS-Flex import with stop merging, trip patterns and service areas.
- Mode styles with width, stop size and solid, dashed or dotted strokes, plus a color palette with a range for each color.
- Ten fixed map styles with bundled fonts, textures, line treatments, vehicles and ambient motion, including Rohan, Circuit Board and Grand Tour.
- Animated vehicles on routes, and small touches such as dropping stops, self-drawing lines and playful names.
- Phone support: a docked toolbar, bottom-sheet panels, action-sheet menus, forgiving taps and safe areas.
- Dark interface, GitHub Pages publishing, a web app manifest and a self-contained offline HTML build.
