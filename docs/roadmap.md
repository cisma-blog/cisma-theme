# Roadmap — Cisma Theme

## Release Overview

| Track | Status | Focus |
|---|---|---|
| **v1.0.0** | Shipped | Initial editorial release (typography, morphing Masthead, Sections, Reading Panel, Swup, 19 Admin settings) |
| **v1.1.0** | Shipped | Architecture deepening, WCAG 2.1 AA, Security/mXSS hardening, English onomastics, Error templates, Ghost 6 i18n, 3-layer test pyramid |
| **v1.2.0** | Shipped (`release/1.2`, PR #3) | Hardening & supply-chain integrity, WCAG 2.2 AA, editorial upgrades (popover-only interactive footnotes, print CSS, post footer with ABNT citation, `"Leia também"` cross-section & closest-period related posts, scoped `.card__label`, RSS links, Reading Panel `"Largura"`), LCP/image optimization, full i18n & 100% English codebase, automated Playwright + axe-core QA gate |
| **v1.3.0** | Shipped (`release/1.3`, PR #5) | Deep refactoring & bugfixes, Handlebars componentization, JS overlay unification & diet, CSS layer SoC & deduplication, comment & doc quality pass, test architecture & pure unit seams, Fediverse Phase 1 (SSR discovery & attribution), routing validator, release SHA-256 checksums, and first-party GoatCounter integration |
| **v1.4.0** | Shipped | Standalone public theme release: `flake.nix` packaging, generic brand extension points (`site/logo.hbs`, `post/end-mark.hbs`), security hardenings, MIT/OFL-1.1 licensing & governance (`SECURITY.md`, `CHANGELOG.md`, `routes.example.yaml`), `CISMA_BUILD_SHA` build stamp, and neutral test fixtures |
| **v1.5.0** | Shipped (`release/1.5`) | SSR-first editorial depth (translation JSON-LD/Highwire metadata & `<aside class="article-provenance">`), shared template guards, JS/CSS/security/WCAG 2.2 AA & `forced-colors` hardening, deterministic builds & SLSA provenance, and unified test harness |
| **v1.6.0** | Planned (Minor) | Fediverse Phase 2: Ghost 6 ActivityPub publication federation & optional editorial follow/discuss link seam |
| **v2.0.0** | Planned (Major) | Breaking cleanups (English URLs w/ `301`s, multi-site portability, legacy fallbacks removed, semantic CSS seam), Web Platform modernization (`<dialog>`, native `popover="auto"`, CSS `view-timeline`), Native Search, themed/self-hosted Portal alignment |

> **Release policy:** Only `minor` (`1.x.0`) and `major` (`x.0.0`) versions are published as releases on `main`. Patch-level milestones (`1.5.1`, `1.5.2`, …) accumulate as verified commits on the active release branch (`release/1.6`, `release/2.0`) and ship together in the next minor or major release.

---

## Upcoming Releases

### v1.6.0 — Fediverse Phase 2: Publication Federation (Minor)

Backwards-compatible milestones on `release/1.6`:

*   **Fediverse Phase 2: Publication Federation:** pair with Ghost 6 ActivityPub (`/.ghost/activitypub/` and `.well-known/*`) for publication-level federation, add an optional outbound `"Follow / Discuss on Fediverse"` editorial link seam (plain `<a>`, zero third-party JS/CDN embeds; `author.mastodon` in `.author-box` is already implemented in `v1.5.0`), and re-run [ADR 0001](./adr/0001-explicit-partial-seams.md) concurrency check on the latest Ghost 6.x release.

---

### v2.0.0 — Breaking Cleanups, Modern Web Platform & Native Search/Portal (Major)

Internal milestones on `release/2.0` (coordinated breaking changes):

#### `2.0.1` — English Default URLs (`301` Redirects) & Archive Path Parameterization
*   Standardize Ghost routes to English (`/tag/{slug}/`, `/author/{slug}/`, `/archive/` or `/posts/`, `/about/`) matching Ghost core's fixed `/page/` and `/rss/` segments, paired with permanent `301` redirects from `/categoria/`, `/autor/`, `/textos/`, and `/sobre/`.
*   Parameterize the archive link path using available `config.custom` capacity (4 slots remain after moving to 16/20; dynamic `if-section.hbs` and genericized locales shipped in `[Unreleased]`).
*   Evaluate replacing `custom-masthead.hbs` with `page-about.hbs` (removing Masthead from Post/Page pickers) and revisit [ADR 0001](./adr/0001-explicit-partial-seams.md).

#### `2.0.2` — Breaking Code Cleanups & Semantic CSS Seam
*   Remove legacy `moveSourceCredit()` (`post-parser.js`, −30 lines) and `data-translation` (`post.hbs`) once translated posts use `<aside class="article-provenance">`.
*   Remove legacy v0/v1 `cisma_leitura` cookie migrations (`prefs-core.js`, −15 lines, ≥ 1 year after `v1.2.0` deployment).
*   Replace cross-layer selector lists in `base/typography.css` with explicit semantic classes (`.ui-label`, `.ui-btn`, `.section-head`, `.page-header`, `.author-avatar`, ~−30 to −60 additional CSS lines) so `base/` has zero dependencies on component/layout selectors.

#### `2.0.3` — Web Platform Modernization (Browser Floor → Chrome 137 / Firefox 147 (`showPopover({ source })`), Firefox 159 (`view-timeline` / `timeline-scope`) / Safari 26+)
*   Migrate `#drawer` → native `<dialog>` (`showModal()`), `#reading-panel` and `#footnote-popover` → native `popover="auto"` with `showPopover({ source })` (**~−195 to −235 lines JS**).
*   Replace `progress.js` with CSS `view-timeline` + `timeline-scope` (**−51 lines JS**, **−3 lines `main.js`**); evaluate CSS scroll-driven `--p` for `header.js`.

#### `2.0.4` — Native Cisma Search
*   Replace the Sodo-Search iframe with a native Content API search modal matching Cisma's typography (Caslon, Source Serif, Franklin), Light/Dark tokens, `/` keyboard shortcut, and Swup navigation.

#### `2.0.5` — Themed Portal & Direct Newsletter Flow
*   Align Ghost Portal modals visually with the Cisma design system.
*   Evaluate replacing `members-forms.js` Portal DOM proxying with direct magic-link `fetch` (~−65 lines JS).

---

## Version History

### v1.5.0 (SSR Editorial Depth, Hardening, Provenance & Unified QA)
*   **SSR Structured Data & Provenance Contract:** added `{{{block "head_extra"}}}` slot in `theme/default.hbs`, conditional `{{ghost_head exclude="schema"}}` on translations, `post/head-structured-data.hbs` (Highwire `citation_*` tags on all posts + merged JSON-LD `@graph` with `translator`, original `author`, and `isBasedOn` on translations), and `post/provenance.hbs` / `post/provenance-link.hbs` (`<aside class="article-provenance">` for `" | "`/`"|"`-delimited `#fonte-*` tags with legacy `<p class="article-source">` and `moveSourceCredit()` fallback intact).
*   **Template consolidation & Ghost 6 idioms:** added `guard/safe-url.hbs`, `post/if-translation.hbs`, `post/body.hbs` (full post parity for `custom-masthead.hbs`), and `site/analytics.hbs` (host-boundary loopback suppression incl. `[::1]`); dynamic `contrast_text_color @site.accent_color` (`--color-btn-text`), `engines.ghost >= 6.57.1`, `author.mastodon` inside `.author-box`, `tag.hbs` page-1 hero preload, `compact_srcset` on list cards, and `band_index` heading IDs.
*   **JS security hardening & deep modules:** strict `script-src 'self'` handling in `swup-controller.js` (no inline script re-exec, `/content/(files|images|media)/` bypass, `nonce`/`integrity` preservation, fail-closed `shouldIgnoreVisit`, PII-stripped `trackPageView`, `rAF` cancel + `aria-busy`); DOM-clobber-safe `members-forms.js` (25s timeout recovery, `aria-invalid`/`aria-describedby`, offline fallback); scoped `<template id="cisma-end-mark">` and overflow-only `tabindex="0"` in `post-parser.js`; declarative light-dismiss & preserved `inert` in `overlay.js`; masthead-only `header.js` measurement; cached geometry in `progress.js`; strict cookie/stepper guards in `prefs-core.js`; single contextual `#reading-status` live region in `reading-tools.hbs`.
*   **CSS deduplication, WCAG 2.2 AA, `forced-colors` & print:** fixed accent-card button override (`:not(.kg-header-card-button)`), added `@media (forced-colors: active)`, SC 1.4.1 active-link underlines, `320px` URL wrapping, `@media (max-height: 500px)` header reflow, `--z-panel: 130`, and print reset for wide/full images plus provenance URLs.
*   **Supply chain, deterministic packaging & SLSA provenance:** added `.npmrc` (`ignore-scripts=true`), safe installer destination guards and recursive ASCII-sorted `SOURCE_DATE_EPOCH` deterministic ZIPs in `build.mjs`, prototype-safe `contrast.mjs` covering `--color-surface-elevated`, offline `checks.<system>.default` and `devShells.<system>.default` in `flake.nix`, `npm audit --omit=dev --audit-level=high` in `ci.yml`, and `--prerelease` + `actions/attest` SLSA provenance in `release.yml`.
*   **Unified test harness & domain split:** extracted shared `tests/helpers/ghost-hbs.mjs` with cached built assets, split component specs into focused domain files plus `tests/unit/templates.test.mjs`, upgraded `a11y.spec.js` to render real chrome partials and scan home/tag views, and closed edge-case unit/component gaps.

### v1.4.0 (Public Release, Nix Flake, Brand Extension Points & Security Hardening)
*   **Nix Flake packaging:** added `flake.nix` (`packages.<system>.default` for `x86_64-linux`, `aarch64-linux`, `aarch64-darwin`) building the unpacked Ghost theme directory offline with `CISMA_BUILD_SHA` from `self.rev` and `overrideAttrs` support for brand partials.
*   **Brand extension points:** converted `theme/partials/site/logo.hbs` (`@site.logo` or `{{@site.title}}` wordmark) and `theme/partials/post/end-mark.hbs` (`<template id="cisma-end-mark">` cloned via `cloneNode(true)`) into documented override points.
*   **Security hardenings:** blocked `blob:` URLs and tab-stripped redirects in `swup-controller.js`, restricted `rerunScripts` and Ghost card re-initialization to same-origin sources, guarded `home/band.hbs` slugs against NQL metacharacters, allowlisted `data-members-autoredirect`, moved `overlay.js` registry to `Map`, hardened Mastodon/website link guards, and tightened CI/CD timeouts and retention limits.
*   **Licensing, governance & standalone layout:** added `LICENSE` (MIT), `THIRD_PARTY_NOTICES.md` (`OFL-1.1` + bundled Swup MIT notices), `SECURITY.md`, `CHANGELOG.md`, and `routes.example.yaml`; neutralized unit/component fixtures; separated site-specific routing, brand assets, screenshots, and local-Ghost E2E harness out of the public theme repository.

### v1.3.0 (Deep Refactoring, Modularity, Fediverse Phase 1, Routing & Analytics)
*   **Correctness, edge-case & performance bugfixes:** extracted `theme/partials/site/theme-default.hbs` for `default.hbs`/`error.hbs` fallback parity (`light`); added `{{#is "page"}}` guard to `theme/custom-masthead.hbs`; removed dual `fetchpriority="high"` on `/autor/{slug}/`; fixed `CI=false`/`CI=0` detection in `scripts/build.mjs` and CLI override validation in `scripts/contrast.mjs`; restored `proxyErr.textContent` in `members-forms.js`, added calendar round-trip validation and double-copy re-announcement in `citation.js`, skipped scroll `rAF`/inline `--p` writes in `reading` mode (`header.js`), added `object-position: var(--image-focus)` in `author-bio.css`, added `:hover` feedback to footnote popover links, and removed dead code.
*   **Handlebars componentization & DRY:** extracted `page/body.hbs`, `media/preload.hbs`, and `post/related-fetch.hbs`; collapsed repeated markup via `{{#*inline}}` partials in `feed/post-feed.hbs`, `home/opening.hbs`, and `site/reading-tools.hbs`; cleaned up `icons/{moon,sun}.hbs`, `feed/card.hbs`, and `post.hbs`; kept `section/if-section.hbs` strictly newline-free.
*   **JS overlay unification & minimalism:** exposed `registerOverlay()` on `overlay.js` and migrated `footnotes-ui.js` onto it (removing `closeFootnotePopover` from `main.js`), unifying mutual exclusion, fixing the double-`Escape` focus race, adding `Tab`/`Shift+Tab` focus return (ignoring `Ctrl`/`Meta`/`Alt` modifier-Tab chords), and switching popover `resize` repositioning to `{ passive: true }` + `requestAnimationFrame`; deduplicated hidden-input cloning (`appendHidden`) in `members-forms.js` and removed deprecated `mq.addListener` in `prefs-ui.js`.
*   **CSS layer alignment & deduplication:** realigned layer boundaries without changing HTML classes or visual output (`post-feed.css`, `base/print.css`, merged `logo.css` into `base/layout.css`, extracted `controls.css`), introduced `--color-surface-elevated`, and consolidated shared buttons/chips, uppercase UI labels, floating overlay shells, section headers, circular avatars, and `.visually-hidden`.
*   **Comment quality & living docs sync:** standardized descriptive English headers and `/* --- Section --- */` dividers across templates, JS, and CSS; synced `GLOSSARY.md`, `DESIGN.md`, `README.md`, and `docs/MODES.md`.
*   **Test architecture & pure unit seams:** extracted shared synthetic renderer `tests/component/render.js` (defaulting `renderErrorHtml` `siteUrl` to slashless `'https://cisma.test'`, declaring `handlebars` devDependency), exported pure functions for `node:test`, added `theme-contract.test.mjs` hex sync guard, and closed `en` locale, preload, and `build.test.mjs` coverage gaps.
*   **Fediverse Phase 1:** SSR `rel="me noopener"` Mastodon links for `@site.mastodon` (`footer.hbs`, `drawer.hbs`) and `author.mastodon` (`author.hbs`, `https://`-guarded) plus `<meta name="fediverse:creator">` via `#fediverse-*` internal tags emitted through `{{{block "head_meta"}}}` in `default.hbs` (zero client JS, zero third-party requests, `config.custom` slot #20 preserved).
*   **Routing validation, checksums & analytics:** `deploy.yml` attaches `routes.yaml` and `redirects.yaml` alongside `cisma.zip` with published `.sha256` checksums and `sha256sum --strict` verification; added zero-dependency `scripts/validate-routing.mjs` wired into `npm run test:routing`, CI, and `npm test`; added cookie-free first-party GoatCounter (`/count.js` → `/count`) across `default.hbs` and `error.hbs` with Swup `page:view` counting (`pathname + search`, dropping hash), suppressed on `localhost`/`127.0.0.1` without spending `config.custom` slot #20.
*   **Verified release metrics (`v1.3.0`):** **67** unit tests passing (`0` failed, `0` warnings), **`test:routing` clean** (`1` route, `1` collection, `2` taxonomies, `3` redirects), **36** contrast pairs (`18` light + `18` dark), **44** component tests passing, **0** axe-core WCAG 2.2 AA violations, **`dist/cisma.zip` 635 KB** (`650,087 bytes`, `gscan --v6` and `gscan --zip --v6` clean), and **0** production advisories (`npm audit --omit=dev`).

### v1.2.0 (Hardening, WCAG 2.2 AA, Editorial Upgrades, Full i18n, LCP & QA Automation)
*   **Security, CI & supply-chain hardening:** hardened local setup (`--ignore-scripts`, lockfile sync, `chmod 0o600` config), CI/CD (`npx --no-install playwright`, SHA-256 checksum immediately after packaging, flat `cisma.zip.sha256`, CI→deploy→release SHA-256 verification), moved client-shipped packages to `dependencies`, pinned `.nvmrc`, failed `buildStamp()` loudly in CI, enforced exact `new URL(url).origin` checks, and guarded `STEPS[kind]` with `Object.hasOwn`.
*   **WCAG 2.2 AA & theming polish:** native `<table>` semantics wrapped in focusable `.table-scroll` regions plus focusable overflowing `<pre>` blocks; `#reading-panel` internal scroll containment for landscape/400% zoom; mounted newsletter live regions with `aria-busy` and clickable `<label>`; `scroll-padding-bottom`, 40 px tag targets, `min-width: 0` list bodies, `touch-action: manipulation`, `aria-hidden` initials, `.skip-link:focus`, `<meta name="theme-color">` synced with Light/Dark, and `data-theme-default` on standalone `error.hbs`.
*   **Zero-warning hygiene & living docs:** `"type": "module"` in `theme/package.json` eliminating `MODULE_TYPELESS_PACKAGE_JSON` warnings; synced `README.md` and `DESIGN.md`; removed unused `outDir`, fixed `.editorconfig`, and localized byline date format.
*   **Full i18n, English codebase & CSS dedupe:** localized remaining JS/CSS strings (`header.js`, `post-parser.js`, `:lang()` generated content) across `pt-BR`/`pt`/`en`; translated comments/tests to 100% English, deduplicated CSS, added `tabular-nums`, semantic `<h2>` headings, and `custom-masthead.hbs`.
*   **LCP & image optimization:** `eager=@first` on feed cards, `decoding="async"` on lazy images, and `<link rel="preload" as="image" imagesrcset="..." imagesizes="...">` for homepage/post hero images.
*   **Editorial reading & UX refinements:** keyboard/touch-accessible popover-only interactive footnotes, editorial `@media print` stylesheet, post footer with hairline separator, centered thin-bordered secondary tag chips, author box with `"Mais de {name} →"` link, and centered ABNT NBR 6023 citation copy control, paginated archive headers, scoped `.card__label` visibility, plain-text `"RSS"` links in institutional Footer + Drawer, Reading Panel `"Aa"` `"Largura"` (`width` key migrating legacy `margins` cookies), and Ghost SSR `"Leia também"` related posts cascading closest-period same-section secondary tags → cross-section secondary tags → same-section fallback.
*   **Automated QA gate & verified release metrics:** `@axe-core/playwright` WCAG 2.2 AA scans in Light and Dark themes, `.skip-link`, `error.hbs`, and all 5 `feed_layout` SSR modes. Verified on `v1.2.0`: **40** unit tests passing (`0` warnings), **36** contrast pairs (`18` light + `18` dark), **33** component tests passing, **0** axe-core WCAG 2.2 AA violations, **`dist/cisma.zip` 631 KB** (`646,541 bytes`, `gscan --zip --v6` clean), and **0** production advisories (`npm audit --omit=dev`).

### v1.1.0 (Architecture, Accessibility, Security, i18n & Performance)
*   **Cold-load & Swup reliability:** `built/main.js` moved ahead of `{{ghost_head}}` so the **Masthead** scroll animation never stalls behind jsDelivr scripts; `Swup` respects Back/Forward scroll restoration, Safari 15 compatibility, and allowlisted `html[data-header]` sync (`htmlAttributesPlugin`).
*   **Security & JS hardening:** replaced `innerHTML` footnote parsing with a `TreeWalker` (eliminating DOM mXSS and preserving Koenig card listeners); hardened newsletter proxy submission (Safari 15 `requestSubmit` fallback, zero `?email=` PII leak when Portal is blocked, mid-flight Swup cleanup); hardened CI/CD (`deploy.yml` `main` guards, SHA-256 verification, SemVer gate, Dependabot cooldown).
*   **WCAG 2.1 AA Accessibility & Koenig Dark Mode:** `#swup` focus + `#route-announcer` live region on soft navigation; fixed forward-Tab order and `aria-disabled` in the **Reading Panel**; 3:1 control-border contrast (`--color-border-control`) across all 36 verified contrast pairs; `{{ghost_head}}` ordered ahead of `screen.css` with scoped `.article-content` prose rules and full Koenig dark mode; responsive clamps for short laptops, `320px` mobile, and tablet viewports; `100cqi` overflow elimination.
*   **English Onomastics & Ghost 6 Template Hierarchy:** full English codebase, `GLOSSARY.md`, `theme/home.hbs` + `theme/index.hbs`, `{{#block}}`/`{{#contentFor}}`, `theme/archive.hbs`, semantic `theme/partials/{site,home,post,feed,section,icons}/`, deep `post/author-avatar.hbs`, 19 English `config.custom` keys, and [ADR 0001](./adr/0001-explicit-partial-seams.md) documenting the empirically verified Ghost 6.84.0 concurrency seam.
*   **Deep JS & Build Architecture:** unified `overlay.js` (with Drawer scroll-lock and full-body `inert`), 2-export `prefs-core.js` seam (`applyPrefs` + `createPrefs`), shrunk `home/opening.hbs` (7 → 1–2 params) with empty states across templates, deep `buildTheme()` pipeline (`compile → swapInto → writeFontPreload`, explicit allowlist `-qrX` zip, ~59% zip font diet → 623 KB, 3 above-the-fold font preloads).
*   **Error Templates & Native Ghost 6 i18n:** branded `theme/error-404.hbs` and standalone `theme/error.hbs`; native `theme/locales/{pt-BR,pt,en}.json` with `{{t "..."}}` across all templates and static key-parity testing.
*   **Zero-CLS Translations & 3-Layer Test Pyramid:** optional SSR `#fonte-*` translation credit (`0` CLS, keeping legacy fallback), CI-run synthetic Playwright component tests (`npm run test:component`), expanded `node:test` unit suite (`tests/unit/`), zero-third-party privacy check, and Admin E2E suite covering all 19 settings.

### v1.0.0 (Initial Release)
*   **Brand:** inline fractured-`c` SVG logo in the **Header** and footer, favicon, app icons, and `apple-touch-icon`; post end mark using the red `c` slice.
*   **Typography:** Libre Caslon Display for titles, Source Serif 4 for body copy, Libre Franklin for UI labels, self-hosted by the theme (no Google Fonts). Metric-adjusted fallback fonts prevent layout shift.
*   **Single Header:** transitions smoothly from **Masthead** (large logo, tagline, and date) to **Compact Bar** on scroll using only `transform` and `opacity`; **Section** strip highlights the active **Section**.
*   **Drawer (`☰`):** **Sections**, About, and Light | Dark theme toggle with enter/exit transitions, `Escape` support, and focus restoration.
*   **Sections:** Brasil, Mundo, Esquerda, Teoria e história, Cultura—always the post's primary tag; tags routed to `/categoria/<slug>/`, chronological **Archive** at `/textos/`. **Section** pages open with a full-width lead post above the feed.
*   **Homepage modes:** `Full screen` or `Classic` **Opening**, `Fill` or `Full image` fit, `Latest` or `Featured` lead post; five **Section Bands** with Admin-selected layouts (`Lead with list`, `Three with image`, `Titles only`), each fitting within one viewport with zero repeated posts.
*   **Balanced grids** across **Section**, author, and **Archive** pages for any post count.
*   **Post layout:** centered editorial header, image caption credit, drop cap, pull quote, `"∗ ∗ ∗"` divider, bidirectional footnotes, secondary tags, author box, `"Mais em {Section}"`, and newsletter signup.
*   **Translations:** `"Por {original} · Tradução de {translator}"` driven by an internal `#original-*` tag, hoisting the source credit into the article header.
*   **Reading Panel ("Aa"):** ruler-style controls for font scale, margins, and line spacing in `−` / `+` steps, persisted in a first-party cookie (`cisma_leitura`) and applied before first paint.
*   **Themes:** Light and Dark, defaulting to Light; initial theme configurable in Admin, with reader preference taking precedence.
*   **Reload-free navigation (Swup):** single CSS and JS bundles stamped with the commit SHA; open tabs automatically reload after a deploy updates asset hashes.
*   **Accessibility and contrast:** AA contrast across both themes verified by `npm test`; 40 px touch targets; single `<h1>` per page; `prefers-reduced-motion` support; visible focus rings.
*   **Admin:** 19 `config.custom` settings. Only the accent color comes from *Brand*; all other colors are theme tokens. Modes guide in `docs/MODES.md`; design system in `DESIGN.md`.
*   **Quality:** atomic build that fails on any CSS warning; Playwright E2E suite on desktop and mobile; `gscan` in CI; automated deploy on `main` and GitHub Releases per version.

---
*Updated: January 2027*
