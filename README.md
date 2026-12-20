# Transit Map Builder

A browser based editor for designing schematic transit networks. Projects are saved in local browser storage and can be exported as SVG, PNG, or JPEG.

## Use

Open the published site at <https://caseywalrath.github.io/transit-map-tool/> or open [Transit Map Builder.html](Transit%20Map%20Builder.html) offline.

## Develop

Requires Node.js 24 and pnpm.

```sh
pnpm install
pnpm build
pnpm test
pnpm test:e2e
pnpm lint
pnpm typecheck
pnpm start
```

See [architecture_overview.md](architecture_overview.md) for the file structure and [docs/behavior/](docs/behavior/) for behavior.

## Publish

Pushing to `main` builds the static app and publishes it to GitHub Pages using GitHub Actions.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. See [LICENSE](LICENSE).
