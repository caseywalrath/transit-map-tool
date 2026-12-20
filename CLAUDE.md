# Notes for coding agents

Read [CONTRIBUTING.md](CONTRIBUTING.md) for conventions and [architecture_overview.md](architecture_overview.md) for the file structure. Behavior is documented in `docs/behavior/`.

Must-do rules:

- Use American English in all interface text, help and documentation.
- Rebuild with `pnpm build` and commit `dist/` and `Transit Map Builder.html` with every source change.
- Use design tokens from `styles.css`; no raw hex colors or pixel font sizes in rules, and no per-component `.dark` overrides.
- Put widths used from TypeScript in `src/breakpoints.ts`, matching the media queries in `styles.css`.
- Run `pnpm typecheck`, `pnpm test`, `pnpm lint` and, for interface changes, `pnpm build && pnpm test:e2e` before committing.
- Editor overlays use `accent` from `src/tokens.ts`; preferences go through `src/storage.ts`.
- Update the Structure table and `docs/behavior/` when responsibilities or behavior change.
- Any change to the saved project shape needs a migration and a `CHANGELOG.md` note.
- Do not put model names in commit messages. Write short, imperative summaries of the user-visible change.
