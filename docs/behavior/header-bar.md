# Behavior: Header and contextual bar

## Header and contextual bar

The 48px header holds the brand mark (which opens the project menu), the project name and menu, an icon-only save status, the contextual bar in the middle, then undo, redo and Export. Projects save on every change. Ctrl S (Cmd S) saves immediately and confirms with a toast. The project menu offers Rename, Save a copy, New, Open, the two demos, Download, Import, GTFS import and Clear map.

The bar replaces the floating map toolbar and changes with the selection:

| State | Bar contents |
| --- | --- |
| Nothing selected | Select & pan, Stop, Text, Landmark, then Erase. Draw route (L), Draw zone (P) and the Bend tool (B) keep their shortcuts. Draw route and Draw zone are also in the sidebar and the map menu. |
| Route | Route chip with its badge, Settings when the editor is closed, Extend (or Draw route when empty), Add stop, Bend, Route view, More (Duplicate, Hide, Delete). |
| Stop | Stop chip with the badges of the routes serving it, Settings, Extend from here, Show or hide label, Make bend, More. A bend offers Make stop and Delete. |
| Zone, label, landmark, basemap feature | Chip, Settings, Duplicate, a visibility toggle where it applies, More. |
| Drawing a route | Route chip with its stop count, Undo point, Bend next, then Done (or Cancel before the first point). |
| Drawing a zone or basemap shape | Corner or point count, Undo, Snap for shapes, Discard and Finish (enabled from three corners for zones). |
| Bend tool, route view | Chip with Done or Back to network. |

Selected routes, zones and the drawing states tint the bar with the item's color. Clicking empty space and pressing Escape clear the selection, or return the sidebar to the list first when an editor is open. When the state changes the bar pulses a ring in the accent color, the chip slides in and the buttons rise in a 22ms stagger; the reduced-motion setting replaces all of this with a short fade. Choosing the tool in use again puts it down and returns to Select & pan, as does the close button on the hint shown while a tool is in use. On a phone the bar is docked under the header as one block, full width and 58 px tall with no gap or rule between them and no pulse ring; it leaves out Select & pan, since Select is where the map rests and those two ways return to it, and its six tools take 50 px buttons with 24 px icons, shrinking to fit at 320 px. A selected route shows only its badge in the chip, since its color and code already name it, with no name or arrow; tapping the badge still opens Route settings, and the chip keeps the name as its accessible label. Its five actions take buttons up to 58 px wide with 24 px icons, 47 px at 320 px wide. Wherever the chip opens settings (screens 930 px wide or less, with settings closed), the bar leaves out the Settings button for routes, stops, zones, landmarks and basemap features, since the chip and the sheet's peek row ("Crosstown · Route settings") already open them. Desktops and tablets keep the name. A polite live region announces the new state. Keyboard focus stays on the same action when it survives the change, and otherwise moves to the bar's main button. Below 1240px the secondary buttons become icon-only with tooltips. Below 740px the bar floats as a pill under the header and hides while the sidebar is open over the map.

A selected route shows a violet plus handle past each end, beyond its terminal badge. Clicking one continues drawing from that end. The handles share the route's context menu.
