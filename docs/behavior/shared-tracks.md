# Behavior: Shared tracks and limited service

## Shared tracks and limited service

[Juniper Bay](../images/shared-routes.png) shows five lines running together through Market St. Select a shared stop and toggle **Stops** or **Passes** per route. Route settings also link to a **Stop service** page listing every stop on the route. **Duplicate** copies a route with shared stops and independent bends.

Layout splits coincident track at overlap boundaries. Lane order follows connected bends and uses branch approach angles and the number of converging routes to reduce crossings. Shared tracks compress proportionally to fit 22 drawing units. Each lane's offset accounts for the widths of its neighbors. Shared stops span the lanes, while limited stops mark only the serving lanes and show small route codes by the label. Route selection dims other lines sharing the corridor. Coincident endpoint codes form compact stacks. These adjustments affect the drawing only. Very dense networks, conflicting branch orders and manually positioned labels may still require adjustment.

Branches of one route are separate legs in the corridor layout (route id, then `/` and the branch id). A branch's first piece keeps the lane of the line it leaves, so it peels off without crossing its own route.

## Space between routes

Space between routes, beside Badge size in Customize style (and in Map options for fixed styles), sets the gap between lanes of a shared corridor in three steps saved as `laneGap`: None (unset, the original hairline gap), Small and Medium (30% and 60% of the corridor's average lane width, `laneGaps`). A corridor normally fits its lanes into 22 map units; with a gap it may widen by the gaps up to 30 (`CORRIDOR_MAX`). Past that, lanes and gaps thin together, so the gap keeps its proportion to the lines and lines are never thinner than with None. Shared station shapes span the whole corridor, gaps included. Reset style returns it to None. In glow styles (Chiba, Hallows) the glow softens the gap but the tubes read as separate at Medium; Wien's rows of car spaces separate cleanly at either step.
