# Diorama Mode handoff

Run Git and build commands from the repository root. The prototype started from main at b32d8ad.

## Try it

Open **Transit Map Builder.html** in a WebGL 2 browser. Reload an already open tab. Choose Harbor City in the project menu, then Explore 3D. Follow and Cab start on the Harbor Line approaching Union Sq. In World settings → Neighborhoods, select Central, switch Downtown to Suburban and use View neighborhood. Return to Automatic to restore the downtown station.

## Current build

- For passenger playback, pause at launch and use World settings → Neighborhoods → Union Sq → Watch platform. Resume at 0.5×. Alighting precedes boarding. Switch the view to Central after departure. Leave Station names on to see the connecting route above a transferring rider. Harbor Line reaches Union Sq around 2.6 seconds and Central around 15 seconds of simulation time.
- See src/passengers.ts for platform alignment, door and queue assignments, onboard riders and transfers. The same rider walks the transfer path and joins the next queue. Street agents park at the end of their one-way path. Rebuilding streets resets the queues. The 4.8-second dwell applies to 3D playback.

- Orbit mouse controls use left drag to pan, middle drag or Shift + left drag to rotate and tilt, right drag up or down for height, and scroll to zoom. Fit city resets the view. Touch gestures are unchanged.
- Porcelain city, four cameras, vehicle playback, six neighborhood types, station and District overrides, route-based street hierarchy and mode-specific station layouts. Both browser and standalone builds are current.
- The cab looks down the track from the lead car. Rail cars articulate through bends, terminal decks extend under the full vehicle, and the platform planner tests all passing guideways. Harbor City has 47 platforms. The Juniper Bay test fixture has 42, including 10 compact islands.
- World settings includes Ambient traffic, Pedestrians and Landmarks. Use View neighborhood and zoom in at Central, Museum or Union Sq to see stairs, pedestrian bridges and timber boardwalks. Scroll down to Destination and use View landmark to try Stadium, Airport or Central · Observation tower.
- Cars reserve conflicting crossings, brake and queue. Pedestrians have priority at free crossings. The two groups share playback with transit and can be hidden independently. Walking routes run between platforms, forecourts and sidewalks.
- Start with architecture_overview.md and docs/behavior/diorama.md. Source modules include src/world.ts for tracks and timing, src/neighborhoods.ts for streets, src/stations.ts for facilities, src/traffic.ts for moving cars, src/landmarks.ts for lot selection, src/porcelain.ts for geometry and src/diorama.ts for controls.
- See src/walking.ts for pedestrian connections and src/traffic.ts for the shared 30 Hz simulation. Device preferences hold neighborhood overrides, seed, density and all three toggles. They are absent from exported project JSON. Transit vehicles can still overlap at same-level crossings. Constrained stops may lose structures. Subway and tram lines use elevated decks.

## Verification and restart

182 unit tests passed, along with both TypeScript checks and CSS lint. The tests in test/passengers.test.ts cover waiting, alighting, boarding, a complete Central transfer, compact and displaced platforms, direction changes and missing platforms. Chromium checks covered desktop and 390 and 320 px touch screens. With seed 2971, four simulated minutes at 0.1-second intervals produced 10 completed transfers in Harbor City and 21 in Juniper Bay. No rider appeared twice in a frame and all sampled stops had an aligned door. The earlier full browser suite had one phone swipe/reopen failure in test/e2e/phone.spec.ts:31, reproduced on original main.

Use Node 24 and the project's pinned pnpm 10.28.0. The installed pnpm 11 blocked esbuild's install script. The installed dependencies worked with node build.mjs, direct TypeScript and Stylelint commands, and node --experimental-strip-types --test --test-isolation=none test/*.test.ts. Rebuild both tracked outputs together after changes.

Next options include crowd spacing, multi-stop passenger journeys, turning traffic and signals. Riders currently travel one stop per service with at most one transfer. Pedestrians can pass through one another, and the ambient crossing rules do not dispatch transit vehicles.
