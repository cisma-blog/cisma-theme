# Cisma

Editorial [Ghost](https://ghost.org) 6 theme for [cisma.blog](https://cisma.blog): long-form
reading, disciplined typography, and reload-free navigation.

**Ghost:** 6.x · **License:** MIT

## Contents
- [Features](#features)
- [Quick start](#quick-start)
- [Development](#development)
- [Testing](#testing)
- [Deployment and releases](#deployment-and-releases)
- [Ghost Admin configuration](#ghost-admin-configuration)
- [Repository structure](#repository-structure)
- [Contributing](#contributing)
- [Documentation](#documentation)

## Features
- **Magazine, not blog.** Homepage as a table of contents: an **Opening** with the lead post and
  "Mais recentes", followed by one **Band** per **Section** (`brasil`, `mundo`, `esquerda`,
  `teoria-e-historia`, `cultura`), with no repeated posts. **Section** pages live at
  `/categoria/<slug>/` and the chronological **Archive** lives at `/textos/`.
- **Magazine typography.** Libre Caslon Display for headings, Source Serif 4 for body copy, Libre
  Franklin for UI labels. The full design system is documented in [DESIGN.md](DESIGN.md).
- **Single Header** that transitions from the **Masthead** (large logo, tagline, and date) to the
  **Compact Bar** as the page scrolls, without layout shift; menu button (`☰`) opens a
  **Drawer** with **Sections**, About (`/sobre/`), plain-text RSS link (`/rss/`), and Light | Dark theme
  toggle (RSS link also appears in the institutional **Footer**).
- **Editorial post layout.** Drop cap, pull quote, `"∗ ∗ ∗"` divider, end mark, image caption
  credit, popover-only interactive bidirectional `[1]`/`[^1]` footnotes, centered post footer
  (centered secondary tags, author box, centered ABNT citation button), and `"Leia também"`
  cross-section + closest-period related posts (with visible section labels).
  **Translations** display `"Por {original} · Tradução de {translator}"` and support an optional
  server-rendered `#fonte-*` source credit (with automatic header hoisting fallback for legacy
  posts).
- **Reading Panel ("Aa").** Available on posts and pages: adjusts article font scale, width
  (`"Largura"`, migrating legacy `margins` cookies), and line spacing across the entire article
  before first paint.
- **Light and Dark themes**, defaulting to Light (configurable in Admin); the reader's choice
  always wins.
- **Reload-free navigation** ([Swup](https://swup.js.org)), with `<head>` and `<body>` classes kept
  in sync. Open tabs automatically reload when a deploy updates the theme bundle version.
- **Admin-controlled.** 19 `config.custom` settings: homepage **Opening**, **Section** slug and
  layout for each **Band**, listing layout, initial theme, newsletter signup heading, drop cap, and
  reading progress bar.
- **Accessibility.** AA contrast in both themes (verified by test), visible focus rings, 40 px
  touch targets, and `prefers-reduced-motion` support.
- **Privacy.** Self-hosted fonts (Libre Caslon Display, Source Serif 4, Libre Franklin, JetBrains
  Mono) bundled with the theme—no font CDNs. Reading preferences stay in a first-party cookie
  (`cisma_leitura`, with `localStorage` fallback) and never leave the browser.
- **Performance.** One CSS bundle and two JS bundles (`prefs.js` + `main.js`), minified and
  versioned via Ghost's `{{asset}}` helper for safe long-term caching.

## Quick start
Requirements: [Node.js](https://nodejs.org) (the version in [`.nvmrc`](.nvmrc), via nvm) and `zip`.

```bash
git clone git@github.com:cisma-blog/cisma-theme.git && cd cisma-theme
npm install
npm run zip          # builds dist/cisma.zip
```

Upload `dist/cisma.zip` in *Ghost Admin → Settings → Design → Change theme → Upload*.

## Development
A local Ghost instance matching production runs in `../local/`, a sibling directory to this
[Repository structure](#repository-structure).

```bash
npm run local:setup  # one-time: installs local Ghost and links the theme
npm run dev          # watch build + local Ghost at http://localhost:2368 (admin at /ghost)
```

| Script | What it does |
|---|---|
| `npm run dev` | Watch build + local Ghost |
| `npm run build` | `theme/assets/{css,js}` → `theme/assets/built/` (single bundle stamped with commit SHA) |
| `npm run zip` | Build + `dist/cisma.zip` (templates and `assets/built` only) |
| `npm run local:start` · `stop` · `restart` · `log` | Manage local Ghost. Run `restart` after editing `.hbs` files |
| `npm run local:fixtures` | Start local Ghost and seed E2E fixture content |
| `npm test` | Unit tests + routing + AA contrast + build + `gscan` + component tests + E2E: **run before every commit** |

The build fails on **any** esbuild CSS warning (such as a stray brace or broken `@import`) and
preserves the previous `theme/assets/built/` output. CSS warnings usually mean rules a browser
would silently discard; failing early keeps broken CSS out of production zips. esbuild reports the
exact file and line.

Coding standards (CSS, JS, Handlebars, comments, accessibility) and shared domain vocabulary live

## Testing
| Command | Coverage |
|---|---|
| `npm run test:unit` | `node --test` on `scripts/*.test.mjs` and `tests/unit/*.test.mjs`: build, contrast, overlay state machine, Swup/link sync, preferences, and theme manifest/locale/CSS contracts |
| `npm run test:routing` | Validates `routes.yaml` and `redirects.yaml` (syntax, template existence, redirect targets, and zero chains or loops) |
| `npm run test:contrast` | AA contrast (4.5:1 text) and UI control border contrast (3:1) in both themes; `-- --accent=#864343` tests the Admin accent |
| `npm run test:component` | Playwright synthetic browser component suite (runs in CI without local Ghost) |
| `npm run test:theme` | [gscan](https://github.com/TryGhost/gscan), the official Ghost theme validator (`--v6`) on `theme/` |
| `npm run test:zip` | [gscan](https://github.com/TryGhost/gscan) (`--zip --v6`) on the packaged `dist/cisma.zip` |
| `npm run test:e2e` | Playwright suite (desktop and Pixel 7 mobile) against local Ghost |

The E2E suite covers:
- Swup navigation parity with direct loads (computed CSS, title, canonical) in `navigation.spec.js`;
- Section, author, archive (`/textos/`), `custom-masthead.hbs`, about, footer, active navigation, concurrent partial safety, and mobile target coverage in `pages.spec.js`;
- Footnotes, drop cap, pull quotes, end mark, and **Translations** (`post.spec.js`);
- Reading progress bar and **Reading Panel** (`reading.spec.js`);
- **Header** (**Masthead** and **Compact Bar**, zero layout shift) and **Drawer** (`header.spec.js`);
- Homepage (**Opening** and **Band** modes in `admin-modes.spec.js`, no repeated posts, viewport fit in `home.spec.js`);
- Newsletter signup (`signup.spec.js`), brand logo (`brand.spec.js`), card layouts (`cards.spec.js`), typography (`typography.spec.js`), and `config.custom` settings (`config.spec.js`).

Failure report: `tests/.output/report` (`npx playwright show-report tests/.output/report`).

## Deployment and releases
```
branch → PR ──► CI: unit + routing + contrast + build + zip + gscan (theme & zip) + component
            merge to main ──► Deploy: verify SHA-256 & publish to cisma.blog ──► Release (if version changed)
```

- **CI** ([`ci.yml`](.github/workflows/ci.yml)): runs on every PR (unit tests, routing, contrast,
  build + zip, `gscan --v6` on `theme/` and `dist/cisma.zip`, and Playwright component tests) and
  blocks themes that fail validation.
- **Deploy** ([`deploy.yml`](.github/workflows/deploy.yml)): verifies package SHA-256 and publishes
  via the Ghost Admin API on every push to `main`.
- **Release**: only `minor` (`1.x.0`) and `major` (`x.0.0`) versions are published as releases;
  patches, hardening, and hygiene accumulate on the active release branch. When `version` in
  [`theme/package.json`](theme/package.json) does not yet have a tag on `main`, deploy verifies
  manifest/zip version parity and creates `vX.Y.Z` with `cisma.zip`, `routes.yaml`,
  `redirects.yaml`, and their `.sha256` checksum files attached. Document releases in
  [ROADMAP](docs/ROADMAP.md).
- **Server-side handoff:** standing infrastructure and Ghost Admin items outside the zip are
- **Renamed settings:** when `config.custom` keys change, Ghost discards values saved under the old
  keys. After deploying, review *Design & branding → Customize* to re-apply any non-default
  settings.
- **Verify what is live:** the published `built/main.js` starts with `/*! cisma-build <sha> */`.
- **Routes and redirects** are not bundled in the zip: [`routes.yaml`](routes.yaml) and
  [`redirects.yaml`](redirects.yaml) ship as GitHub Release assets with `.sha256`
  applies pre-cutover only).

Repository secrets (*Settings → Secrets and variables → Actions*):

| Secret | Value |
|---|---|
| `GHOST_ADMIN_API_URL` | `https://cisma.blog` |
| `GHOST_ADMIN_API_KEY` | Admin API key from a dedicated deploy integration (*Settings → Integrations*) |

## Ghost Admin configuration
Configured in *Settings → Design & branding → Customize*. The accent color lives in
*Settings → Brand → Accent color*; all other colors are theme tokens (Light and Dark), with no
Admin overrides.

| Group | Key (`Label`) | What it controls |
|---|---|---|
| Site | `initial_theme` (*Initial theme*) | `"Light"` (default), `"Dark"`, or `"System"` for first-time readers; reader choice wins |
| Site | `feed_layout` (*Feed layout*) | Card layout on **Section**, author, and **Archive** (`/textos/`) pages |
| Site | `author_photos` (*Author photos*) | Author avatars on author pages and post footers (off shows initials) |
| Site | `signup_heading` (*Signup heading*) | Heading for newsletter boxes (post footers and site footer; default `"Receba o Cisma no seu e-mail"`) |
| Homepage | `opening_layout` (*Opening layout*) | `"Full screen"` or `"Classic"` |
| Homepage | `opening_image_fit` (*Opening image fit*) | `"Fill"` (cropped) or `"Full image"` (uncropped) |
| Homepage | `lead_post` (*Lead post*) | `"Latest"` or `"Featured"` (newest featured post; falls back to latest) |
| Homepage | `band_1` … `band_5` (*Band 1* … *Band 5*) | **Section** slug for each **Band**, in display order (each **Band** must use a distinct slug) |
| Homepage | `band_1_layout` … `band_5_layout` (*Band N layout*) | `"Lead with list"`, `"Three with image"`, or `"Titles only"` |
| Post | `reading_progress`, `drop_cap` | Top reading progress bar and first-paragraph drop cap |

No post appears twice on the homepage under any combination of modes. Screenshots and full
descriptions of all 19 settings are in [docs/MODES.md](docs/MODES.md).

### Navigation and Sections
In *Settings → Navigation*: Primary navigation holds the five **Sections** with URLs
`/categoria/brasil/`, `/categoria/mundo/`, `/categoria/esquerda/`, `/categoria/teoria-e-historia/`,
and `/categoria/cultura/`; Secondary navigation holds About (`/sobre/`). A post's **Section** is
always its **first tag**; additional tags follow it and appear only at the end of the post.

### Marking a Translation
1. **Ghost post author = the translator.** That links the **Translation** to the translator's author page.
2. **Tags:** the **Section** tag first, followed by the public tag **Traduções**.
3. **Original author:** an internal tag `#original-<author-slug>` (e.g., `#original-gilbert-achcar`)
   whose **description** contains the full author name (`"Gilbert Achcar"`). Create it in
   *Tags → Internal tags* and fill in its description—the theme displays the description, not the
   tag name. Works for organizations (`#original-npa`, description `"NPA"`) and multiple authors
   (one tag per author).
4. **Source credit:** add an internal tag `#fonte-<slug>` (e.g., `#fonte-jacobin`) whose
   **description** holds the credit line (e.g., `"Publicado em Jacobin no dia …"`). It renders
   server-side in `<p class="article-source">` with zero CLS. Legacy posts without `#fonte-*` can
   still end with a divider (`---` in the editor) and a short paragraph (under 280 characters);
   `post-parser.js` hoists it into the article header and removes the divider.

The result renders as `"Por Gilbert Achcar · Tradução de {translator}"` on the post and on cards.

## Repository structure
```text
cisma/
├── theme/                         # The Ghost theme (only contents packaged in the zip)
│   ├── home.hbs, index.hbs, archive.hbs, default.hbs, post.hbs, page.hbs, custom-masthead.hbs, tag.hbs, author.hbs, error.hbs, error-404.hbs
│   ├── locales/                   # Ghost 6 i18n strings (pt-BR.json, pt.json, en.json)
│   ├── partials/
│   │   ├── font-preload.hbs       # Build-generated preload links
│   │   ├── site/                  # header, drawer, footer, logo, nav-links, newsletter-box, reading-tools, theme-choice, theme-default
│   │   ├── home/                  # opening, band
│   │   ├── media/                 # preload
│   │   ├── page/                  # body
│   │   ├── post/                  # header, byline, author-avatar, related, related-query, related-fetch, related-collect, related-render
│   │   ├── feed/                  # archive, card, pagination, post-feed
│   │   ├── section/               # if-section, label
│   │   └── icons/                 # account, close, menu, moon, search, sun
│   ├── assets/css/                # base/ (tokens, fonts, layout, typography, animations, print) · components/ · layouts/ · screen.css (entry)
│   ├── assets/js/                 # main.js · prefs.js · modules/
│   ├── assets/built/              # Build output (gitignored)
│   └── package.json               # Theme manifest (19 config.custom keys, image_sizes)
├── scripts/
│   ├── build.mjs                  # Build (esbuild), watch, and zip
│   ├── contrast.mjs               # WCAG AA contrast checker (Light & Dark themes)
│   └── local/                     # Installs and manages local Ghost (in ../local)
├── tests/
│   ├── unit/                      # Pure module and static contract tests (node:test)
│   ├── component/                 # Synthetic Playwright component tests incl. a11y.spec.js (run in CI)
│   └── e2e/                       # Playwright E2E tests against local Ghost
├── GLOSSARY.md                    # Canonical English domain terms
├── DESIGN.md                      # Design system: direction, tokens, components, motion
├── .github/                       # CI, deploy, Dependabot
```

This repository is `cisma-theme` under the `cisma-blog` organization. On the maintainer's machine,
it sits beside sibling repositories:

## Contributing
1. Branch off `main` (`feat/...`, `fix/...`).
3. Open a PR with [Conventional Commits](https://www.conventionalcommits.org/).

## Documentation
| Document | Contents |
|---|---|
| [GLOSSARY.md](GLOSSARY.md) | Canonical domain terminology (`Section`, `Masthead`, `Opening`, `Band`, etc.) |
| [DESIGN.md](DESIGN.md) | Direction, tokens, components, motion, sections, known limits |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Version history and next steps |
| [docs/MODES.md](docs/MODES.md) | Homepage modes (**Opening** and **Bands**) with screenshots, plus all 19 Admin settings |
| [docs/adr/0001-explicit-partial-seams.md](docs/adr/0001-explicit-partial-seams.md) | Architecture Decision Record for explicit navigation/pagination partial seams |
| [Ghost Admin brand assets/README.md](Ghost Admin brand assets/README.md) | Logo kit, brand colors, favicons, and app icons |

## License
[MIT](theme/package.json).
