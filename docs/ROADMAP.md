# Roadmap — Cisma Theme

## Release Overview

| Track | Status | Focus |
|---|---|---|
| **v1.0.0** | Shipped | Initial editorial release (typography, morphing Masthead, Sections, Reading Panel, Swup, 19 Admin settings) |
| **v1.1.0** | Shipped | Architecture deepening, WCAG 2.1 AA, Security/mXSS hardening, English onomastics, Error templates, Ghost 6 i18n, 3-layer test pyramid |
| **v1.2.0** | Shipped | Hardening & supply-chain integrity, WCAG 2.2 AA, editorial upgrades (popover-only interactive footnotes, print CSS, Option C post footer with ABNT citation, `"Leia também"` cross-section & closest-period related posts, scoped `.card__label`, RSS links, Reading Panel `"Largura"`), LCP/image optimization, full i18n & 100% English codebase, automated Playwright + axe-core QA gate |
| **v2.0.0** | Next (Planned) | Native Search, themed/self-hosted Portal, long-form TOC, Dossiers & Authors Directory, breaking cleanups & multi-site portability |

> **Release policy:** Only `minor` (`1.x.0`) and `major` (`x.0.0`) versions are published as releases. Patch-level fixes, security hardening, and repository hygiene accumulate on the active release branch and ship together in the next release.

---

## Upcoming Releases

### v2.0.0 — Editorial Leaps & Breaking Cleanups (Major)

#### New Editorial Capabilities
*   **Native Cisma Search:** Replace the Sodo-Search iframe with a native Content API search modal matching Cisma's typography (Caslon, Source Serif, Franklin), Light/Dark tokens, `/` keyboard shortcut, and Swup navigation.
*   **Long-Form Essay Table of Contents (TOC):** Collapsible/sticky TOC automatically enabled on essays with 3+ headings (or opt-in `#sumario` internal tag) with active-section tracking.
*   **Thematic Dossiers / Special Issues & Authors Directory:** Dedicated dossier layout (`tag` template variant with editorial introduction and numbered essay index) and an `/autores/` directory page.

#### Breaking Cleanups & Portability
*   **English default URL paths (with `301` redirects):** Standardize Ghost routes to English (`/tag/{slug}/`, `/author/{slug}/`, `/archive/` or `/posts/`, `/about/`) matching Ghost core's fixed `/page/` and `/rss/` segments, paired with permanent `301` redirects in `redirects.yaml` from `/categoria/`, `/autor/`, `/textos/`, and `/sobre/` to preserve SEO and existing backlinks.
*   **Remove legacy translation-credit heuristic:** Once all translated posts migrate to SSR `#fonte-*` internal tags, remove the client-side `moveSourceCredit()` fallback in `post-parser.js`.
*   **Multi-site portability (if desired):** Parametrize the `/textos/` archive path (using `config.custom` slot #20) and decouple section identity from hardcoded slugs in `theme/partials/section/if-section.hbs` so the theme can serve publications with arbitrary sections/routes.
*   **Revisit [ADR 0001](./adr/0001-explicit-partial-seams.md):** Evaluate adopting Ghost's implicit `partials/navigation.hbs` and `partials/pagination.hbs` overrides once Ghost upstream resolves the `express-hbs` concurrent render race.

---

*   Self-host Ghost Portal and Sodo-Search (`portal.url` / `sodoSearch.url`) to eliminate the remaining `cdn.jsdelivr.net` dependency from `{{ghost_head}}`.
*   Deploy HTTP security headers (`Content-Security-Policy`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`, `X-Content-Type-Options`) and immutable `Cache-Control` for hashed `/assets/built/*` bundles.

---

## Version History

### v1.2.0 (Hardening, WCAG 2.2 AA, Editorial Upgrades, Full i18n, LCP & QA Automation)
*   **Security, CI & supply-chain hardening:** hardened `scripts/local/setup.sh` (`--ignore-scripts`, lockfile sync, `chmod 0o600` config, `realpath -m`), CI/CD (`npx --no-install playwright`, SHA-256 checksum immediately after packaging, flat `cisma.zip.sha256`, CI→deploy→release SHA-256 verification), moved client-shipped packages to `dependencies`, pinned `.nvmrc`, failed `buildStamp()` loudly in CI, enforced exact `new URL(url).origin` checks, and guarded `STEPS[kind]` with `Object.hasOwn`.
*   **WCAG 2.2 AA & theming polish:** native `<table>` semantics wrapped in focusable `.table-scroll` regions plus focusable overflowing `<pre>` blocks; `#reading-panel` internal scroll containment for landscape/400% zoom; mounted newsletter live regions with `aria-busy` and clickable `<label>`; `scroll-padding-bottom`, 40 px tag targets, `min-width: 0` list bodies, `touch-action: manipulation`, `aria-hidden` initials, `.skip-link:focus`, `<meta name="theme-color">` synced with Light/Dark, and `data-theme-default` on standalone `error.hbs`.
*   **Full i18n, English codebase & CSS dedupe:** localized remaining JS/CSS strings (`header.js`, `post-parser.js`, `:lang()` generated content) across `pt-BR`/`pt`/`en`; translated comments/tests to 100% English (`POST_NO_SECTION`), deduplicated CSS, added `tabular-nums`, semantic `<h2>` headings, `custom-masthead.hbs`, `redirects.yaml` copy in `setup.sh`, and `npm run local:status`.
*   **LCP & image optimization:** `eager=@first` on feed cards, `decoding="async"` on lazy images, and `<link rel="preload" as="image" imagesrcset="..." imagesizes="...">` for homepage/post hero images.
*   **Editorial reading & UX refinements:** keyboard/touch-accessible popover-only interactive footnotes (wide-screen sidenotes removed so bottom footnotes remain authoritative), editorial `@media print` stylesheet (dark-on-light outlined buttons/accent header cards, hidden signup cards, `11pt/1.5` prose, zeroed `--transition-*` tokens, printed prose URLs excluding Koenig cards/image links, and hidden chrome/controls), Option C post footer (hairline separator → centered thin-bordered secondary tag chips with soft-surface hover → author box with `"Mais de {name} →"` link → hairline rule + centered ABNT NBR 6023 citation copy control), paginated section, tag, archive, and author headers with uppercase `tabular-nums` `"Page X of Y"` eyebrow above clean `<h1>` (folded into `.author-label` on author pages), scoped `.card__label` visibility (hidden in homepage **Bands** and fixed **Section** pages; visible in **Opening**/`"Mais recentes"`, **Archive**, author pages, secondary tag pages, and `"Leia também"`), plain-text `"RSS"` links in institutional Footer + Drawer, Reading Panel `"Aa"` `"Largura"` (`width` key with inverted scale: larger = wider column, migrating legacy `margins` cookies), and Ghost SSR `"Leia também"` related posts (`partials/post/related.hbs`, `related-query.hbs`, `related-collect.hbs`, `related-render.hbs`, clean title-only header) cascading closest-period same-section secondary tags → closest-period cross-section secondary tags → closest-period same-section fallback (zero client API keys, zero CLS, zero duplicates).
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
