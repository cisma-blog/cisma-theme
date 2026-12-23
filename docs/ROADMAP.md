# Roadmap - Cisma Theme

## Version History

### v1.1.0 (Architecture, Accessibility, Security, i18n & Performance)
*   **Cold-load & Swup reliability:** `built/main.js` moved ahead of `{{ghost_head}}` so the **Masthead** scroll animation never stalls behind jsDelivr scripts; `Swup` respects Back/Forward scroll restoration, Safari 15 compatibility, and allowlisted `html[data-header]` sync (`htmlAttributesPlugin`).
*   **Security & JS hardening:** replaced `innerHTML` footnote parsing with a `TreeWalker` (eliminating DOM mXSS and preserving Koenig card listeners); hardened newsletter proxy submission (Safari 15 `requestSubmit` fallback, zero `?email=` PII leak when Portal is blocked, mid-flight Swup cleanup); hardened CI/CD (`deploy.yml` `main` guards, SHA-256 verification, SemVer gate, Dependabot cooldown).
*   **WCAG 2.1 AA Accessibility & Koenig Dark Mode:** `#swup` focus + `#route-announcer` live region on soft navigation; fixed forward-Tab order and `aria-disabled` in the **Reading Panel**; 3:1 control-border contrast (`--color-border-control`) across all 36 verified contrast pairs; `{{ghost_head}}` ordered ahead of `screen.css` with scoped `.article-content` prose rules and full Koenig dark mode; responsive clamps for short laptops (`1280×600`, `1366×620`), `320px` mobile, and tablet viewports; `100cqi` overflow elimination.
*   **English Onomastics & Ghost 6 Template Hierarchy:** full English codebase, `GLOSSARY.md`, `theme/home.hbs` + `theme/index.hbs`, `{{#block}}`/`{{#contentFor}}`, `theme/archive.hbs`, semantic `theme/partials/{site,home,post,feed,section,icons}/`, deep `post/author-avatar.hbs`, 19 English `config.custom` keys, and [ADR 0001](./adr/0001-explicit-partial-seams.md) documenting the empirically verified Ghost 6.84.0 concurrency seam.
*   **Deep JS & Build Architecture:** unified `overlay.js` (with Drawer scroll-lock and full-body `inert`), 2-export `prefs-core.js` seam (`applyPrefs` + `createPrefs`), shrunk `home/opening.hbs` (7 → 1–2 params) with empty states across templates, deep `buildTheme()` pipeline (`compile → swapInto → writeFontPreload`, explicit allowlist `-qrX` zip, ~59% zip font diet → 618 KB, 3 above-the-fold font preloads).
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

## Next Steps (Strategic Backlog)

### 1. Smarter Related Posts
*   **Goal:** Improve relevance of `"Mais em ..."` / related recommendations.
*   **Strategy:** Evaluate scoring tag overlap via Ghost's Content API on the client when static `primary_tag` ordering is insufficient.

### 2. Ghost Portal Styling
*   **Goal:** Align Ghost Portal modals visually with the Cisma design system.

---
*Updated: December 2026*
