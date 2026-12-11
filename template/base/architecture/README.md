# __APP_NAME__ architecture

![How __APP_NAME__ works](__APP_SLUG__-architecture.png)

A one-page, comic-style map of how __APP_NAME__ runs. **This is the starter's placeholder: redraw it from the
repo's real files before the first launch** (README, CLAUDE.md, docs/, the Dockerfile or cloudflare.config.ts,
`.github/workflows/`, `package.json` and the server entry). Facts only, from what is on `main` today.

Panels to draw (fit them to the project):

1. Who uses it.
2. The front door (Cloudflare, your server's edge cache…).
3. Where it runs, with the code layers and the data stores.
4. Where its data comes from.
5. Shipping a change.
6. Scheduled jobs.
7. By the numbers.

The footer lists the sources and the commit: "Drawn by <who> · <date> · source: <files> (main @ <sha7>)".
When the architecture changes (hosting or the deploy path, data stores, services, outside sources,
scheduled jobs, or how this repo connects to our other apps), update the SVG and render the PNG again in the
same PR.

- `__APP_SLUG__-architecture.svg`: the source (hand-written SVG, edit this one). Canvas
  `viewBox="0 0 1600 1240"`, cream dotted background, thick-bordered numbered panels with an offset shadow,
  starburst stickers, Chalkboard SE with Comic Sans MS as the fallback.
- `__APP_SLUG__-architecture.png`: the picture, rendered from the SVG, 2400 px wide.

## Render the PNG (macOS)

Quick Look renders SVGs as squares, so render a centered square copy, then crop it. Run from the repo root:

```bash
T=$(mktemp -d)
sed 's/viewBox="0 0 1600 1240" width="1600" height="1240"/viewBox="0 -180 1600 1600" width="1600" height="1600"/' architecture/__APP_SLUG__-architecture.svg > $T/render.svg
qlmanage -t -s 3200 -o $T $T/render.svg >/dev/null
cp $T/render.svg.png architecture/__APP_SLUG__-architecture.png
sips -c 2480 3200 architecture/__APP_SLUG__-architecture.png >/dev/null && sips -Z 2400 architecture/__APP_SLUG__-architecture.png >/dev/null
```

Then open the PNG and check that no text overflows its box, arrows point the right way and nothing is cut off.
