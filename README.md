# Cisma

Editorial [Ghost](https://ghost.org) 6 theme for long-form reading, magazine sections, and
disciplined typography with reload-free navigation.

**Ghost:** 6.x (`>= 6.57.1`) · **License:** [MIT](LICENSE)

## Contents
- [Features](#features)
- [Quick start](#quick-start)
- [Development](#development)
- [Testing](#testing)
- [Releases](#releases)
- [Nix Flake](#nix-flake)
- [Ghost Admin configuration](#ghost-admin-configuration)
- [Repository structure](#repository-structure)
- [Contributing](#contributing)
- [Documentation](#documentation)

## Features
- **Magazine, not blog.** Homepage as a table of contents: an **Opening** with the lead post and
  "Mais recentes", followed by one **Band** per configured **Section** (`band_1`…`band_5`), with no
  repeated posts. **Section** pages live at `/categoria/<slug>/` and the chronological **Archive**
  lives at `/textos/`.
- **Magazine typography.** Libre Caslon Display for headings, Source Serif 4 for body copy, Libre
  Franklin for UI labels. The full design system is documented in [DESIGN.md](DESIGN.md).
- **Single Header** that transitions from the **Masthead** (large logo, tagline, and date) to the
  **Compact Bar** as the page scrolls, without layout shift; menu button (`☰`) opens a
  **Drawer** with **Sections**, About (`/sobre/`), plain-text RSS link (`/rss/`), and Light | Dark theme
  toggle (RSS link also appears in the institutional **Footer**).
- **Editorial post layout.** Drop cap, pull quote, `"∗ ∗ ∗"` divider, end mark, image caption
  credit, popover-only interactive bidirectional `[1]`/`[^1]` footnotes, centered post footer
  (centered secondary tags, author box with optional `author.mastodon` link, ABNT citation button),
  and `"Leia também"` cross-section + closest-period related posts (with visible section labels).
  **Translations** display `"Por {original} · Tradução de {translator}"`, emit merged JSON-LD
  `@graph` metadata (`translator`, original `author`, `isBasedOn`) plus Highwire `citation_*` tags
  via `{{{block "head_extra"}}}`, and support an optional server-rendered `#fonte-*` provenance
  contract (`<aside class="article-provenance">`, with plain-text `<p class="article-source">` and
  automatic header hoisting fallback for legacy posts).
- **Reading Panel ("Aa").** Available on posts and pages: adjusts article font scale, width
  (`"Largura"`, migrating legacy `margins` cookies), and line spacing across the entire article
  before first paint.
- **Light and Dark themes**, defaulting to Light; the reader's choice always wins.
- **Reload-free navigation** ([Swup](https://swup.js.org)), with `<head>` and `<body>` classes kept
  in sync. Open tabs automatically reload when a deploy updates the theme bundle version.
- **Admin-controlled.** 16 `config.custom` settings (plus native `@site.logo`): dark-mode logo,
  light/dark post end marks, homepage **Opening** image fit and lead post selector, **Section**
  slug and layout for each **Band**, and listing layout. Reading progress bar, drop cap, author
  photos, and full-screen opening are always enabled.
- **Accessibility.** AA contrast in both themes (verified by test, plus dynamic
  `contrast_text_color` on Admin accent buttons), visible focus rings, SC 1.4.1 active-link
  underlines, `@media (forced-colors: active)` and short-viewport / 400% zoom header reflow, 40 px
  touch targets, and `prefers-reduced-motion` support.
- **Privacy.** Self-hosted fonts (Libre Caslon Display, Source Serif 4, Libre Franklin, JetBrains
  Mono) bundled with the theme—no font CDNs. Reading preferences stay in a first-party cookie
  (`cisma_leitura`, with `localStorage` fallback) and never leave the browser.
- **Performance.** One CSS bundle and two JS bundles (`prefs.js` + `main.js`), minified and
  versioned via Ghost's `{{asset}}` helper for safe long-term caching.

## Quick start
Requirements: [Node.js](https://nodejs.org) (the version in [`.nvmrc`](.nvmrc), via nvm) and `zip`.

```bash
git clone https://github.com/cisma-blog/cisma-theme.git && cd cisma-theme
npm install
npm run zip          # builds dist/cisma.zip (includes LICENSE and THIRD_PARTY_NOTICES.md)
```

Upload `dist/cisma.zip` in *Ghost Admin → Settings → Design → Change theme → Upload*.
For the route, taxonomy, and collection contract expected by the theme, see
[`routes.example.yaml`](routes.example.yaml).

## Development
| Script | What it does |
|---|---|
| `npm run build` | `theme/assets/{css,js}` → `theme/assets/built/` (single bundle stamped with commit SHA) |
| `npm run watch` | Rebuild CSS and JS automatically on file changes |
| `npm run zip` | Build + deterministic `dist/cisma.zip` (`SOURCE_DATE_EPOCH`, sorted entries, `TZ=UTC`; templates, `assets/built`, `LICENSE`, and `THIRD_PARTY_NOTICES.md` only) |
| `npm test` | Unit tests + AA contrast + build + `gscan` + synthetic component tests: **run before every commit** |

The build fails on **any** esbuild CSS warning (such as a stray brace or broken `@import`) and
preserves the previous `theme/assets/built/` output. CSS warnings usually mean rules a browser
would silently discard; failing early keeps broken CSS out of production zips. esbuild reports the
exact file and line.

Shared domain vocabulary and design tokens live in [GLOSSARY.md](GLOSSARY.md) and
[DESIGN.md](DESIGN.md).

## Testing
| Command | Coverage |
|---|---|
| `npm run lint` | File headers, living-doc relative links, and English-only developer surface (`scripts/lint.mjs`) |
| `npm run test:unit` | `node --test` on `scripts/*.test.mjs` and `tests/unit/*.test.mjs`: build, contrast, lint, overlay state machine, Swup/link sync, preferences, SSR templates, and theme manifest/locale/CSS contracts |
| `npm run test:contrast` | AA contrast (4.5:1 text) and UI control border contrast (3:1) in both themes; `-- --accent=#864343` tests the Admin accent |
| `npm run test:component` | Playwright synthetic browser component suite incl. automated `@axe-core/playwright` WCAG 2.2 AA scans (runs in CI without local Ghost) |
| `npm run test:visual` | Deterministic offline Playwright visual regression suite (24 desktop/mobile/theme/brand snapshots against committed baselines) |
| `npm run test:visual:update` | Regenerate visual baseline PNGs in `tests/visual/visual.spec.js-snapshots/` |
| `npm run test:theme` | [gscan](https://github.com/TryGhost/gscan), the official Ghost theme validator (`--v6`) on `theme/` |
| `npm run test:zip` | [gscan](https://github.com/TryGhost/gscan) (`--zip --v6`) on the packaged `dist/cisma.zip` |

## Releases
```
branch → PR ──► CI: unit + contrast + build + zip + gscan (theme & zip) + component
            merge to main ──► Release: verify SHA-256 & version ──► GitHub Release (if version changed)
```

- **CI** ([`ci.yml`](.github/workflows/ci.yml)): runs on every PR (`npm ci --ignore-scripts`,
  matching `.npmrc`; `npm audit --omit=dev --audit-level=high`; repository lint, unit tests,
  contrast, build + zip, `gscan --v6` on `theme/` and `dist/cisma.zip`, and Playwright component and
  visual tests) and blocks themes that fail validation.
- **Release** ([`release.yml`](.github/workflows/release.yml)): only `minor` (`1.x.0`) and `major`
  (`x.0.0`) versions are published as releases; patches, hardening, and hygiene accumulate on the
  active release branch. On push to `main`, when `version` in
  [`theme/package.json`](theme/package.json) does not yet have a release, it verifies package
  SHA-256 and manifest/zip version parity, attests SLSA build provenance with `actions/attest`, and
  creates `vX.Y.Z` (marked `--prerelease` for pre-release versions) with `cisma.zip` and
  `cisma.zip.sha256` attached (with zero external deploy secrets). Verify attestations with
  `gh attestation verify cisma.zip --repo cisma-blog/cisma-theme` (see [SECURITY.md](SECURITY.md)).
  Changes are recorded in [CHANGELOG.md](CHANGELOG.md) and [docs/roadmap.md](docs/roadmap.md).
- **Renamed settings:** when `config.custom` keys change, Ghost discards values saved under the old
  keys. After upgrading, review *Design & branding → Customize* to re-apply any non-default
  settings.
- **Verify what is live:** the published `built/main.js` starts with `/*! cisma-build <sha> */`.
  Builds honor `CISMA_BUILD_SHA` first (7–40 hex chars, optional `-dirty` suffix), then
  `GITHUB_SHA`, then `git rev-parse HEAD`.
- **Routes and redirects** are not bundled in the zip: upload [`routes.example.yaml`](routes.example.yaml)
  (adapted to your site) in *Settings → Advanced → Labs → Routes*.

## Nix Flake
`flake.nix` exposes `packages.<system>.default`, `checks.<system>.default`, `apps.<system>.test`,
`formatter.<system>`, and `devShells.<system>.default` for `x86_64-linux`, `aarch64-linux`, and
`aarch64-darwin` (`x86_64-darwin` was dropped upstream in Nixpkgs 26.11). The package output is the
**unpacked** built Ghost theme directory (same allowlist as `dist/cisma.zip`, including `LICENSE`
and `THIRD_PARTY_NOTICES.md`, with no `node_modules`, source `assets/css` or `assets/js`, or `.map`
files).

```bash
nix build               # outputs unpacked theme directory to ./result
nix flake check         # offline lint, unit, contrast, and gscan --v6 checks
nix fmt -- --check flake.nix  # verify .nix formatting via nixfmt
nix run .#test -- --all # full suite (runs Playwright when Chromium cache exists)
nix develop             # dev shell with Node.js 22 and zip
npx gscan result --v6
```

- **Build stamp:** `flake.nix` sets `CISMA_BUILD_SHA` from `self.rev` (falling back to
  `self.dirtyRev` or `"0000000-dirty"`), stamping `assets/built/{screen.css,main.js,prefs.js}` with
  `/*! cisma-build <sha> */`.
- **Brand settings & transitional overrides:** configure brand marks natively via Ghost Admin
  (`@site.logo`, `@custom.dark_logo`, `@custom.end_mark`, `@custom.dark_end_mark`). The partial
  paths `theme/partials/site/logo.hbs` and `theme/partials/post/end-mark.hbs` remain intact so
  consumer flakes using `overrideAttrs` continue working during platform transition:

```nix
cisma-theme.packages.${system}.default.overrideAttrs (old: {
  postPatch = (old.postPatch or "") + ''
    install -m 644 ${./logo.hbs} theme/partials/site/logo.hbs
    install -m 644 ${./end-mark.hbs} theme/partials/post/end-mark.hbs
  '';
})
```

The standalone installer CLI (`node scripts/build.mjs --install <dir>`) shares the same allowlist
copier (`copyThemeFiles`) used by `npm run zip` and the Nix `installPhase`; it replaces `<dir>`
and refuses `/`, the repository root, `theme/`, or any ancestor directory.

## Ghost Admin configuration
Configured in *Settings → Design & branding → Customize*. Light logo lives in *Settings → Brand →
Publication logo* (`@site.logo`) and accent color lives in *Settings → Brand → Accent color*; all
other colors are theme tokens (Light and Dark), with no Admin overrides.

| Group | Key (`Label`) | What it controls |
|---|---|---|
| Site | `dark_logo` (*Dark logo*) | Optional logo variant for dark theme; falls back to `@site.logo` or site title |
| Site | `feed_layout` (*Feed layout*) | Card layout on **Section**, author, and **Archive** (`/textos/`) pages |
| Homepage | `opening_image_fit` (*Opening image fit*) | `"Fill"` (cropped) or `"Full image"` (uncropped) |
| Homepage | `lead_post` (*Lead post*) | `"Latest"` or `"Featured"` (newest featured post; falls back to latest) |
| Homepage | `band_1` … `band_5` (*Band 1* … *Band 5*) | **Section** slug for each **Band**, default empty `""` (leave empty to hide; recognized dynamically by `partials/section/if-section.hbs`) |
| Homepage | `band_1_layout` … `band_5_layout` (*Band N layout*) | `"Lead with list"`, `"Three with image"`, or `"Titles only"` |
| Post | `end_mark` (*End mark*) | Optional end mark image after the final paragraph of posts; falls back to asterisk glyph |
| Post | `dark_end_mark` (*Dark end mark*) | Optional dark theme variant of the post end mark; falls back to `end_mark` or asterisk glyph |

No post appears twice on the homepage under any combination of modes. Full descriptions of all
16 settings are in [docs/MODES.md](docs/MODES.md).

### Navigation and Sections
In *Settings → Navigation*: Primary navigation holds the publication's **Sections** (matching the
slugs configured in `band_1`…`band_5`); Secondary navigation holds institutional links such as
About (`/sobre/`). To give a static page the **Masthead** header, select the built-in *Masthead*
(`custom-masthead.hbs`) template in Ghost Admin. A post's **Section** is always its **first tag**;
additional tags follow it and appear only at the end of the post.

### Marking a Translation
1. **Ghost post author = the translator.** That links the **Translation** to the translator's author page.
2. **Tags:** the **Section** tag first, followed by the public tag **Traduções**.
3. **Original author:** an internal tag `#original-<author-slug>` (e.g., `#original-gilbert-achcar`)
   whose **description** contains the full author name (`"Gilbert Achcar"`). Create it in
   *Tags → Internal tags* and fill in its description—the theme displays the description, not the
   tag name. Works for organizations (`#original-npa`, description `"NPA"`) and multiple authors
   (one tag per author).
4. **Provenance credit (`#fonte-*`):** add an internal tag `#fonte-<slug>` (e.g.,
   `#fonte-jacobin`) whose **description** holds structured provenance metadata separated by
   `" | "` (or `"|"`):

   ```text
   Publication | Original Title | https://example.com/article | Original Date | Permission note
   ```

   Only the publication is required; optional trailing fields (`Original Title`, `URL`, `Date`,
   `Permission note`) may only be omitted from the right—never insert empty `| |` placeholders,
   because Ghost's `{{#split}}` strips empty segments and shifts subsequent fields. Unsafe URLs
   fall back to plain escaped text via `partials/guard/safe-url.hbs`. Structured `#fonte-*` tags render
   server-side as `<aside class="article-provenance">` with zero CLS and populate `isBasedOn` in the
   post's JSON-LD `@graph` emitted into `{{{block "head_extra"}}}` (while Ghost's built-in schema
   is excluded on translations via `{{ghost_head exclude="schema"}}` to avoid duplicate graphs).
   Highwire/Google Scholar `citation_*` meta tags emit for every post. Legacy plain `#fonte-*`
   descriptions (without `"|"`) still render `<p class="article-source">`, and legacy posts without
   `#fonte-*` can end with a divider (`---` in the editor) and a short paragraph (under 280
   characters) hoisted into the header by `post-parser.js`.

The result renders as `"Por Gilbert Achcar · Tradução de {translator}"` on the post and on cards.

## Repository structure
```text
cisma/
├── theme/                         # The Ghost theme (only contents packaged in the zip)
│   ├── home.hbs, index.hbs, archive.hbs, default.hbs, post.hbs, page.hbs, custom-masthead.hbs, tag.hbs, author.hbs, error.hbs, error-404.hbs
│   ├── locales/                   # Ghost 6 i18n strings (pt-BR.json, pt.json, en.json)
│   ├── partials/
│   │   ├── font-preload.hbs       # Build-generated preload links
│   │   ├── site/                  # analytics, drawer, footer, header, logo, mastodon-link, nav-links, newsletter-box, reading-tools, theme-choice, website-link
│   │   ├── guard/                 # safe-url
│   │   ├── home/                  # opening, band
│   │   ├── media/                 # preload
│   │   ├── page/                  # body
│   │   ├── post/                  # author-avatar, body, byline, end-mark, head-structured-data, header, if-translation, provenance, provenance-link, related, related-collect, related-fetch, related-query, related-render
│   │   ├── feed/                  # archive, card, pagination, post-feed
│   │   ├── section/               # if-section, label
│   │   └── icons/                 # account, close, menu, moon, search, sun
│   ├── assets/css/                # base/ (tokens, fonts, layout, typography, animations, print) · components/ · layouts/ · screen.css (entry)
│   ├── assets/js/                 # main.js · prefs.js · modules/
│   ├── assets/built/              # Build output (gitignored)
│   └── package.json               # Theme manifest (Ghost >=6.57.1, 16 config.custom keys, image_sizes)
├── scripts/
│   ├── build.mjs                  # Build (esbuild), watch, deterministic zip, and --install
│   ├── contrast.mjs               # WCAG AA contrast checker (Light & Dark themes)
│   ├── lint.mjs                   # Header, living-doc link, and English-surface checker
│   └── test-runner.mjs            # Affected/full test runner backing `nix run .#test`
├── tests/
│   ├── helpers/                   # Shared Ghost Handlebars test harness (ghost-hbs.mjs)
│   ├── unit/                      # Pure module, SSR template, and static contract tests (node:test)
│   ├── component/                 # Domain Playwright component tests (layout/overlays, members/citation, SSR metadata/provenance, Swup/security, post-parser, a11y)
│   └── visual/                    # Deterministic offline Playwright visual regression suite and committed PNG baselines
├── docs/                          # architecture, roadmap, MODES, adr/
├── AGENTS.md, CLAUDE.md           # Repository rules and pointer file
├── flake.nix                      # Reproducible Nix package, check, formatter, dev shell, and test app
├── routes.example.yaml            # Example Ghost routes contract for archive/tag/author templates
├── GLOSSARY.md                    # Canonical English domain terms
├── DESIGN.md                      # Design system: direction, tokens, components, extension points
├── CHANGELOG.md                   # Release history (Keep a Changelog)
├── SECURITY.md                    # Vulnerability disclosure policy
├── LICENSE                        # MIT License
├── THIRD_PARTY_NOTICES.md         # OFL-1.1 font notices and bundled JS dependency licenses
└── .github/                       # CI, release, Dependabot
```

## Contributing
1. Branch off `main` (`feat/...`, `fix/...`).
2. Follow [GLOSSARY.md](GLOSSARY.md) and [DESIGN.md](DESIGN.md), and run `npm test`.
3. Open a PR with [Conventional Commits](https://www.conventionalcommits.org/).
4. Report security vulnerabilities privately per [SECURITY.md](SECURITY.md).

## Documentation
| Document | Contents |
|---|---|
| [AGENTS.md](AGENTS.md) | Repository rules, map, commands, conventions, and safety guardrails |
| [docs/architecture.md](docs/architecture.md) | Layers, template seams, build pipeline, and verification pyramid |
| [GLOSSARY.md](GLOSSARY.md) | Canonical domain terminology (`Section`, `Masthead`, `Opening`, `Band`, etc.) |
| [DESIGN.md](DESIGN.md) | Direction, tokens, components, brand extension points, motion, sections, known limits |
| [CHANGELOG.md](CHANGELOG.md) | Summary of changes across releases |
| [SECURITY.md](SECURITY.md) | Supported versions and private vulnerability reporting |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | `OFL-1.1` font licenses and bundled JS package notices |
| [routes.example.yaml](routes.example.yaml) | Example Ghost routes, collection, and taxonomy configuration |
| [docs/roadmap.md](docs/roadmap.md) | Version history and next steps |
| [docs/MODES.md](docs/MODES.md) | Homepage modes (**Opening** and **Bands**) and all 16 Admin settings |
| [docs/adr/0001-explicit-partial-seams.md](docs/adr/0001-explicit-partial-seams.md) | Architecture Decision Record for explicit navigation/pagination partial seams |

## License
[MIT](LICENSE). Bundled third-party fonts are licensed under `OFL-1.1`; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
