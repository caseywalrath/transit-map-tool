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
pnpm start
```

## Publish

Pushing to `main` builds the static app and publishes it to GitHub Pages using GitHub Actions.
