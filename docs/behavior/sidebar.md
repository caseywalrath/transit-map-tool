# Behavior: Sidebar editing

## Sidebar editing

The left sidebar switches between the network or route navigator and a single inline editor. The editor keeps its form mounted when the map redraws, preserving focus and draft values during pan and zoom. Selecting a route in the list or on the map opens [route settings](../images/route-settings.png): badge and name, color, mode, frequency, days and stop service. Actions on the route live in the header bar, so the form holds settings only. Stops, labels, service zones, layers and map options share the same sidebar.

A route's badge follows its name until the badge is edited. The first number in the name becomes the badge (Route 12 Rapid gives 12), otherwise the initials of up to three words (Harbor Night Owl gives HNO). New routes start as Route N with badge N. Typing in the badge field unlinks it. The link button beside the field matches it to the name again. Routes store this as the optional `autoCode` flag. Duplicates keep a distinct numeric badge and start unlinked. GTFS imports use `route_short_name` when present and stay unlinked.

The Routes heading includes a session-only service filter. All days shows the full list, including routes without a calendar. Weekday matches any Monday through Friday. Saturday and Sunday match individually. Microtransit zones use the same day controls and filter. Missing zone schedules default to every day. Other zone types ignore schedules. The filter affects route and zone lists, network drawing, connections, insets, the legend and exports without changing saved visibility. Route settings and bulk edits change only the chosen group. Explicitly enabling Weekday sets all five days. Other edits preserve partial GTFS weekday schedules.
