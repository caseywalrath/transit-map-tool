# Contributing

## Language

Use American English in all interface text, help and documentation.

## Commands

Requires Node.js 24 and pnpm (the version is pinned by `packageManager` in `package.json`).

- `pnpm install` installs dependencies.
- `pnpm build` type checks, then bundles. Always rebuild and commit `dist/` and `Transit Map Builder.html` together with source changes. CI fails if they differ from a fresh build.
- `pnpm test` runs the unit tests.
- `pnpm test:e2e` runs the Playwright browser and accessibility tests against the built app (run `pnpm build` first). On a machine with a preinstalled Chromium, point `PW_CHROMIUM_PATH` at it.
- `pnpm lint` runs Stylelint.
- `pnpm typecheck` runs the TypeScript type check.

## Design tokens

- All interface colors, font sizes, weights, spacing, radii, shadows, motion and z-index values come from custom properties in the `:root` and `:root.dark` blocks of `styles.css`. Rules do not use raw hex colors or pixel font sizes; Stylelint enforces this.
- Dark mode works by remapping tokens in `:root.dark`, not by per-component `.dark` overrides.
- Editor overlays drawn in SVG from TypeScript (handles, snap markers, selection boxes, the text caret) use `accent` from `src/tokens.ts`, which is `var(--violet)`, rather than hex attributes. Exports never draw these overlays.
- Colors in `src/styles.ts`, `src/bespoke.ts` and `src/vehicles.ts` are map style data, not interface colors, and stay as data.
- Fonts: the interface and map font stacks and family names come from the `fonts` object and constants in `src/styles.ts`. Never retype them.

## Breakpoints

Widths used from TypeScript live in `src/breakpoints.ts` and must match the media queries in `styles.css`.

## Checking interface changes

Check every interface change in light and dark mode, at phone width (390 px) and at 320 px, with touch, and with reduced motion.

## Saved data

Projects are stored in `localStorage` under the `transit-map-v1:` prefix, with `version: 1` in the schema. Device preferences go through `getPref` and `setPref` in `src/storage.ts`, which store them under `transit-map-pref:`; never call `localStorage` with a bare key, since the published site shares its origin with other github.io projects. Any change to the saved project shape needs a migration (see the migration in `src/features.ts`) and, if the change is incompatible, a version bump with a migration path. Note it in `CHANGELOG.md`.

## Documentation

Keep the Structure table in `architecture_overview.md` current when a file's responsibility changes. Document behavior changes in `docs/behavior/`.

## Commit messages

Write a short imperative summary that describes the user-visible change, such as "Drop the Settings button where the chip already opens settings" or "Add Circuit Board fixed style". Run `git log` to see the existing style.

## Licensing

`build.mjs` copies third-party licenses into `dist/` and embeds them in the standalone file. When you add a dependency, add its license there.
