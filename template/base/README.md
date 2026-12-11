# __APP_NAME__

__APP_DESCRIPTION__

Created from [starter](https://github.com/jgb-solutions/starter) (stack: `__STACK__`). See [apps/web/README.md](apps/web/README.md) for how this stack runs, deploys and stores data.

## How it works

![How __APP_NAME__ works](architecture/__APP_SLUG__-architecture.png)

The source and how to update it: [architecture/](architecture/README.md). It starts as a placeholder: redraw it before launch.

## Layout

| Folder          | What's in it                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------- |
| `apps/web`      | The website: TanStack Start (React), Tailwind CSS 4, Drizzle ORM                                               |
| `packages/core` | Code shared by the website and the mobile app (when added): site settings, pure logic                          |
| `apps/mobile`   | Not there yet. Add it from the starter (`scripts/add-mobile.ts`) when the project needs an app    |

## Commands (from the root)

```bash
bun install
bun run dev          # the website, with a local database (no setup)
bun run test         # unit tests
bun run test:e2e     # browser tests against a production build
bun run lint && bun run typecheck && bun run check:unused && bun run format:check
bun run build
```

## Launch checklist (search engines included)

Before sharing the site:

1. Set `SITE.url` in `packages/core/src/site.ts` to the real domain (prefer the client's own domain over a subdomain: it's what people search for), and the `Sitemap:` line in `apps/web/public/robots.txt`.
2. Replace the placeholder mark `branding/icon.svg` (and add `branding/logo.svg` if the site has a full logo), keep `BRAND` in `apps/web/scripts/brand-assets.ts` in step with the colours in `globals.css`, then run `bun run brand:assets` in `apps/web`: it writes the favicons, app icons and web manifest, and every file in `branding/` (logos, profile pictures, banners). Commit them.
2. Design the share images (what WhatsApp, Facebook and X show for a link): edit the cards in `apps/web/scripts/share-images.ts` (logo, real photos, page titles), run `bun run share-images` in `apps/web` (one card per language, in `public/og/<locale>/`), set `SITE.shareImage` to `/og/{locale}/home.jpg` and pass `image: '/og/{locale}/<file>.jpg'` to `seo()` on pages with their own card. Commit the images.
3. Every page has its own title and description written with the words customers search for, and is listed in `apps/web/e2e/pages.ts`; `bun run test:e2e` passes (it checks the SEO tags on each page).
4. Structured data matches the business: Organization or LocalBusiness (address, phone, social profiles) on the home page, breadcrumbs on inner pages, Product, Article or Event where they apply. Check the home page with Google's Rich Results Test.
5. Deploy, then submit `https://<domain>/sitemap.xml` in **Google Search Console** and **Bing Webmaster Tools** (verify the domain with a DNS record).
6. After every deploy, run `bun run seo:live` in `apps/web`: it checks the live site's raw HTML for every page in the sitemap (and that unknown pages return 404).
6. For a local business: create or update its **Google Business Profile** with the same name, address, phone and website, and link the site from its social profiles.
7. If customers search in other languages (French, Spanish…), plan translated pages with `hreflang` links.
