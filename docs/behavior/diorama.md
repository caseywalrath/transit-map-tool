# Diorama mode

Select **Explore 3D** beside Grid. The Porcelain city uses the current network, including visible routes for the selected service day. To try the example, open **Harbor City** from the project menu. The Harbor Line starts on the approach to Union Sq and heads toward Central.

- **Orbit** uses left drag to pan across the map. Drag with the middle button or hold Shift and left-drag to rotate and tilt. Right-drag up to raise the view or down to lower it toward the tabletop. Scroll to zoom. On touchscreens, drag with one finger to orbit and use two fingers to pan and pinch. Fit city resets the height and frames the tabletop.
- **Fly** uses drag to look, W/A/S/D to move and Q/E to descend or climb. Hold the on-screen arrows to fly along the viewing direction.
- **Follow** trails the selected vehicle. Select a route in the bottom bar or click a vehicle in Orbit. **Cab** looks forward along the track.
- Pause or resume the network and select a speed from 0.5× to 4×. Reduced motion starts the scene paused.
- **World settings** changes urban density, toggles floating station names and regenerates buildings and trees. The seed and density persist on this device for each project. Project JSON carries the map. A different device uses the default city settings.
- **Back to map** returns to editing. Escape closes settings first, then the city. Reopen Explore 3D after editing to rebuild the world.

## Neighborhoods

In **World settings → Neighborhoods**, select a station or a visible District from the basemap. Choose a type to rebuild the streets and buildings immediately. **View neighborhood** centers the orbit camera there. Choose **Automatic** to clear the override. Overrides persist on this device for this project and stay out of exported map JSON.

| Type | Street pattern and buildings | Harbor City example |
| --- | --- | --- |
| Downtown | Closely spaced, straight streets and stepped towers | Central |
| Mixed use | Mid-rise blocks with storefronts and awnings | Market St |
| Residential | Gently curving streets and paired townhouses | Garden |
| Suburban | Winding streets, detached homes and larger yards | Pine Hill |
| Industrial | Wide blocks with sheds and loading bays | Airport |
| Waterfront | Terraced buildings and open shoreline | Union Sq |

Automatic placement uses the transfer closest to the station centroid as the downtown center. Without transfers it uses the centroid itself. Station distance, transfers, nearby shorelines and industrial words such as “Docks” or “Airport” influence the choice. A drawn District controls the area inside its polygon, with higher layers first. Outside districts the nearest station controls nearby lots. Distant areas default to Suburban.

Bus and rail alignments, ferry landings and drawn roads guide the street network. Streets branch from stations and corridors. Buildings face the street and use the local neighborhood's lot size and setback. Urban density controls how many lots get buildings. Regenerate city changes the building mix, trees and street curves.

## Streets and stations

Select a station in **World settings → Neighborhoods** to see its station type, serving modes and corridor classes. Changing the neighborhood rebuilds both the street sections and station. A drawn District takes precedence over a station override inside it.

| Street | How it appears |
| --- | --- |
| Boulevard | Wide divided pavement, planted edges where space permits and wider downtown sidewalks. BRT and subway corridors keep boulevard width through outer neighborhoods. |
| Collector | Marked centerline and sidewalks. Access streets widen near transfers, BRT and subway stops. |
| Local | Narrow streets without centerlines. Some suburban dead ends have a circular turnaround. |
| Highway | Drawn highways get a divided roadway without sidewalks or direct building frontage. |
| Pier access | Short roads approach ferry landings from the sides. |

Crosswalks mark station approaches and collector intersections. Waterfront streets have wider walks. Industrial blocks have wider local roads. A single transit route can pass through several street classes.

Only routes serving a stop in the active network contribute to its station. Skipped stops, hidden routes and inactive service do not add platforms. Each serving route gets at most one platform, including routes that loop back or branch at a station.

- **Central** combines rail and light rail at a downtown transit center. Set Central to Suburban to compare the park-and-ride layout, then return to Automatic.
- **West End** has suburban rail parking. **Pine Hill** has a small bus shelter. **Airport** has a BRT platform with fare equipment.
- **Museum** combines rail and bus. **Union Sq** uses a waterfront interchange with timber decking and railings.
- Ferry landings use floating docks. Tram stops use compact shelters. Subway stations get covered platforms and fare equipment. The prototype displays subway and tram lines on elevated decks.

The planner checks both sides of the route and both approaches to a station. It keeps platforms, stairs and shelters clear of passing routes, including trains that skip the stop. Narrow corridors use compact islands. When no safe footprint fits, the vehicle still stops without a modeled platform. Parking and adjoining facilities require separate clear sites.

Each rail car follows the bend independently. Cab looks ahead from the leading vehicle. Elevated decks clear surface vehicles, and columns avoid bus and ferry paths. If another vehicle passes directly through the camera at a crossing, Cab hides that vehicle while it surrounds the lens.

## Traffic and pedestrians

**World settings → Ambient traffic** adds cars and vans on local streets, collectors, boulevards and highways. Cars slow down, queue behind other vehicles and yield before entering an occupied crossing. At competing approaches, pedestrians have priority, then highways, boulevards, collectors and local streets. Arrival time breaks ties. Waiting raises priority so side streets get a turn.

**World settings → Pedestrians** shows walkers independently of ambient cars. Pause, speed and reduced motion apply to both. Hiding a group releases its crossings. Turning pedestrians off leaves the paths in place.

Use **View neighborhood** and zoom in to see the connections. In Harbor City, try **Central** for platform stairs and transfers, **Museum** for a footbridge over the busway, and **Union Sq** for waterfront boardwalks. Tan paths connect platforms to other platforms, station entrances and neighborhood sidewalks. Stripes mark road crossings. A constrained platform can have people on the deck even when no nearby path fits.

Cars repeat local trips without planning turns or signal phases. The crossing rules govern ambient traffic and walkers. Transit vehicles keep their own timetable.

## Watching passengers

1. In Harbor City, pause playback on the Harbor Line. Open **World settings → Neighborhoods**, choose **Union Sq** and select **Watch platform**. This puts the Orbit camera beside the platform. At a shared station, the camera uses the selected route if it serves the platform.
2. Resume at **0.5×** for a close look. The ride bar shows **Alighting** as passengers step out, then **Boarding** as the queue moves through the open doors. The vehicle stays for 4.8 simulation seconds. Each aligned door admits up to two people. Late arrivals wait for another vehicle.
3. After Union Sq, choose **Central → Watch platform**. With **Station names** and **Pedestrians** enabled, a label such as **To Crosstown** follows a nearby passenger changing from the selected route. Zoom out slightly to follow the walk. At a shared station, select the connecting route in the ride bar and use **Watch platform** again to see its queue.

Passengers keep their appearance through a journey. They ride to the next usable stop, then exit or take one connecting service if a walking path is available. A transfer can involve waiting for the next vehicle. People may overlap on narrow paths. Constrained platforms can use a local queue and a simulated exit at the end of the deck. When no door reaches a platform, riders stay aboard. The prototype uses small illustrative queues and does not estimate demand or vehicle capacity.

## Landmarks

- **World settings → Landmarks** enables generated structures. Scroll to **Destination**, select a place and use **View landmark**. In Harbor City, try Stadium, Airport, Museum and Central · Observation tower. Fit city restores the overview.
- Visible map landmark symbols get first choice of nearby lots. Hiding the Labels layer removes those symbols from the next build. English station names can suggest additional buildings. Downtown, Waterfront and Industrial areas can add an observation tower, lighthouse or crane. Locations and sizes adjust to available space. A landmark can be omitted if the surrounding blocks are full.
- The traffic, pedestrian and landmark toggles are saved on this device for the current project. Generated structures and vehicles do not change the 2D map or exported project.

## Prototype scope

The prototype needs WebGL 2 and a visible route with two distinct points. Streets and buildings are illustrative. Rivers, lakes, coasts, parks and drawn roads use visible basemap shapes. Rail runs on elevated decks, buses use roadways and ferries follow water corridors. There is one vehicle per drawn leg, including separate branches. Vehicles pause at served stations and reverse at terminals. Timings are illustrative. Vehicles can still overlap at tight bends, same-level crossings and coincident tracks. Free flight has no collision detection. Exports use the 2D map.
