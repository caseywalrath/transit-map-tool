# Behavior: Basemap and layers

## Basemap and layers

Open [Layers](../images/basemap.png) in network view. The drawing order from front to back is labels and landmarks, routes and stops, service zones, ordered basemap features and the optional street reference. The four editable groups have visibility and lock controls. The street reference stays underneath. Isolated route diagrams omit the basemap.

- Select River, Stream, Lake, Park, District, Road, Highway, Boundary, Path or Polygon to begin drawing. Each has defaults for curvature, paint and snapping. The magnet in the drawing guide controls feature snapping independently of transit snapping.
- Select a shape or layer row to edit its properties. Drag the body to move it or a vertex to reshape it. Click a plus to insert a point. Select a vertex and press Delete to remove it. Hide vertices for label work. A path label uses SVG textPath and can slide along and away from the centerline. Reverse path changes its reading direction. A free label moves relative to the feature center.
- The feature array stores the frontmost item first. Move up and Move down reorder entries. Each feature can be duplicated, locked, hidden or excluded from export. Area outlines, line widths, transparency and curve settings update immediately.
- Existing projects with scenery enabled and no feature array receive an editable Harbor River and two parks on load. An empty feature array stays empty. The basemap panel offers Add Harbor City scenery when empty. River extensions continue to the viewport edges and are excluded from fit and export bounds.
