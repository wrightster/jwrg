# JWRG — Julie Wright Realty Group

## Project Overview

Real estate website for a North Carolina full-service brokerage (Triangle / Wake / Franklin / Durham / Granville areas). Astro 5 with SSR (Node.js standalone adapter), Tailwind 4, TypeScript strict mode. Sister site to **JWLC** (`../jwlc/`) — both consume the same backend.

> **Read this first when editing:** `../../SHARED_FRONTEND_GUIDE.md` (two levels up, at the workspace root). It defines rules that apply to both JWRG and JWLC. This CLAUDE.md only covers JWRG-specific details.

## Environments

- **Local dev**: `npm run dev` → localhost:4321
- **Backend**: `https://office.jwrgnc.com` (Laravel/Filament at `~/Herd/jwrg_office`)
- **Site slug for API filtering**: `jwrg` (set in `src/lib/api.ts` as `SITE_SLUG`)
- **Production**: **https://juliewrightrealtygroup.com** (apex + www) — **live on Coolify** since 2026-07, on the wrightster Coolify droplet with rolling deploys (health-gated swap; requests in flight at the swap are not proven safe). See §"Deployment" below and `deploy/COOLIFY-PILOT.md`.

## Commands

- `npm run dev` — Start dev server (localhost:4321)
- `npm run build` — Production build to `./dist/`
- `npm run start` — Run production server (`HOST=127.0.0.1 PORT=4342 node ./dist/server/entry.mjs`)
- `npm run preview` — Astro preview

## Deployment (Coolify, since 2026-07)

Production `juliewrightrealtygroup.com` (apex + www) runs on **Coolify** on its own
DigitalOcean droplet — **not** the shared Ploi box — with rolling deploys
(health-gated swap; requests in flight at the swap are not proven safe). Full runbook + operational IDs (project/app/server UUIDs, API access) in
**`deploy/COOLIFY-PILOT.md`**. Essentials:

- **Container**: `Dockerfile` (multi-stage) builds the `@astrojs/node` standalone
  server. It binds `0.0.0.0:4321` (the `npm run start` `127.0.0.1` bind is local-only
  and fatal in a container) and installs `curl` for Coolify's in-container health
  check (`GET /healthz` → `src/pages/healthz.ts`). Don't remove either.
- **Deploys**: **push to `main` auto-deploys** — `.github/workflows/deploy-coolify.yml`
  joins the tailnet and calls the Coolify deploy API (org-level secrets +
  `COOLIFY_APP_UUID` repo variable). You can also deploy manually via the Coolify
  API/dashboard. The old Ploi jwrg site was deleted (2026-07-30).
- **Staging**: a `staging` branch deploys to **`jwrg.stage.jwrgnc.com`** (Coolify
  `staging` environment, app `jwrg-staging`). Staging sets `SITE_ENV=staging`,
  which emits `noindex` (robots.txt is SSR + reads it at runtime; the `<meta
  name="robots">` bakes at build via the Dockerfile `SITE_ENV` ARG). It reads the
  **same prod office API** — test forms with a `+test` email so the office skips
  agent notification. Flow: push `staging` → preview → fast-forward into `main`.
- **Management plane is Tailscale-only** — Coolify's dashboard/API is not public.
- **Analytics**: a self-hosted Umami snippet (`is:inline`) is in `BaseLayout.astro` `<head>` → `analytics.jwrgnc.com` (cookieless). Form conversions are tracked by the office widget (`forms.js`), not here. See `../../SHARED_FRONTEND_GUIDE.md` §"Analytics".
- **Legacy redirects live in the app** so they travel with it onto Traefik: exact
  Dakno→new-site 301s are in `astro.config.mjs` `redirects`; prefix fallbacks
  (`/staff`, `/neighborhood`, `/area`, `/property`) are SSR catch-all routes at
  `src/pages/<prefix>/[...slug].ts` — **not** middleware (node-standalone serves the
  prerendered 404 before middleware runs, so a 404-gated fallback silently never
  fires). `search.*` redirects at the Cloudflare edge. Reference map:
  `deploy/jwrg-legacy-redirects.conf`.

## Architecture

```
src/
├── components/       # Astro components
│   ├── BackLink.astro        # "Back to X" up-one-level link (Resources pages; href/label = the PARENT)
│   ├── BtnArrow.astro        # Animated three-piece arrow button (.btn-arrow); `as="span"` when nested in a larger link
│   ├── DocumentViewerModal.astro # In-page doc viewer modal — PDFs via PDF.js (see "Document viewer")
│   ├── GlossaryCallout.astro # Short full-width card → Real Estate 101 (top of Resources pages)
│   ├── EmbedForm.astro       # Office embed-form widget adapter (loads forms.js, bound to a form token)
│   ├── FontSwitcher.astro    # Dev-only design panel (fonts/colors); inert in prod
│   ├── ListingCard.astro     # Card view for a listing (grid) — beds/baths/sqft
│   ├── ListingRow.astro      # Row view for a listing (list layout)
│   ├── MiniContactForm.astro # Contact info + message form band
│   ├── NeighborhoodMap.astro # Leaflet logo-chip map (shared by /neighborhood-map + /parade)
│   ├── PageBanner.astro      # Page header band (.page-banner)
│   ├── Section.astro         # Section wrapper (label/heading/description)
│   └── TeamCard.astro        # Broker / agent card
├── data/             # Static site content as TypeScript
│   ├── buyerFaq.ts        # Buyer FAQ entries
│   ├── counties.ts        # NC county data (areas served); ordered by descending population
│   ├── countyShapes.ts    # Generated county silhouette SVG paths (About "Triangle Area")
│   ├── keyTerms.ts        # Real estate glossary
│   ├── movingTips.ts      # Relocation moving-tips content
│   ├── neighborhoodCoords.ts # Interim SEED_COORDS (office lat/lng wins; delete once office has coords)
│   ├── neighborhoodSites.ts  # slug → external community-site URL
│   ├── parade.ts          # Parade of Homes config (community slugs, POH2026 tag, title)
│   ├── site.ts            # Global site metadata (name, contact, service-area counties, embed-form tokens)
│   └── stagingTips.ts     # Seller staging-tips content
│   # NOTE: embed-form tokens live in site.ts (site.formTokens) — there is no forms.ts.
│   # NOTE: team + neighborhoods are NOT static — they come from the office API
│   #       (fetchTeam / fetchNeighborhoods). No src/data file for them.
├── layouts/
│   └── BaseLayout.astro   # Shell: parallax topo bg + fixed flat nav + footer
├── lib/
│   ├── api.ts             # Office API client — see ../../SHARED_FRONTEND_GUIDE.md
│   └── source.ts          # Captures ref/utm_* landing params for form-submission attribution
├── pages/
│   ├── about/             # Single consolidated About page (index) + team/[slug] agent profiles
│   ├── resources/         # Hub (index) → buyers/ sellers/ relocation/ subsections
│   │   ├── buyers/            # Buying guide, FAQ, mortgage calc, RE 101
│   │   ├── sellers/           # Home value, list-your-property, staging, sold reports
│   │   └── relocation/        # Relocation package, moving tips
│   ├── neighborhoods/     # Index + [slug] dynamic pages
│   ├── parade/            # Parade of Homes 2026 (launched 2026-10) — see below
│   ├── listings/          # Index + [slug] dynamic property detail
│   ├── 404.astro
│   ├── accessibility.astro
│   ├── contact.astro
│   ├── holiday2026.astro     # Standalone holiday card (no BaseLayout) — see below
│   ├── index.astro
│   ├── neighborhood-map.astro
│   ├── privacy.astro
│   ├── property-organizer.astro
│   └── search.astro          # Full Triangle MLS search (Flexmls iframe)
└── styles/
    └── global.css         # @import tailwindcss + shared tokens/components + self-hosted @font-face
                           # + JWRG chrome classes (nav/footer/banner). Page- and component-level
                           # classes (.hero, .listing-card, .filter-bar, …) live in @jw/shared/components.css.
```

Logos live in `public/`: `JWRG_Full.svg` (footer/hero), `JWRG_Full_Gold.svg` /
`JWRG_Full_White.svg` (reversed on dark), `JWRG_Icon_Inset.svg` (favicon — square
red badge with gold glyph), `JWRG_Icon_Horizontal_Inverse.svg` (nav-logo mask —
horizontal wordmark letterforms only, no box, matching JWLC's nav treatment).
Also present but unused by the current chrome: `JWRG_Icon.svg`, `JWRG_Icon_Red.svg`,
`JWRG_Icon_Horizontal.svg` (boxed variant). The shared topo overlay is
`public/FallTopo_v2.svg`. Masters: `wrightster/JW-Brand-Assets`.

- **SSR mode** via `@astrojs/node` standalone adapter (`output: 'server'` in `astro.config.mjs`). Most pages should set `export const prerender = true` for static output unless they genuinely need request-time rendering.
- **Listings via API** — fetched from `office.jwrgnc.com/api/v1` filtered by `?site=jwrg`. See `../../SHARED_FRONTEND_GUIDE.md` for the contract.
- **Team & neighborhoods via API** — fetched from the office (`fetchTeam` / `fetchNeighborhoods` in `src/lib/api.ts`), same as listings. They are *not* static — but see "Server islands" below: as of 2026-07 the `/listings`, `/neighborhoods`, and `/about` **pages** are prerendered shells and the actual API fetch happens inside a deferred island component, not the page.
- **Server islands (perceived-perf, 2026-07)** — the home page (`index.astro`), `/listings`, `/neighborhoods`, and `/about` were flipped from full SSR to a **prerendered static shell** whose data-bound section is a `server:defer` island that fetches its own data: `FeaturedListings.astro`, `ListingsBrowser.astro`, `NeighborhoodGrid.astro`, `TeamGrid.astro` in `src/components/`. The shell + banner paint instantly; the section streams in behind a `slot="fallback"` skeleton (`animate-pulse`). **Caveat that shaped the design:** a client `<script>` placed *inside* a server island runs unreliably ([withastro/astro#12294](https://github.com/withastro/astro/issues/12294)) — so the listings filter/pagination/view-toggle controller stays on the **page** (`listings/index.astro`), wrapped in `initListings()` and gated on the island arriving: the island root carries `data-listings-ready`, and a `MutationObserver` on `#listings-mount` fires the controller once it appears. Islands with no client script (featured strip, team, neighborhoods) need no gating — only the listings page has one. Mirrored on JWLC (`index.astro`, `listings.astro`, `about.astro`). `BaseLayout` also `preconnect`s to `office.jwrgnc.com` (photo host).
- **Static content** (FAQs, glossary, moving/staging tips, counties, site metadata) lives in `src/data/*.ts`.
- **No React/Vue** — pure Astro components.

### Listing status labels

**Public sites show four statuses: Available, Pending, Sold, On Hold** (2026-11
rule, all sites; On Hold added 2026-12). The office's own labels ("Active",
"Coming Soon", "Under Contract") never reach a page. An office **`custom`**
status (listings and lots, 2026-12) carries the agent's own wording in
`custom_status` and a `custom_status_group` (available/pending/sold): the badge
shows the wording, while filters, pill colors, the sitemap and JSON-LD treat it
as its group (Available when the group is missing). Both JWRG and JWLC run every listing through
`normalizeListingLabel()` (`@jw/shared/api` ≥ v0.13.0; pinned at v0.13.0 since 2026-12-03 — v0.12.1: the lightbox shows the whole photo, never crops wide/tall shots; v0.12.2: the inline 16:9 gallery hero letterboxes photos wider than 16:9 instead of cropping them; v0.13.0: On Hold + custom statuses) inside their
`src/lib/api.ts` shim, which rewrites `status_label` to the badge text
(`publicStatusLabel()`: active + coming_soon → Available, pending + under_contract →
Pending, on_hold → On Hold, custom → the agent's wording) and nothing else. The
listings filter offers the four public statuses and filters on
`publicStatus(listing.status, listing.custom_status_group)` (`?status=a|p|s|h`);
old `?status=c`/`u` links land on Available/Pending.

Apply it in **all three** listing-returning fetchers — `fetchListings`,
`fetchAllListings`, and `fetchListing`. The last one is easy to miss: without a
local override it falls through to `export * from '@jw/shared/api'` and the
detail page silently reads "Active" while the cards read "Available."

The raw `status` key stays `active` (or `custom`). Don't "fix" it to
`available` — `publicStatus(status, custom_status_group)` needs the raw value.
Pill colors key off **`data-status={publicStatus(listing.status,
listing.custom_status_group)}`** (the detail-page badge, cards, rows and the
filter items all do this), so a custom status colors as its group. The
sitemap indexes every listing whose public status isn't Sold (`isIndexable`,
On Hold included); JSON-LD availability comes from `@jw/shared/jsonLd`.

`fetchListing` also enforces **site publication**: the office's by-slug
endpoint isn't site-scoped (unlike the index's `?site=jwrg` filter), so a
listing detached from JWRG still resolves by slug. The shim guards on
`marketing_sites?.includes(SITE_SLUG)` and returns `null` when it doesn't —
so the detail route redirects to `/listings` for a listing that isn't
published here. Keep this guard when refactoring the shim.

### Document viewer (PDF.js — don't regress to an iframe)

Document links on the listing + neighborhood detail pages open in
`DocumentViewerModal.astro`. PDFs render through **PDF.js**
(`pdfjs-viewer-element`, the same pairing as the back office's preview modal)
— **not** a bare `<iframe>`: Android Chrome has no embeddable PDF plugin, so
an iframe'd PDF degrades to a gray "Open this file" placeholder on every
phone (desktop Chrome's native plugin masks the problem). Three parts:

- **`public/vendor/pdfjs/`** — the vendored PDF.js generic viewer build,
  copied from `jwrg_office/public/vendor/pdfjs` (minus `*.map`, the debugger,
  and the sample PDF). Keep its version in step with the `pdfjs-viewer-element`
  npm pin when upgrading either.
- **`src/pages/documents/[id].ts`** — same-origin SSR proxy streaming the
  office's `GET /api/v1/documents/{id}?inline=1`. Required because PDF.js's
  viewer refuses files from another origin and the office API sends no CORS
  headers; it also gives the URL a same-origin path. UUID-validated; only
  office inline-safe mimes come back inline (scriptable types force download
  upstream), so it can't serve HTML into our origin.
- **`data-doc-id`** on every `data-doc-viewer` link (the modal builds the
  proxy URL from it). A PDF link without an id falls back to the old iframe
  — i.e. broken on mobile — so keep the attribute when adding new document
  lists.

### Addresses & directions links (2026-10)

Listing, neighborhood and lot pages link locations to the visitor's map app through `@jw/shared/components/MapsLink.astro` (Google Maps directions href; Apple Maps on iOS, `geo:` on Android). The destination comes from `resolveMapTarget` (`@jw/shared/maps`): own pin → real street address → the community's office coordinates → the listing's road text. `isStreetAddress` decides what counts as an address — placeholders like "0 Lawrence Rd" or "Cannady Mill Road" never become a `<title>` or `streetAddress`. Real addresses lead the `<title>` and meta description (`3408 Tennyson Court, Wake Forest, NC 27587 — The Lindsey | …`). Neighborhood coordinates live in the office (`update-neighborhood` latitude/longitude); a community without them gets no directions link, never a name search.

## Design System

As of the **2026 rebrand**, JWRG shares brand tokens + fonts with JWLC —
red·earth·gold with Gabarito (display) and Anek Latin (body) — keeping JWRG's
own logo and residential content. The full system (tokens + every component
class) lives in `src/styles/global.css`. Class names (e.g. `.cta-bold`/
`.cta-feature`/`.cta-subtle`) and brand tokens are kept in sync with
`../jwlc/src/styles/global.css`, but JWRG's chrome (nav, footer, top page banner)
uses an **inverted** red/gold treatment — solid red bands with gold accents —
while JWLC keeps the original light gold→sand gradient. So: share tokens and
class structure across both; do *not* assume visual treatments mirror.

### Colors (defined in `src/styles/global.css` `@theme`)

| Family | Use |
|---|---|
| `red-*` (50–950) | Dark accent / red clay — CTAs, links, badges, section labels, footer bg, top page-banner bg. `red-600` (`#b52126`) is the primary site color |
| `gold-*` (50–950) | Light accent / muted gold — selection, pending badge, page-banner title/label text. `gold-300` (`#ffcf7d`) |
| `earth-*` (50–950) | Neutrals — page bg (`earth-50`), cards (`earth-100`), body text (`earth-700`), dark sections + main text (`earth-900`) |

In Tailwind use `bg-red-600`, `text-earth-900`, etc.; the same tokens are
available as `var(--color-red-600)` in plain CSS.

### Typography

- `--font-display: 'Gabarito'` — `h1–h5`, `.font-display`, buttons, labels (weight via `--font-display-weight`, default 700)
- `--font-body: 'Anek Latin'` — body text (weight via `--font-body-weight`, default 400)
- Loaded via Google Fonts in `BaseLayout.astro`; switchable at dev time via `FontSwitcher`.

### Component classes

Reusable classes are defined in `global.css` (not per-component `<style>`):
buttons (`.btn-primary`/`.btn-secondary`/`.btn-inverted`/`.btn-nav`, plus the
`.btn-arrow` used by `BtnArrow.astro`), typography (`.section-label`,
`.section-heading`, `.page-banner-title`), layout (`.content-wrap`, `.cta-wrap`),
CTA blocks (`.cta-bold`/`.cta-feature`/`.cta-subtle`), listing card/row, the listings
filter bar, the detail-page gallery/lightbox, and the `.topo-bg` overlay.
Status pills color via `[data-status="available|pending|sold|on_hold"]` — the
public status (`publicStatus(status, custom_status_group)`), not the label shown
inside the pill (see "Listing status labels"). The raw `active|coming_soon|
under_contract` keys still color too, for older markup.

**Section-label eyebrows are hidden site-wide on JWRG.** The small uppercase
kicker above section headings and page-banner titles (`.section-label`, still
defined in `@jw/shared` and rendered by `Section.astro`/`PageBanner.astro` via
their `label` prop) is suppressed by a JWRG-local `.section-label { display:none }`
override in `global.css`. `label=` props are left in the markup (harmless) — to
bring a kicker back, drop the override rather than re-adding labels. This is
JWRG-only: **JWLC still shows section labels** (don't mirror the override).

CTA variants are named by emphasis, not color (flat fills, no gradients):
`.cta-bold` is the dark `bg-earth-900` band, `.cta-feature` is the sand
(`bg-earth-100`) above-footer band with dark `earth-900`/`earth-700` text and red
`primary` buttons, and `.cta-subtle` is the light bordered band. `.cta-feature`
reuses `.cta-bold-heading`/`.cta-bold-body` in markup with scoped overrides under
`.cta-feature` in `global.css`; its body `<p>`s use a bare `.cta-bold-body` (the
old `text-earth-100` utility was removed so the dark override wins over Tailwind's
utilities layer). Relatedly, the top **`.page-banner`** is a solid `bg-red-600`
band with gold title/label and light description — not the old gold gradient.

**Homepage "How we help" cards (`.home-help-*`, JWRG-local).** The homepage's
about-and-services section is one row of five 3:4 photo cards (buying, selling,
relocating, neighborhoods, team) — the intro copy block is gone. The classes live
in `global.css`, *not* `@jw/shared`: the shared `.home-about-*` / `.home-service-*`
classes still drive **JWLC's** homepage, so don't repurpose them. Two details worth
knowing before editing: the card border is an `::after` overlay rather than a
`ring-inset`, because an inset box-shadow paints *under* the card's children and the
photo would cover its top and side edges; and the fixed 3:4 ratio only applies from
`sm` up — below that the cards go two-up and size to their content, since a portrait
box that narrow clips the copy. Photos are CC0 (StockSnap) in `public/images/home/`,
served as plain `<img>` WebP (no `<Image>` — see "Image Handling").

### Resources section (hub, back links, glossary aside)

`/resources` is a hub over three audience sections (`buyers/`, `sellers/`,
`relocation/`) plus **`/resources/real-estate-101`** — the glossary, which sits at
the **top level**, not under Buyers, because it serves both sides of a deal. The
hub leads with a full-width band linking it, above the three cards. Old URLs
(`/resources/buyers/real-estate-101`, `/buyers/real-estate-101`) are 301'd in
`astro.config.mjs`; both hops are listed explicitly so the oldest link resolves in
one redirect instead of chaining.

Every Resources page *below* the hub carries a **`BackLink`** to its parent (leaf →
section hub → `/resources`). The hub itself has none — its parent is the home page,
which the nav already covers. All of them except the hub and the glossary itself
also render **`GlossaryCallout`**, a short full-width card above the section
heading.

**Keep the callout in the normal flow.** It was briefly a card fixed to the right
gutter, and that does not work on this layout: a centered `.content-wrap` is 80rem
wide, so no gutter exists to hold a card until the viewport is ~1800px, and below
that it lands on top of the content — the card grids, and the `MiniContactForm`
band every page ends with. Making it fit meant clamping `.content-wrap` narrower on
those pages and hiding the card entirely under 1440px. All of that is gone: the
callout is an ordinary block, the content column is a full 80rem at every width,
and there is no breakpoint arithmetic to maintain. Don't reintroduce a floating
version without re-deriving it.

### Migration alias bridge (removed — 2026-07)

The 2026 rebrand is fully landed: every page uses the earth/red/gold tokens and
`font-display`/`font-body` directly, and the `@theme` block that aliased the
legacy `navy-*`/`warm-*` colors and `--font-sans`/`--font-serif` onto them **is
gone**. `navy-*`, `warm-*`, `font-serif`, and `font-sans` are now dead names — a
page using one gets no style at all rather than a quietly-aliased one, so don't
reintroduce them.

The retired mapping, for reading old diffs: `navy-900`→`earth-900`,
`navy-500`→`earth-600`, `navy-400`→`earth-500`, `navy-300`→`earth-400` (the rest
of `navy-*` and all of `warm-*` map to the same-numbered `earth-*`),
`font-serif`→`font-display`, `font-sans`→`font-body`. Gold accents on light
backgrounds became `red-600`/`red-700`, since red is the JWRG primary; gold
survives only where it's genuinely decorative (the 404 numeral, the neighborhood
placeholder icon).

### Tailwind v4 gotcha

Do **not** use `@apply` inside an Astro scoped `<style>` block — it errors
(`Cannot apply unknown utility class`) because the scoped sheet has no theme
context (`@reference`). Use inline utility classes, or add the class to
`global.css` under `@layer components`. Likewise, `<script define:vars>` blocks
are plain JS (no TS) — type annotations there silently break the script.

## Workflows

### Adding a New Listing

Listings are managed in the office Filament admin (`office.jwrgnc.com`) — the website fetches them automatically. To publish a listing on JWRG, ensure `jwrg` is in its `marketing_sites` set (use the `set-listing-sites` MCP tool or the Filament UI). No code change needed.

### Adding a Team Member

Team members are managed in the office Filament admin (`office.jwrgnc.com` → Settings → Users) and surfaced via `/api/v1/team`. To publish a user on JWRG, attach a `TeamMemberSiteProfile` for the `jwrg` site under the Public Site Profiles relation manager. Headshots upload through the Photos relation manager (single-primary invariant). Per-site bio overrides go on the site profile itself; otherwise the User's default `bio` is used. No code change needed on the Astro side.

### Adding a Neighborhood

Neighborhoods are managed in the office (Filament admin, or the `create-neighborhood` / `search-neighborhoods` MCP tools) — the site fetches them live. No code change needed:

1. Create the neighborhood in the office; the index and the detail page (`[slug].astro`, via `fetchNeighborhood(slug)`) pick it up automatically. **Note (2026-07):** the index page `src/pages/neighborhoods/index.astro` is now just a prerendered shell — the actual `fetchNeighborhoods()` call, the per-card lot enrichment, and all the card markup described below live in the deferred island **`src/components/NeighborhoodGrid.astro`** (see "Server islands" above). References to `index.astro` in the notes below mean that component.
2. To associate a listing with a neighborhood, set it on the listing in the office — it then surfaces in the neighborhood's homes list and the `/listings` neighborhood filter.
3. **Taking one down (JWRG only):** add its slug to `HIDDEN_NEIGHBORHOODS` in `src/lib/api.ts`. The office has no per-site neighborhood publication flag yet (asked for in `OFFICE_MCP_REQUESTS.md`), so the shim filters it out of `fetchNeighborhoods()` (grid, map, sitemap, llms.txt) and makes `fetchNeighborhood()` return null, which redirects the detail and lot routes to `/neighborhoods`. Bragg Farm was hidden this way on 2026-09-14.

**Detail sidebar (lots):** `[slug].astro` also fetches the neighborhood's subdivision lots (`fetchNeighborhoodLots(slug)` / `ApiLot` in `src/lib/api.ts` → office `GET /neighborhoods/{slug}/lots`) to show two quick-facts rows: the count of **available** lots and a **"From the $X00s"** starting price bucketed off the cheapest available lot's `base_price`. Both rows self-hide when there's no data — the price needs the office public API to expose `base_price` (marketing-safe asking price; the office `LotResource` was extended for this) *and* a value actually set on a lot. This lots fetcher is JWRG-local for now; promote to `@jw/shared` if JWLC wants the same.

**Lot cards + lot detail pages (homesites):** for neighborhoods that have lots, `[slug].astro` renders a **"Homesites in {name}"** grid (every public lot, in the office's lot-number order) using **`src/components/LotCard.astro`** — a JWRG-local card that reuses the shared `.listing-card*` classes so homesites read like listings. Lots carry no photos, so the card's image area is a branded placeholder (land/plat motif over an earth→gold gradient) with a status pill and the acreage as the headline. The sidebar's "Available Lots" count links to `#homesites`. Each lot has its own SSR page at **`src/pages/neighborhoods/[slug]/lots/[lot].astro`** (`/neighborhoods/{slug}/lots/{lot_number}`) — there's no single-lot API endpoint, so it finds the lot in the same memoized `fetchNeighborhoodLots` list by `lot_number` (redirects to the neighborhood if not found). It shows a stat grid (price/size/type), builder block, floor-plan documents, and a lead form bound to the neighborhood. The presentation helpers (`lotStatusMeta`, `lotTitle`, `lotAcresLabel`, `lotSqftLabel`, `lotPriceLabel`, `lotTypeLabel`, `lotHref`) live in `src/lib/api.ts` alongside the expanded `ApiLot` type (now includes `builder`/`agent`/`documents`, which `LotResource` already returns). `fetchNeighborhoodLots` maps each lot to its **public** status via `publicLotStatus(status, custom_status_group)` — a builder-`reserved` lot is **Available**, `under_contract` is **Pending**, `on_hold` is **On Hold**, `custom` counts as its group — and drops `not_released` and `common_area` parcels, so pages never see them. It also sets `status_label` (`publicStatusLabel(lot, { lot: true })`: the agent's wording for a custom status, else the public word). `lotStatusMeta(lot)` returns that label plus the public status as the pill color key. JWRG-local; promote with the fetcher if JWLC wants it.

**Index ordering:** the office `/neighborhoods` endpoint returns neighborhoods in their manual **`sort`** order (ascending; ties by name), so `index.astro` just renders in API order. `sort` is a real column editable in the back office — drag rows on the Neighborhoods list or type a number on the edit screen, and the others auto-shift (`Neighborhood::resequenceWith`). The resource also still exposes `latest_inventory_at` (newest created listing/lot `created_at`) as informational metadata.

**Index card content:** each card is just the logo/photo tile plus a centered footer line — the lifecycle label and one inventory number as **plain text** (same `text-sm font-semibold text-earth-800` style as the count), joined by a middle dot (`·`) when both are present (no plain-text name, no amenity tags, no colored pill). The label reads **"Active"** or **"Planned"** (Planned for office statuses `planning`/`under_development`; everything else, incl. unset, is Active). The number is **live listings** (`listings_count`) when > 0, else **available lots** (from `fetchNeighborhoodLots(slug)`, since `total_lots` is null on the index payload); it self-hides when both are zero. `listings_count` is scoped by the office to what's actually live on JWRG — public statuses (active/coming_soon/pending/under_contract/sold) *and* published on this site — because the shim binds the site slug (`fetchNeighborhoods()` → `sharedFetchNeighborhoods('jwrg')`, which sends `?site=jwrg`). Without that scoping it counted every listing regardless of status/site (e.g. Cedar Knolls read 37 vs. 8 live). The card link carries `aria-label={name}` so it's labeled in every image branch (logo/photo/placeholder), and logo `<img>`s keep `alt`.

**Brand logo (optional):** the neighborhoods index cards are frameless (imagery/logos sit over the site topo background — no white card). The grid uses `flex flex-wrap justify-center` (not CSS grid) with **fixed-width cards** (`w-72` / 288px, plus `max-w-full` to shrink on tiny phones and `shrink-0` so flex never sizes cards unevenly) — so cards hold the same scale at any viewport width and surplus width becomes side margin (via `justify-center` + the `max-w-7xl` wrapper) rather than stretching them. Rows are **staggered** like brickwork: each row alternates between the breakpoint's column count and one less (xl 3/4, lg 2/3, md 1/2, base 1–2), so adjacent rows offset. Equal-width cards would otherwise just pack the max per row, so the wrap is forced by zero-height, full-width spacers inserted after each row's last card; break positions differ per breakpoint (the short/full cycle length is 3 / 5 / 7 for md / lg / xl) so each card renders up to three spacers, each scoped to one breakpoint band (`hidden md:block lg:hidden`, etc., so exactly one is active at a given width). Vertical rhythm comes from a per-card `mb-6` (with `gap-x-6`, not a row-gap) so the invisible spacer lines add no space; shorter/partial rows are **centered**. A neighborhood can render a brand logo instead of its API photo, and **this is now office-managed, not a repo file.** The mark lives on the neighborhood record as its `featured_image` (a single-file media collection), set in the office — the Filament neighborhood **Details** tab, or the `attach-neighborhood-featured-image-from-url` / `-from-upload` MCP tools (each attach replaces the prior one). Both the index grid (`NeighborhoodGrid.astro`) and the detail page (`[slug].astro`) read it from the API as `n.featured_image` (`{url, aspect, scale}`) and render it as a contained hero over the background instead of the API photo gallery — these neighborhoods' single API "photo" is itself a logo that crops badly as a cover tile. `aspect` (width/height) is derived from the artwork automatically (SVG viewBox or raster dimensions), so the hero sizes without fetching the file; the optional `scale` (~0.7–1.0) optically balances the marks so they read at a similar size (heavier/wider marks scale toward the lightest, ~1.0). **The old repo-side approach — a `src/data/neighborhoodLogos.ts` map plus SVGs in `public/images/neighborhoods/` — is retired; don't reintroduce it.** It moved onto the record precisely because a slug rename orphaned the local map. Guidance for the artwork still holds: use transparent, single/dark-ink marks (they display over the light `earth-50` background); masters live in the `JW-Brand-Assets` repo; when recoloring an Illustrator SVG export to 1-color, set a root `fill="…"` on the `<svg>` so unclassed paths don't default to **black**.

### Neighborhood map (`/neighborhood-map` + the `NeighborhoodMap` component)

`src/pages/neighborhood-map.astro` is an **interactive Leaflet map** of every
neighborhood, plotted as its **`featured_image` logo in a clickable chip**.
The map itself — chips, displacement pass, styles, and the client script — was
extracted (2026-08) into **`src/components/NeighborhoodMap.astro`** so `/parade`
can render a subset; each point carries an explicit `href` (the full map links
chips to `/neighborhoods/{slug}`, the parade map to `/parade/{slug}`). One
instance per page (id-addressed container/data elements). Self-hosted `leaflet`
dep (not a CDN/embed — the old page was a keyless, marker-less Google Maps
iframe). Both consumer pages are **SSR (`prerender = false`)** so a new
neighborhood or a corrected coordinate shows up without a redeploy; the client
Leaflet script lives in the component (rendered on the page), not in a
`server:defer` island (the island-script caveat — see "Server islands").

- **Coordinates come from the office record's `latitude`/`longitude`** (the
  source of truth — set them in the office, e.g. `update-neighborhood`). A
  neighborhood with null coords still lists in the sidebar, marked "location
  coming soon," and simply isn't plotted.
- **Interim `SEED_COORDS` seed:** the office coordinates weren't writable when
  this shipped (the office `/mcp` route was rejecting writes), so
  **`src/data/neighborhoodCoords.ts`** carries a best-effort `SEED_COORDS` map
  keyed by slug (moved off the page when /parade started sharing it). The merge
  is `n.latitude ?? seed`, so **office values always win** — **delete the file
  once every neighborhood carries coordinates in the office.** Do *not* grow it
  into a permanent static coords file (that's the office's job).
- Basemap is OpenStreetMap standard tiles, desaturated + faded in CSS (muted, so
  the colored logos pop; attribution required). Wheel-zoom engages only after the map gains focus (so it doesn't
  hijack page scroll); `+`/`−` always work. Planned neighborhoods get a dashed
  border. The sidebar list is the accessible equivalent — hovering a row lifts
  that marker (panning to it only if it's out of view). Any element with
  `data-map-slug` links the same way (the /parade cards), and hovering a chip
  adds `.is-map-active` to its `data-map-slug` elements.
- **Chips are one fixed size** (96×52) with the logo contained inside, so wide
  wordmarks and square monograms read as equals; hover enlarges a chip so a
  small logo is legible. The logo `<img>` is sized **in px from `aspect` (and the
  optional `scale`)** — leaflet.css forces `max-width/max-height: none
  !important` on marker-pane images, so percentage caps silently do nothing.
  Optional per-point `badge` (+ `badgeLabel`) renders a red count bubble on the
  chip (parade-home counts); the `caption` prop sets the one-line help text.
- **Declutter / displacement (no clustering).** Most of these communities sit
  within a few miles of Wake Forest and their logo chips are large, so at the
  default zoom they'd overlap. Rather than hiding them behind a cluster badge,
  **every logo stays visible and a displacement pass nudges overlapping ones
  apart**, drawing a thin dashed leader from a red dot at the true point to the
  chip. Leader + dot are Leaflet vector layers in the **overlay pane, below the
  marker pane** — an SVG inside each marker drew across other chips (every
  marker is its own stacking context, ordered by latitude). They're hidden on
  `zoomstart` (latlng endpoints drift from the px-offset chips mid-animation)
  and redrawn by `relax()`; zoom in and the nudge relaxes to zero so each logo sits exactly on its
  location. The pass (`relax()` / `separate()`) is a **circle-packing
  relaxation** in Leaflet layer-pixel space (pan-invariant; re-runs on
  `zoomend`/`moveend`): each chip is its circumscribed circle, overlapping
  circles are pushed apart radially (phase A with a weak spring toward home, then
  a spring-off cleanup that guarantees separation), then the whole spread is
  rigidly recentred on the anchors' centroid. Four hard-won constraints — do not
  regress these:
    - **Circle (radial) separation, not rectangle least-penetration.** The
      axis-aligned version settles with a permanently-overlapped core in a dense
      pile (pushes from all sides cancel). Circle relaxation has no such jam.
    - **Displacement is applied via `margin-left`/`margin-top`, NOT `transform`.**
      The chip's `transform` is reserved for its `-50%/-50%` centring + hover
      `scale`, and it's *transitioned* — animating the offset there makes every
      re-run restart the 140ms transition so the chip never reaches its spot, and
      the hover rule would wipe the offset. Margins aren't transitioned.
    - **`separate()` is deterministic** (fixed per-pair nudge for coincident
      centres, no `Math.random`) so repeated passes yield identical offsets and
      the chips don't jitter.
    - **The "wait for logos" guard scopes to `.nbhd-pin img`, not all `el` imgs**
      — `el` also holds map tiles, which are perpetually mid-load and would block
      the pass forever. The authoritative first pass runs from an `img.decode()`
      gate, after the view is settled synchronously (`animate:false`) so it
      computes against the final zoom's pixel grid. `relax()` **re-`collect()`s
      the pin elements each pass** because Leaflet recreates marker DOM on zoom.
- **Linked from** the footer nav (`BaseLayout.astro`) and a "See them on the
  map" `BtnArrow` on `/neighborhoods`. Legacy `/area-neighborhood-map.php` still
  301s here (`astro.config.mjs`).

### Holiday card (`/holiday2026` — 2026-12)

`src/pages/holiday2026.astro` is a **standalone** page: no BaseLayout, nav or
footer, and its CSS + JS are inline (`is:inline`) so nothing leaks into or out
of the site styles. Pet cutouts and the share image live in
`public/images/holiday2026/`. Prerendered, shared by link: `noindex`, and
deliberately not in the nav, sitemap or `llms.txt`. Pet owners' (agents') names
stay off the page and out of the file names. Placement of each pet is the `pets`
array in the script; a side missing from its last field is cropped in the photo
and must stay hidden behind the box wall. Desktop fits all thirteen presents
without scrolling (7 + 6); phones (≤640px) go two across and scroll, with the
pair (Rascal & Piper) alone on the first row.
`jwrg-holiday-card-2026.jpg` is a static 1200×1560 picture of the card for pasting
into email (shows at 600 px wide). The page doesn't link it: agents get it from the
office's Holiday card page, which has its own copy (`public/images/holiday-card/2026.jpg`),
so update both. The file stays here because earlier copies may point at it.
It prints the short address `jwrgnc.com/holiday2026`, which the office redirects here;
it and `share.jpg` (the link preview) are rendered files, so re-render both if the
pets or greeting change. Greeting capitals: Happy Holidays, JWRG Pack, Merry Christmas,
happy New Year.

### Parade of Homes (`/parade` — launched 2026-10)

The Parade of Homes 2026 section (an FCHBA event; the header deliberately omits
the acronym) is **over and out of the navigation** (2026-11): the top nav and
footer entries and the promo strip are gone, but the pages stay up — indexable
(no `noindex`), listed in the sitemap (`paradePaths` in `sitemap.xml.ts` —
`/parade` plus each community's `/parade/{slug}`, from the office Parade
payload) and in `llms.txt`, and still linked from a parade home's listing-page
banner.

- **Dates & hours (2026-10):** `summarizeParadeDates()` (`src/data/parade.ts`)
  condenses the office's one-window-per-day `dates[]` into weekend ranges
  ("Oct 3–4 · Oct 10–11 · Oct 17–18") plus shared days/hours ("Saturdays &
  Sundays, 12–5 pm"), all in Eastern time. It feeds the `/parade` "Tour Dates
  & Hours" box. If the windows' hours ever differ, `hours` is null and the box
  falls back to the per-day `formatParadeDate` list.
- **QR pop-up (2026-10):** `src/components/ParadeQrPopup.astro`, on `/parade` and
  `/parade/{slug}`. Opens (a native modal `<dialog>`) when the landing URL
  carries `ref` — i.e. the visitor came through an office short link / QR code —
  once per browser session (`sessionStorage` `jwrg_parade_qr_seen`; the X, Esc,
  backdrop click, or a submit marks it seen). A community picker (parade
  communities by office UUID, pre-selected on `/parade/{slug}`; "Not sure yet"
  sends none) plus name/email/phone/message. It **posts straight to the office
  form API** (form "Parade of Homes 2026 QR Contact", `site.formTokens.paradeQr`)
  rather than through `forms.js`, because the subject changes per submission:
  the picked community goes up as `neighborhood_id` (round-robin to that
  community's team + interest) and as the `neighborhood` text field;
  `ref`/utm_* ride along from `src/lib/source.ts`, so the office links the
  submission to the short link and names it on the contact's activity note.
  Mark it seen as part of closing, not from the dialog's `close` event — Chrome
  can defer that event (it never fired in a background tab during testing).
- **`/parade`** (`src/pages/parade/index.astro`, SSR) — the five participating
  communities (`PARADE_SLUGS` in `src/data/parade.ts`: Preserve West, Tennyson,
  Cedar Knolls, Aubrie Place, Cannady Mill) as centered logo cards in the neighborhoods-grid
  style, linking to `/parade/{slug}`, beside a parade-only portrait
  `NeighborhoodMap` (chips also link to `/parade/{slug}` and carry a
  home-count badge) in the right 1/4 of the row at lg+ — **above** the cards on
  smaller screens (the component grew a `heightStyle` prop for this). Cards and
  chips highlight each other on hover (`data-map-slug`). The card grid caps at three per row
  (the 3/4 column fits exactly three); each card's label is the community's
  parade-home count ("# Homes").
- **`/parade/[slug]`** (SSR) — the parade view of one community: brand-mark
  hero, then **Featured Parade Homes** (the main focus — listings tagged
  `POH2026`, via the office's `?tag=` filter through `fetchListingsByTag()` in
  `src/lib/api.ts`), then a trimmed about/amenities section with a sidebar link
  to the full `/neighborhoods/{slug}` page. Non-parade slugs redirect to
  `/parade`. With no tagged homes yet it renders a "not announced yet" note.
- **Awards (2026-10):** the office records the organizer's award per entry
  (Studio → Parades → Entries → *Award*, or `set-parade-entries` with
  `award: gold|silver|bronze`) and it rides on the entry and on the listing's
  `parade` badge. Winners get flat medal colours everywhere the badge reads
  `--parade-badge-*`: the shared card/row badge (`parade-badge--<award>`, label
  "Gold Award · Parade of Homes", above the status pill) and the listing page's `.listing-parade-banner`
  (whose text for a winner is just "Built by {builder}" — the label already names
  the parade, so the parade name is omitted; non-winners keep "On the {parade}").
  `/parade` opens with **`ParadeAwardWinners.astro`** — the winners, gold first,
  each card headed by the builder's name (centered) over medal labels naming the award (builder: entry
  override, else the listing's builder), with the card's own badge hidden
  (`paradeBadge={false}`) — and the home page's featured strip
  sorts award winners first (`awardRank()` in `src/data/parade.ts`). The
  home strip (`src/lib/homeListings.ts`) leads with office **featured** listings,
  then fills up to six with the newest others still for sale. A winner keeps its badge
  after the tour ends (as long as the parade stays published); entrants without
  an award drop theirs the day after the last window, as before.
- **Awards from more than one parade (2026-10-16):** a home can win in another
  organizer's parade too — 1219 Red Cedar (Gold, Franklin County + Bronze,
  Triangle) and 1204 Red Cedar (Bronze, Franklin County + Silver, Triangle). The
  Triangle awards live in a separate office parade, `triangle-parade-of-homes-2026`
  (published, no dates — it only carries awards; the site's own `/parade` stays
  `PARADE_SLUG`). Each parade's office **Short name** ("Franklin County POH",
  "Triangle POH") goes into the label: "Gold Award · Franklin County POH". Listings carry
  `parades[]` (office ≥ 14.5.1; read via `paradeBadges()` from `@jw/shared` ≥ v0.11.0):
  cards stack a badge per parade, the listing page shows a banner per parade
  (only this site's parade links to `/parade/{community}`), and the
  `ParadeAwardWinners` header lists this parade's award first, then the others.
  To add another parade's award: create the parade in Studio (with a Short name,
  Published), then `set-parade-entries` on it.
- **Tagging a home into the parade:** office listing → "Marketing tags" field
  (Description & marketing section) → add `POH2026` (or `update-listing` MCP
  with `tags`). No frontend change needed. **Caveat:** an office build without
  the `?tag=` filter ignores the param and returns every listing — the office
  change deploys before (or with) this page.

### Adding a New Form

Forms are rendered by the office **embed-form widget** (`office.jwrgnc.com/js/forms.js`),
not a local form component. To add one:

1. Create the form in the office Filament admin (Marketing → Embed Forms) and copy its **form token**.
2. Add the token to `site.formTokens` in **`src/data/site.ts`** (empty string = not yet wired → the page shows a phone/email fallback).
3. Render it with **`EmbedForm.astro`** (or `MiniContactForm.astro`, which wraps it), passing the token.

## Image Handling

Sharp is in `devDependencies` and powers Astro's built-in `<Image>` for **local assets only** (hero shots in `public/images/`). For listing photos coming from the API, use the URLs from `primary_photo.urls` / `photos[].urls` directly — see `../../SHARED_FRONTEND_GUIDE.md` §"Image handling" for why. Brand fonts are **self-hosted** in `public/fonts/` (`@font-face` in `global.css`, preloaded in `BaseLayout`) — no Google Fonts request.

## File Conventions

- Static assets → `public/`
- **Team photos come from the office API** (`fetchTeam` → headshot URLs), not local files. (`public/images/team/*.jpg` are legacy/unused holdovers.)
- Pages should `export const prerender = true` unless they need request-time data; SSR pages declare `export const prerender = false` explicitly, and the caching middleware (`src/middleware.ts`) gives their HTML a short edge cache.

## Backend Coordination

- The office app's Claude has its own CLAUDE.md at `~/Herd/jwrg_office/CLAUDE.md` (Laravel Boost guidelines).
- Open requests for the backend live in `../../OFFICE_MCP_REQUESTS.md` (workspace root, two levels up). Append there rather than asking the office Claude ad-hoc.
- The MCP server `office-jwrg` returns a sparser shape than the REST API. Prefer REST (via `src/lib/api.ts`) for anything image- or detail-related until shape parity lands.

## Sister Site (JWLC)

`../jwlc/` is the Julie Wright Land Company site (land brokerage). Same backend and **shared brand tokens + class names** from the 2026 rebrand, but chrome treatment now diverges: JWRG uses an inverted red/gold scheme on nav, footer, and the top page banner; JWLC keeps the original light gold→sand gradient. Audience also differs (residential vs. land). JWLC is still a useful reference for shared design patterns and the listings index/detail. When changing shared concerns (API client, image handling, status mapping, brand tokens, class names), make the change in both repos and update `../../SHARED_FRONTEND_GUIDE.md` if the rule itself changes — but treat per-site chrome (nav/footer/banner color treatment) as site-specific.
