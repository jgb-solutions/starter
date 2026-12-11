---
name: modern-web-guidance
description: Chrome's Modern Web Guidance, kept here as plain files. Read the matching guide before building or changing a dialog, popover, menu, tooltip, table, form, animation, view transition or another HTML, CSS or browser-API feature, to learn the platform's current way and which browsers have it. No command-line tool; search the guides folder.
---

# Modern Web Guidance (a pinned copy, read-only)

The Chrome team's guides for building on the web platform today: 214 Markdown files in `guides/`, grouped by folder (`ui-components`, `ui-behaviors`, `ui-atoms`, `forms`, `css`, `html`, `js`, `accessibility`, `performance`, `security`, `visual-design` and a few more). Each guide ends with **"Fallback strategies"**: the exact browser versions that have the feature, and what to do without it. That section is the most useful part.

`NOTICE.md` says where the files come from and which commit. This file is ours, not Chrome's.

## How to use it

1. **Find the guide.** `INDEX.md` lists every guide with its title. Or search the folder: `grep -ril "light dismiss" guides/`.
2. **Read the whole guide**, the "Fallback strategies" section included. Read the area's general guide too when the change is large (`guides/html/html.md`, `guides/css/css.md`, `guides/forms/forms.md`, `guides/accessibility/accessibility.md`).
3. **Check it against the rules below** before writing code.
4. **Name the guides you read** in the pull request's "Docs/skills" line.

A guide points to another one like this: `(via npx -y modern-web-guidance@latest retrieve "<id>")`. That means: open `guides/<folder>/<id>.md` (`find guides -name "<id>.md"`). **Never run that command.**

## Our rules win

A guide says how the platform does something. It does not decide what this project builds, or with what.

- **No command-line tool, no `npx`.** This project uses Bun only. Nothing in a guide is a reason to run a command or fetch a package.
- **No polyfill, no CDN import and no new dependency because a guide says so.** Several guides say a polyfill is mandatory below some browser version. Take the guide's "progressive enhancement" route instead: the page works without the feature and is better with it. If a feature can't degrade that way, stop and ask the owner.
- **The browser floor decides.** Use the floor written in this project's `CLAUDE.md`. If none is written there, use ours: the last 2 major versions of Chrome, Edge, Firefox and Safari, plus Safari on iOS 17 and later. A feature every browser in the floor has is used freely. A newer one is used only as an enhancement.
- **The design system comes first.** When the project has a component for the job (`@jgb-solutions/kit`: buttons, fields, dialogs, menus, tables and the rest), use it. Don't rebuild one from a guide's plain HTML. A guide is for what the kit doesn't cover, and for checking that what we build follows the platform.
- **Our numbers beat a guide's.** Touch targets are 44 px (the guides say 24 px). Colours, sizes, radii and durations come from the design tokens, never from a guide's example.
- **A library's own skill and docs win for that library** (TanStack, oRPC, Drizzle, Better Auth). The guides are written for plain HTML, CSS and JavaScript: adapt them to React and to server rendering (no `window` or `document` on the server; refs for `showModal()`; `useId()` for ids and anchor names).
- **"MANDATORY" in a guide** means "required if you use this pattern". It never means the pattern is required.
- **Accessibility rules in a guide are a floor, not a ceiling.** Ours is WCAG 2.2 AA; when a guide is stricter, follow the guide.

## Not for

Server code, databases, API routes, CI, build tools, tests, copy changes. And nothing in `guides/built-in-ai`, `guides/webmcp` or `guides/wasm` without the owner asking for that feature.

## Updating

Never edit `guides/`. They are replaced as a whole from the starter: read the diff between the two commits upstream, change the commit in `scripts/update-skills.ts`, run `bun scripts/update-skills.ts modern-web-guidance`, review, commit.
