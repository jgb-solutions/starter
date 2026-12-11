# __APP_NAME__ brand files

Everything here except `icon.svg`, `logo.svg` and this README is generated: replace the sources, then run `bun run brand:assets` in `apps/web` and commit what it writes. Never edit a generated file by hand.

## Sources

- `icon.svg`: the mark, square (the favicon, app icons and profile pictures). The template ships a placeholder: replace it before launch.
- `logo.svg` (optional): the full logo. Without it, the logo is the mark beside the site name.
- Colours: `BRAND` in `apps/web/scripts/brand-assets.ts`, kept in step with `--color-page`, `--color-brand` and `--color-text` in `apps/web/src/styles/globals.css`.
- Font: the system UI font (`-apple-system, 'Segoe UI', Roboto, Helvetica, Arial`). Note the brand font here if the site gets one.

## Which file goes where

| File | Use |
| --- | --- |
| `logo-on-dark.svg` / `.png` | Dark backgrounds: the site, dark slides, press kits |
| `logo-on-light.svg` / `.png` | Light backgrounds: documents, light slides |
| `icon-1024.png` | App stores, anywhere a large square mark is needed |
| `profile-400.png` | Profile pictures (X, Facebook, LinkedIn, Instagram, TikTok…) |
| `profile-1080.png` | Profile pictures where a larger one is accepted (YouTube, Pinterest) |
| `post-1080.png` | A square launch post |
| `share-1200x630.png` | Link previews (also see `apps/web/scripts/share-images.ts` for per-page cards) |
| `linkedin-banner-1128x191.png` | LinkedIn page cover (rendered at 2×) |
| `x-header-1500x500.png` | X header |
| `facebook-cover-1640x624.png` | Facebook page cover |
| `youtube-banner-2560x1440.png` | YouTube channel banner (text inside the 1546×423 safe area) |

The website's own icons (`favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `site.webmanifest`) are written into `apps/web/public` by the same script.
