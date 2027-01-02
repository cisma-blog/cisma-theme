# Changelog

All notable changes to the Cisma Ghost theme are documented in this file.
This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Native Ghost Light/Dark brand settings in `theme/package.json` (`dark_logo`, `end_mark`,
  `dark_end_mark`), bringing `config.custom` to 16/20 slots with pure CSS Light/Dark switching in
  `partials/site/logo.hbs` and `partials/post/end-mark.hbs` (plus light-forced `@media print` rules)
  and keeping both partial paths intact for transitional overrides.
- Deterministic offline Playwright visual regression suite (`playwright.visual.config.js`,
  `tests/visual/visual.spec.js`, `npm run test:visual`, `npm run test:visual:update`) with 24
  committed PNG baselines covering desktop/mobile views, Light/Dark themes, and brand close-ups.
- Repository rules and living docs (`AGENTS.md`, `CLAUDE.md`, `docs/architecture.md`), static lint
  checker (`scripts/lint.mjs`, `npm run lint`, wired into CI and `nix flake check`), test runner
  (`scripts/test-runner.mjs`, `nix run .#test`), and `nixfmt` flake formatter (`nix fmt`).

### Changed
- Renamed `docs/ROADMAP.md` to `docs/roadmap.md` and updated living document links.
- Generalized `theme/partials/section/if-section.hbs` to match `section_slug` / `primary_tag.slug`
  dynamically against `@custom.band_1`…`@custom.band_5` (strictly newline-free, guarding empty
  slugs); defaulted `band_1`…`band_5` to `""`.
- Genericized `theme/locales/{en,pt,pt-BR}.json`, `partials/site/footer.hbs`, and
  `partials/site/newsletter-box.hbs`: replaced `"About Cisma"` with `"About"` (`pt`/`pt-BR`:
  `"Sobre"`) and `"Get Cisma in your inbox"` with `"Subscribe by email"` (`en`:
  `"Get new articles in your inbox"`, `pt`/`pt-BR`: `"Receba novos textos por e-mail"`).
- Removed site-specific metadata (`"for cisma.blog"`, `demo` URL, site author email) from
  `theme/package.json` (`noreply@example.com`), removed hardcoded `slug="sobre"` Masthead override
  from `theme/page.hbs`, and removed the `'Cisma'` fallback from `citation.js`.
- Verified overlay→native visual parity with 0 px diff on all 4 brand close-ups and standalone
  `error.hbs`, updating only the 18 footer/newsletter PNG baselines for the 2 genericized labels.

### Removed
- Retired 6 `config.custom` settings and their dead template/CSS/JS branches, hard-wiring proven
  defaults: `initial_theme` (deleted `partials/site/theme-default.hbs`, always Light),
  `author_photos` (always on), `signup_heading` (always `{{t "Subscribe by email"}}`),
  `opening_layout` (always full-screen, removed `.home-top--classic`), `reading_progress` (always
  on), and `drop_cap` (always active).

## [1.5.0] — 2027-01-01

### Added
- Structured SSR translation provenance contract (`#fonte-*` `" | "`/`"|"` descriptions rendered as
  `<aside class="article-provenance">` via `post/provenance.hbs` and `post/provenance-link.hbs`,
  keeping legacy plain descriptions as `<p class="article-source">`).
- `{{{block "head_extra"}}}` slot in `theme/default.hbs` and `post/head-structured-data.hbs`
  emitting Highwire/Google Scholar `citation_*` meta tags on all posts and merged JSON-LD `@graph`
  metadata (`translator`, original `author`, `isBasedOn`) on translations while excluding Ghost's
  duplicate schema via `{{ghost_head exclude="schema"}}`.
- Shared partials `guard/safe-url.hbs`, `post/if-translation.hbs`, `post/body.hbs`, and
  `site/analytics.hbs`; `author.mastodon` links inside `.author-box`; `tag.hbs` page-1 hero preload;
  `compact_srcset` on list cards; and `band_index`-scoped Band heading IDs.
- Dynamic `--color-btn-text: {{contrast_text_color @site.accent_color}}` in `default.hbs`.
- `@media (forced-colors: active)` styles, SC 1.4.1 active-link underlines, `320px` URL wrapping,
  `@media (max-height: 500px)` short-viewport / 400% zoom header reflow, `--z-panel: 130`, and print
  resets for `.kg-width-wide` / `.kg-width-full` plus `.article-provenance` inline URLs.
- `.npmrc` (`ignore-scripts=true`), `npm audit --omit=dev --audit-level=high` in `ci.yml`,
  `--prerelease` handling and SLSA build provenance via `actions/attest` in `release.yml`.
- Offline `checks.<system>.default` and `devShells.<system>.default` in `flake.nix`.
- Unified Ghost Handlebars test harness (`tests/helpers/ghost-hbs.mjs`), cached built assets in
  `tests/component/render.js`, SSR template unit tests (`tests/unit/templates.test.mjs`), domain
  component specs replacing `ui-and-cards.spec.js`, and real chrome partial + home/tag scans in
  `a11y.spec.js`.

### Changed
- Raised `engines.ghost` floor to `>=6.57.1`; `post.hbs` and the `{{#post}}` branch of
  `custom-masthead.hbs` both delegate to `post/body.hbs` for full feature parity.
- Removed unused `xxs`/`xs` image sizes from `theme/package.json` and deduplicated layout/logo CSS.
- Consolidated `reading-tools.hbs` onto a single contextual `#reading-status` live region; deepened
  `overlay.js` (declarative light-dismiss, preserved `inert`), `header.js` (masthead-only
  measurement/date), `progress.js` (cached geometry), and `prefs-core.js` (strict cookie/stepper
  guards).
- Updated `site/analytics.hbs` to check host boundaries for `localhost`, `127.0.0.1`, and `[::1]`.
- Standardized file headers, section dividers, and trailing EOF newlines across templates, CSS, JS,
  and scripts; synced `DESIGN.md`, `GLOSSARY.md`, `README.md`, `SECURITY.md`, and `docs/ROADMAP.md`
  (removing TOC, Thematic Dossiers, and Authors Directory from `v1.5.0` and updating `v2.0.3`
  Firefox floor).

### Fixed
- Excluded `.kg-header-card-button` from the accent-card prose link color override so buttons keep
  `--color-btn-text`.
- Added offline fallback message recovery and 25s timeout handling in `members-forms.js`.
- Made `scripts/build.mjs` ZIP output deterministic across nested directories (`SOURCE_DATE_EPOCH`,
  UTC, recursive ASCII sorting) and hardened installer destination checks; made
  `scripts/contrast.mjs` prototype-safe and added `--color-surface-elevated` coverage.

### Security
- Hardened `swup-controller.js` for strict `script-src 'self'` (same-origin external scripts only,
  no inline script re-execution), bypassed `/content/(files|images|media)/`, preserved
  `nonce`/`integrity` on Ghost card re-init, made `shouldIgnoreVisit` fail-closed (adding
  `/members/`, `/.ghost/`, `/.well-known/`, `/unsubscribe/`, `/r/`, `/p/`), stripped non-page query
  params in `trackPageView`, and cancelled stale announcer `rAF`s with `aria-busy`.
- Hardened `members-forms.js` against DOM clobbering with `aria-invalid`/`aria-describedby` state,
  and scoped `post-parser.js` end-mark cloning to `<template id="cisma-end-mark">` with
  overflow-only `tabindex="0"`.

## [1.4.0] — 2026-12-31

### Added
- `flake.nix` (`packages.<system>.default` for `x86_64-linux`, `aarch64-linux`, `aarch64-darwin`)
  building the unpacked Ghost theme directory offline with `CISMA_BUILD_SHA` from `self.rev` and
  `overrideAttrs` support for brand extension partials.
- Declared brand extension points (`theme/partials/site/logo.hbs` defaulting to `@site.logo` or
  `{{@site.title}}`, and `theme/partials/post/end-mark.hbs` defaulting to `"∗"` via
  `<template id="cisma-end-mark">`), documented in `DESIGN.md`.
- `LICENSE` (MIT), `THIRD_PARTY_NOTICES.md` (SIL OFL-1.1 for bundled fonts and MIT notices for
  bundled Swup packages), `SECURITY.md`, `CHANGELOG.md`, and `routes.example.yaml`.
- `CISMA_BUILD_SHA` build-stamp override (with optional `-dirty` suffix) taking precedence over
  `GITHUB_SHA`, and shared `copyThemeFiles()` packaging helper shipping `LICENSE` and
  `THIRD_PARTY_NOTICES.md` in `dist/cisma.zip` and unpacked installs.
- Manifest metadata (`license`, `repository`, `homepage`, `bugs`) in root and theme `package.json`.

### Changed
- Prepared standalone public repository layout: moved site-specific routing files, brand assets,
  screenshots, and local-Ghost E2E harness out of the theme repository while keeping unit,
  contrast, `gscan`, and synthetic browser component tests in CI.
- Replaced direct Ghost Admin API uploads (`deploy.yml` / `TryGhost/action-deploy-theme`) with
  `release.yml`, publishing SHA-256-verified `cisma.zip` releases with zero external deploy secrets.
- Neutralized unit and component test fixtures to use generic fictional names.
- Sanitized public documentation (`README.md`, `DESIGN.md`, `docs/MODES.md`, `docs/ROADMAP.md`)
  for standalone use and switched clone instructions to HTTPS.

### Security
- Blocked `blob:` URLs and tab-stripped redirects in `swup-controller.js`.
- Restricted `rerunScripts` and Ghost card script re-initialization to same-origin sources.
- Guarded `home/band.hbs` slugs against NQL metacharacters before `{{#get "posts"}}`.
- Allowlisted `data-members-autoredirect` to `true`/`false` only in `members-forms.js`.
- Switched overlay registry in `overlay.js` to `Map` to prevent prototype-key collisions.
- Hardened Mastodon link validation, CI/CD workflow timeouts and retention limits, and strict
  SHA-256 package verification.
- Replaced `innerHTML`/embedded SVG end-mark insertion in `post-parser.js` with `<template>` cloning.

## [1.3.0] — 2026-12-29

### Added
- Fediverse Phase 1 discovery seams (SSR-only `rel="me noopener"` Mastodon links for
  `@site.mastodon` and `author.mastodon`, plus `<meta name="fediverse:creator">` via `#fediverse-*`
  internal tags).
- Zero-dependency routing validator (`npm run test:routing`) verifying routes, templates, redirect
  targets, and absence of chains or loops.
- First-party, cookie-free GoatCounter integration (`/count.js` → `/count`) with Swup `page:view`
  tracking and automatic suppression on `localhost`/`127.0.0.1`.
- Release SHA-256 checksum assets for `cisma.zip`, `routes.yaml`, and `redirects.yaml`.
- Shared synthetic component renderer (`tests/component/render.js`) and expanded unit tests.

### Changed
- Extracted `site/theme-default.hbs`, `page/body.hbs`, `media/preload.hbs`, and
  `post/related-fetch.hbs`; consolidated repeated markup with inline partials.
- Unified footnote popovers onto `overlay.js` (`registerOverlay()`), fixing focus races and
  `Tab`/`Shift+Tab` dismissal.
- Realigned CSS layer boundaries and deduplicated shared buttons, labels, overlay shells, avatars,
  and `.visually-hidden`.
- Standardized English comments and synced project documentation.

### Fixed
- Added `{{#is "page"}}` guard to `custom-masthead.hbs`, removed duplicate `fetchpriority="high"`
  on author pages, fixed `CI=false`/`CI=0` build detection, restored newsletter proxy error text
  after relayed errors, validated calendar round-trips in ABNT citation dates, skipped header scroll
  `rAF` work in reading mode, and fixed author bio avatar cropping.

## [1.2.0] — 2026-12-29

### Added
- Popover-only interactive bidirectional footnotes, editorial `@media print` stylesheet, centered
  post footer with secondary tag chips and ABNT NBR 6023 citation copy button, and Ghost SSR
  `"Leia também"` related posts.
- Reading Panel `"Largura"` (`width`) control with migration from legacy `margins` cookies.
- Plain-text RSS links in the Footer and Drawer, selectable `custom-masthead.hbs` template, and
  automated Playwright + axe-core WCAG 2.2 AA scans in Light and Dark themes.
- LCP image preloads (`{{{block "preload"}}}`), `loading="eager"`/`fetchpriority="high"` hero cues,
  and `decoding="async"` on off-screen images.

### Changed
- Localized remaining JS/CSS strings across `pt-BR`, `pt`, and `en`; standardized codebase comments
  and tests in English.
- Added `"type": "module"` to `theme/package.json` and pinned Node version via `.nvmrc`.
- Scoped `.card__label` visibility out of homepage Bands and fixed Section pages.

### Security
- Hardened CI/CD SHA-256 checksum checks, exact origin comparisons, and `Object.hasOwn` guards;
  failed `buildStamp()` loudly in CI when commit SHA cannot be resolved; wrapped tables in focusable
  `.table-scroll` regions and improved WCAG 2.2 AA control/live-region accessibility.

## [1.1.0] — 2026-12-23

### Added
- Branded `error-404.hbs` and standalone `error.hbs` templates, native Ghost 6 i18n
  (`theme/locales/{pt-BR,pt,en}.json`), and optional SSR `#fonte-*` translation credits.
- Three-layer test pyramid: `node:test` unit suite, synthetic Playwright component suite, and E2E
  coverage across all 19 `config.custom` settings.
- Architecture Decision Record (`docs/adr/0001-explicit-partial-seams.md`) for explicit partial seams.

### Changed
- Moved `built/main.js` ahead of `{{ghost_head}}` for reliable cold-load header behavior and
  unified overlay state management (`overlay.js`), preferences (`prefs-core.js`), and build pipeline
  (`buildTheme()` with Latin-only font subsetting and 3 font preloads).
- Standardized English codebase naming, `GLOSSARY.md`, `home.hbs`/`index.hbs`/`archive.hbs`, and
  19 English `config.custom` keys.

### Security
- Replaced `innerHTML` footnote parsing with a `TreeWalker` (eliminating DOM mXSS and preserving
  Koenig listeners) and hardened newsletter proxy submissions against PII leaks.

## [1.0.0] — 2026-12-18

### Added
- Initial editorial Ghost 6 release: self-hosted typography (Libre Caslon Display, Source Serif 4,
  Libre Franklin, JetBrains Mono), morphing Masthead/Compact Bar Header, Drawer, Reading Panel,
  Swup reload-free navigation, Light and Dark themes, and 19 Admin `config.custom` settings.
- Homepage Opening (`Full screen` / `Classic`, `Fill` / `Full image`, `Latest` / `Featured`) and
  five non-repeating Section Bands (`Lead with list`, `Three with image`, `Titles only`).
- Translation attribution via `#original-*` tags, AA contrast checker, atomic esbuild pipeline,
  `gscan` validation, and automated CI/release workflows.
