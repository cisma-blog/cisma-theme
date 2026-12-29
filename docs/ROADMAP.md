# Roadmap — Cisma Theme

## Release Overview

| Track | Status | Focus |
|---|---|---|
| **v1.0.0** | Shipped | Initial editorial release (typography, morphing Masthead, Sections, Reading Panel, Swup, 19 Admin settings) |
| **v1.1.0** | Shipped | Architecture deepening, WCAG 2.1 AA, Security/mXSS hardening, English onomastics, Error templates, Ghost 6 i18n, 3-layer test pyramid |
| **v1.2.0** | Shipped (`release/1.2`, PR #3) | Hardening & supply-chain integrity, WCAG 2.2 AA, editorial upgrades (popover-only interactive footnotes, print CSS, post footer with ABNT citation, `"Leia também"` cross-section & closest-period related posts, scoped `.card__label`, RSS links, Reading Panel `"Largura"`), LCP/image optimization, full i18n & 100% English codebase, automated Playwright + axe-core QA gate |
| **v2.0.0** | Planned (Major) | Breaking cleanups (English URLs w/ `301`s, multi-site portability, legacy fallbacks removed, semantic CSS seam), Web Platform modernization (`<dialog>`, native `popover="auto"`, CSS `view-timeline`), Native Search, themed/self-hosted Portal alignment |
| **Future Research / Backlog** | Unscheduled | Unified Cisma + Fediverse SSO (`id.cisma.blog` + `social.cisma.blog` + `cisma-sso-bridge`) — kept out of `v1.x`/`v2.0.0` pending deeper research, moderation/LGPD assessment, and architectural design |

> **Release policy:** Only `minor` (`1.x.0`) and `major` (`x.0.0`) versions are published as releases on `main`. Patch-level milestones (`1.2.1`, `1.2.2`, …) accumulate as verified commits on the active release branch (`release/1.3`, `release/1.4`, `release/2.0`) and ship together in the next minor or major release.

---

## Upcoming Releases

### v1.4.0 — Post-Cutover Cleanup, SSR Editorial Depth, Fediverse Phase 2 & Pre-Public Audit (Minor)

Internal milestones on `release/1.4` (backwards-compatible):

#### `1.3.1` — Post-Cutover Deploy Cleanup (`T4`, Infra stage 11)

*   Add `{{{block "head_extra"}}}` slot in `theme/default.hbs` (preserving `theme-contract.test.mjs` `<head>` ordering) for SSR translation JSON-LD (`translator`, original `author`, `isBasedOn`) and optional Highwire/Google Scholar `citation_*` meta tags.
*   Define and style the 100% SSR `<aside class="article-provenance">` contract in `cisma-theme` (full publication attribution: journal name, clickable original URL, original date, reprint/permission clause — without overloading `canonical_url` so Portuguese translations keep full SEO indexing) alongside reusable `#original-*` and `#fonte-<publication>` tags.
*   Designed to pair directly with two server/CLI capabilities (no Ghost Snippets required):
*   Keep `moveSourceCredit()` active as a client fallback until legacy migration completes in `v2.0.0`.

#### `1.3.3` — Long-Form Essay Table of Contents (TOC)
*   Collapsible/sticky TOC automatically enabled on essays with 3+ headings (or opt-in `#sumario` internal tag) with active-section tracking and WCAG 2.2 AA keyboard support.

#### `1.3.4` — Thematic Dossiers & Authors Directory
*   Dedicated dossier layout (`tag` template variant with editorial introduction and numbered essay index) and an `/autores/` directory page.

*   Add an optional outbound `"Follow / Discuss on Fediverse"` editorial link seam (plain `<a>`, zero third-party JS/CDN embeds) and optional author Mastodon attribution in the post author box.
*   Optimize `Ghost Admin settings` (3.5 MB → ~0.7–1.4 MB), optionally split `tests/e2e/home.spec.js` (735 lines), and re-run [ADR 0001](./adr/0001-explicit-partial-seams.md) concurrency check on the latest Ghost 6.x release.

#### `1.3.6` — Pre-Publication Security & Organization Review (`T5`, Infra after stage 7, ADR 0012)
    *   Full git-history secret scan;
    *   Full dependency & supply-chain audit;
    *   Automated red-team template security tests against local Ghost;

---

### v2.0.0 — Breaking Cleanups, Modern Web Platform & Native Search/Portal (Major)

Internal milestones on `release/2.0` (coordinated breaking changes):

#### `1.4.1` — English Default URLs (`301` Redirects) & Multi-Site Portability
*   Standardize Ghost routes to English (`/tag/{slug}/`, `/author/{slug}/`, `/archive/` or `/posts/`, `/about/`) matching Ghost core's fixed `/page/` and `/rss/` segments, paired with permanent `301` redirects in `redirects.yaml` from `/categoria/`, `/autor/`, `/textos/`, and `/sobre/` (validated by `T2` Redirect CI).
*   Use `config.custom` slot #20 for archive path parameterization and decouple section identity from hardcoded slugs in `theme/partials/section/if-section.hbs`.
*   Evaluate replacing `custom-masthead.hbs` with `page-about.hbs` (removing Masthead from Post/Page pickers) and revisit [ADR 0001](./adr/0001-explicit-partial-seams.md).

#### `1.4.2` — Breaking Code Cleanups & Semantic CSS Seam
*   Replace cross-layer selector lists in `base/typography.css` with explicit semantic classes (`.ui-label`, `.ui-btn`, `.section-head`, `.page-header`, `.author-avatar`, ~−30 to −60 additional CSS lines) so `base/` has zero dependencies on component/layout selectors.

#### `1.4.3` — Web Platform Modernization (Browser Floor → Chrome 137 / Firefox 144 / Safari 26+)
*   Migrate `#drawer` → native `<dialog>` (`showModal()`), `#reading-panel` and `#footnote-popover` → native `popover="auto"` with `showPopover({ source })` (**~−195 to −235 lines JS**).
*   Replace `progress.js` with CSS `view-timeline` + `timeline-scope` (**−51 lines JS**, **−3 lines `main.js`**); evaluate CSS scroll-driven `--p` for `header.js`.

#### `1.4.4` — Native Cisma Search
*   Replace the Sodo-Search iframe with a native Content API search modal matching Cisma's typography (Caslon, Source Serif, Franklin), Light/Dark tokens, `/` keyboard shortcut, and Swup navigation.

#### `1.4.5` — Themed Portal & Direct Newsletter Flow
*   Evaluate replacing `members-forms.js` Portal DOM proxying with direct magic-link `fetch` (~−65 lines JS).

---

### Future Research / Backlog (Unscheduled)

*   **Unified Cisma + Fediverse SSO (`social.cisma.blog` + `id.cisma.blog` + `cisma-sso-bridge`):** Allowing a single Cisma credential to sign into both Ghost (`cisma.blog`) and a dedicated Fediverse instance (`LOCAL_DOMAIN = WEB_DOMAIN = social.cisma.blog`, zero WebFinger conflict with Ghost ActivityPub). Kept explicitly in research/backlog pending deeper evaluation of server footprint (`GoToSocial` vs full `Mastodon`), IdP UX (`Pocket ID` vs `Authentik`), registration policy (invite/members vs open), lack of OIDC Backchannel Single Logout in Ghost and Mastodon, and community moderation/LGPD obligations.

---

## Version History

### v1.3.0 (Deep Refactoring, Modularity, Fediverse Phase 1 & Infra Stage 7 Contract)
*   **Correctness, edge-case & performance bugfixes (`1.2.1`):** extracted `theme/partials/site/theme-default.hbs` for `default.hbs`/`error.hbs` fallback parity (`light`); added `{{#is "page"}}` guard to `theme/custom-masthead.hbs`; removed dual `fetchpriority="high"` on `/autor/{slug}/`; fixed `realpath -m` parity in `scripts/local/ghost.sh`, `CI=false`/`CI=0` detection in `scripts/build.mjs`, and CLI override validation in `scripts/contrast.mjs`; restored `proxyErr.textContent` in `members-forms.js`, added calendar round-trip validation and double-copy re-announcement in `citation.js`, skipped scroll `rAF`/inline `--p` writes in `reading` mode (`header.js`), added `object-position: var(--image-focus)` in `author-bio.css`, added `:hover` feedback to footnote popover links, and removed dead code.
*   **Handlebars componentization & DRY (`1.2.2`):** extracted `page/body.hbs`, `media/preload.hbs`, and `post/related-fetch.hbs`; collapsed repeated markup via `{{#*inline}}` partials in `feed/post-feed.hbs`, `home/opening.hbs`, and `site/reading-tools.hbs`; cleaned up `icons/{moon,sun}.hbs`, `feed/card.hbs`, and `post.hbs`; kept `section/if-section.hbs` strictly newline-free.
*   **JS overlay unification & minimalism (`1.2.3`):** exposed `registerOverlay()` on `overlay.js` and migrated `footnotes-ui.js` onto it (removing `closeFootnotePopover` from `main.js`), unifying mutual exclusion, fixing the double-`Escape` focus race, adding `Tab`/`Shift+Tab` focus return (ignoring `Ctrl`/`Meta`/`Alt` modifier-Tab chords), and switching popover `resize` repositioning to `{ passive: true }` + `requestAnimationFrame`; deduplicated hidden-input cloning (`appendHidden`) in `members-forms.js` and removed deprecated `mq.addListener` in `prefs-ui.js`.
*   **CSS layer alignment & deduplication (`1.2.4`):** realigned layer boundaries without changing HTML classes or visual output (`post-feed.css`, `base/print.css`, merged `logo.css` into `base/layout.css`, extracted `controls.css`), introduced `--color-surface-elevated`, and consolidated shared buttons/chips, uppercase UI labels, floating overlay shells, section headers, circular avatars, and `.visually-hidden`.
*   **Test architecture & pure unit seams (`1.2.6`):** extracted shared synthetic renderer `tests/component/render.js` (defaulting `renderErrorHtml` `siteUrl` to slashless `'https://cisma.test'`, declaring `handlebars` devDependency), consolidated E2E helpers in `tests/e2e/helpers.js` (anchoring `\/comment-counts` in `EXTERNAL_NOISE`), exported pure functions for `node:test`, added `theme-contract.test.mjs` hex sync guard, and closed `en` locale, preload, and `build.test.mjs` coverage gaps.
*   **Fediverse Phase 1 (`1.2.7`):** SSR `rel="me noopener"` Mastodon links for `@site.mastodon` (`footer.hbs`, `drawer.hbs`) and `author.mastodon` (`author.hbs`, `https://`-guarded) plus `<meta name="fediverse:creator">` via `#fediverse-*` internal tags emitted through `{{{block "head_meta"}}}` in `default.hbs` (zero client JS, zero third-party requests, `config.custom` slot #20 preserved), verified across unit, component, and live Ghost 6 E2E tests.
*   **Verified release metrics (`release/1.3`):** **67** unit tests passing (`0` failed, `0` warnings), **`test:routing` clean** (`1` route, `1` collection, `2` taxonomies, `3` redirects), **36** contrast pairs (`18` light + `18` dark), **44** component tests passing, **402** live E2E tests passing (`95` viewport/project-gated skips, `0` failed), **0** axe-core WCAG 2.2 AA violations, **`dist/cisma.zip` 635 KB** (`650,087 bytes`, `gscan --v6` and `gscan --zip --v6` clean), and **0** production advisories (`npm audit --omit=dev`).

### v1.2.0 (Hardening, WCAG 2.2 AA, Editorial Upgrades, Full i18n, LCP & QA Automation)
*   **Security, CI & supply-chain hardening:** hardened `scripts/local/setup.sh` (`--ignore-scripts`, lockfile sync, `chmod 0o600` config, `realpath -m`), CI/CD (`npx --no-install playwright`, SHA-256 checksum immediately after packaging, flat `cisma.zip.sha256`, CI→deploy→release SHA-256 verification), moved client-shipped packages to `dependencies`, pinned `.nvmrc`, failed `buildStamp()` loudly in CI, enforced exact `new URL(url).origin` checks, and guarded `STEPS[kind]` with `Object.hasOwn`.
*   **WCAG 2.2 AA & theming polish:** native `<table>` semantics wrapped in focusable `.table-scroll` regions plus focusable overflowing `<pre>` blocks; `#reading-panel` internal scroll containment for landscape/400% zoom; mounted newsletter live regions with `aria-busy` and clickable `<label>`; `scroll-padding-bottom`, 40 px tag targets, `min-width: 0` list bodies, `touch-action: manipulation`, `aria-hidden` initials, `.skip-link:focus`, `<meta name="theme-color">` synced with Light/Dark, and `data-theme-default` on standalone `error.hbs`.
*   **Full i18n, English codebase & CSS dedupe:** localized remaining JS/CSS strings (`header.js`, `post-parser.js`, `:lang()` generated content) across `pt-BR`/`pt`/`en`; translated comments/tests to 100% English (`POST_NO_SECTION`), deduplicated CSS, added `tabular-nums`, semantic `<h2>` headings, `custom-masthead.hbs`, `redirects.yaml` copy in `setup.sh`, and `npm run local:status`.
*   **LCP & image optimization:** `eager=@first` on feed cards, `decoding="async"` on lazy images, and `<link rel="preload" as="image" imagesrcset="..." imagesizes="...">` for homepage/post hero images.
*   **Editorial reading & UX refinements:** keyboard/touch-accessible popover-only interactive footnotes (wide-screen sidenotes removed so bottom footnotes remain authoritative), editorial `@media print` stylesheet (dark-on-light outlined buttons/accent header cards, hidden signup cards, `11pt/1.5` prose, zeroed `--transition-*` tokens, printed prose URLs excluding Koenig cards/image links, and hidden chrome/controls), post footer with hairline separator, centered thin-bordered secondary tag chips with soft-surface hover, author box with `"Mais de {name} →"` link, and centered ABNT NBR 6023 citation copy control, paginated section, tag, archive, and author headers with uppercase `tabular-nums` `"Page X of Y"` eyebrow above clean `<h1>` (folded into `.author-label` on author pages), scoped `.card__label` visibility (hidden in homepage **Bands** and fixed **Section** pages; visible in **Opening**/`"Mais recentes"`, **Archive**, author pages, secondary tag pages, and `"Leia também"`), plain-text `"RSS"` links in institutional Footer + Drawer, Reading Panel `"Aa"` `"Largura"` (`width` key with inverted scale: larger = wider column, migrating legacy `margins` cookies), and Ghost SSR `"Leia também"` related posts (`partials/post/related.hbs`, `related-query.hbs`, `related-collect.hbs`, `related-render.hbs`, clean title-only header) cascading closest-period same-section secondary tags → closest-period cross-section secondary tags → closest-period same-section fallback (zero client API keys, zero CLS, zero duplicates).
*   **Automated QA gate & verified release metrics:** global Playwright `test.extend` error fixture, deterministic waits, `@axe-core/playwright` WCAG 2.2 AA scans in Light and Dark themes, `.skip-link`, `error.hbs`, and all 5 `feed_layout` SSR modes. Verified on `release/1.2`: **40** unit tests passing (`0` warnings), **36** contrast pairs (`18` light + `18` dark), **33** component tests passing, **399** live E2E tests passing (`95` viewport/project-gated skips, `0` failed), **0** axe-core WCAG 2.2 AA violations, **`dist/cisma.zip` 631 KB** (`646,541 bytes`, `gscan --zip --v6` clean), and **0** production advisories (`npm audit --omit=dev`).

### v1.1.0 (Architecture, Accessibility, Security, i18n & Performance)
*   **Cold-load & Swup reliability:** `built/main.js` moved ahead of `{{ghost_head}}` so the **Masthead** scroll animation never stalls behind jsDelivr scripts; `Swup` respects Back/Forward scroll restoration, Safari 15 compatibility, and allowlisted `html[data-header]` sync (`htmlAttributesPlugin`).
*   **Security & JS hardening:** replaced `innerHTML` footnote parsing with a `TreeWalker` (eliminating DOM mXSS and preserving Koenig card listeners); hardened newsletter proxy submission (Safari 15 `requestSubmit` fallback, zero `?email=` PII leak when Portal is blocked, mid-flight Swup cleanup); hardened CI/CD (`deploy.yml` `main` guards, SHA-256 verification, SemVer gate, Dependabot cooldown).
*   **WCAG 2.1 AA Accessibility & Koenig Dark Mode:** `#swup` focus + `#route-announcer` live region on soft navigation; fixed forward-Tab order and `aria-disabled` in the **Reading Panel**; 3:1 control-border contrast (`--color-border-control`) across all 36 verified contrast pairs; `{{ghost_head}}` ordered ahead of `screen.css` with scoped `.article-content` prose rules and full Koenig dark mode; responsive clamps for short laptops (`1280×600`, `1366×620`), `320px` mobile, and tablet viewports; `100cqi` overflow elimination.
*   **English Onomastics & Ghost 6 Template Hierarchy:** full English codebase, `GLOSSARY.md`, `theme/home.hbs` + `theme/index.hbs`, `{{#block}}`/`{{#contentFor}}`, `theme/archive.hbs`, semantic `theme/partials/{site,home,post,feed,section,icons}/`, deep `post/author-avatar.hbs`, 19 English `config.custom` keys, and [ADR 0001](./adr/0001-explicit-partial-seams.md) documenting the empirically verified Ghost 6.84.0 concurrency seam.
*   **Deep JS & Build Architecture:** unified `overlay.js` (with Drawer scroll-lock and full-body `inert`), 2-export `prefs-core.js` seam (`applyPrefs` + `createPrefs`), shrunk `home/opening.hbs` (7 → 1–2 params) with empty states across templates, deep `buildTheme()` pipeline (`compile → swapInto → writeFontPreload`, explicit allowlist `-qrX` zip, ~59% zip font diet → 623 KB, 3 above-the-fold font preloads).
*   **Error Templates & Native Ghost 6 i18n:** branded `theme/error-404.hbs` and standalone `theme/error.hbs`; native `theme/locales/{pt-BR,pt,en}.json` with `{{t "..."}}` across all templates and static key-parity testing.

### v1.0.0 (Initial Release)
*   **Brand:** inline fractured-`c` SVG logo in the **Header** and footer, full asset kit in `Ghost Admin settings` (favicon, app icons, `apple-touch-icon`); post end mark using the red `c` slice.
*   **Typography:** Libre Caslon Display for titles, Source Serif 4 for body copy, Libre Franklin for UI labels, self-hosted by the theme (no Google Fonts). Metric-adjusted fallback fonts prevent layout shift.
*   **Single Header:** transitions smoothly from **Masthead** (large logo, tagline, and date) to **Compact Bar** on scroll using only `transform` and `opacity`; **Section** strip highlights the active **Section**.
*   **Drawer (`☰`):** **Sections**, About, and Light | Dark theme toggle with enter/exit transitions, `Escape` support, and focus restoration.
*   **Sections:** Brasil, Mundo, Esquerda, Teoria e história, Cultura—always the post's primary tag; tags routed to `/categoria/<slug>/` (`routes.yaml`), legacy paths redirected (`redirects.yaml`); chronological **Archive** at `/textos/`. **Section** pages open with a full-width lead post above the feed.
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
*Updated: December 2026*
