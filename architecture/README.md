# starter architecture

![How starter works](starter-architecture.png)

A one-page, comic-style map of how the starter works: a developer picks one of two stacks (TanStack-on-Cloudflare or TanStack-on-Bun), gets a monorepo with one logic layer and two typed doors, adds optional add-ons, and how the starter itself is checked. The placeholder every generated project starts with lives in `template/base/architecture/`. When the setup changes, update the SVG, then render the PNG again.

- `starter-architecture.svg`: the source (hand-written SVG, edit this one).
- `starter-architecture.png`: the picture, rendered from the SVG.

## Render the PNG (macOS)

Quick Look renders SVGs as squares, so render a centered square copy, then crop it. Run from the repo root:

```bash
T=$(mktemp -d)
sed 's/viewBox="0 0 1600 1240" width="1600" height="1240"/viewBox="0 -180 1600 1600" width="1600" height="1600"/' architecture/starter-architecture.svg > $T/render.svg
qlmanage -t -s 3200 -o $T $T/render.svg >/dev/null
cp $T/render.svg.png architecture/starter-architecture.png
sips -c 2480 3200 architecture/starter-architecture.png >/dev/null && sips -Z 2400 architecture/starter-architecture.png >/dev/null
```

Then open the PNG and check that no text overflows its box, arrows point the right way and nothing is cut off.
The fonts are Chalkboard SE (macOS), with Comic Sans MS as the fallback.
