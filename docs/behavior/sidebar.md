# Behavior: Sidebar editing

## Sidebar editing

The left sidebar switches between the network or route navigator and a single inline editor. The editor keeps its form mounted when the map redraws, preserving focus and draft values during pan and zoom. Selecting a route in the list or on the map opens [route settings](../images/route-settings.png): badge and name, color, mode, frequency, days and stop service. Actions on the route live in the header bar, so the form holds settings only. Stops, labels, service zones, layers and map options share the same sidebar.

A route's badge follows its name until the badge is edited. The first number in the name becomes the badge (Route 12 Rapid gives 12), otherwise the initials of up to three words (Harbor Night Owl gives HNO). New routes start as Route N with badge N. Typing in the badge field unlinks it. The link button beside the field matches it to the name again. Routes store this as the optional `autoCode` flag. Duplicates keep a distinct numeric badge and start unlinked. GTFS imports use `route_short_name` when present and stay unlinked.

Under the Routes heading (and the Route heading in Route view) a row of day buttons filters by service for the session: All, Weekday, Saturday and Sunday, styled like Days of service in route settings. All shows the full list, including routes without a calendar. Weekday matches any Monday through Friday. Saturday and Sunday match individually. Microtransit zones use the same day controls and filter. Missing zone schedules default to every day. Other zone types ignore schedules. The filter affects route and zone lists, network drawing, connections, insets, the legend and exports without changing saved visibility. Route settings and bulk edits change only the chosen group. Explicitly enabling Weekday sets all five days. Other edits preserve partial GTFS weekday schedules.

Route settings also has Line (Mode default, Solid, Dashed or Dotted, shown as samples only on a phone), Start and End (Terminus or Arrow), and a Branches list: Main line first, then each branch, named "To" its last stop unless renamed, with its line style and frequency. A branch opens its own panel with Name, Line, Frequency, Days (limited to the route's days), End and Delete branch. A label on a line shows the stretch it belongs to ("On Crosstown, Market St to Central"), with Side, Mark across the line and Detach; any label can be Italic.

### Going back from a panel

An open panel steps back with its back arrow, Cancel, Escape, or the browser's Back: Android's Back button or gesture, Safari's edge swipe and a mouse's back button. An open panel holds a single entry in the browser history, so Back closes it, or returns to the panel it was opened from, instead of leaving the page. When a panel closes any other way, its history entry is removed.

On a phone, swiping an open panel to the right also steps back. The panel follows the finger over the route list, shown at full strength, or over a plain sheet when it returns to another panel. Released more than a third of the way across, or with a flick, it goes back; otherwise it springs back into place. Sliders, color pickers and rows that scroll sideways keep their own swipes. With reduced motion the panel doesn't slide, and only the release counts.
