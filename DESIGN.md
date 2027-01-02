# DESIGN.md: Cisma Theme Design System

What the theme looks like and why. Usage and setup live in [README.md](README.md); architectural
overview in [docs/architecture.md](docs/architecture.md); canonical domain terminology in
[GLOSSARY.md](GLOSSARY.md); Admin settings in [docs/MODES.md](docs/MODES.md); customizable logo
and end-mark contracts in [Brand Extension Points](#brand-extension-points). The values cited here
live in `theme/assets/css/base/variables.css`, which is the source of truth.

## Direction

The publication's product is its writing. The theme exists to make visitors want to read, with the
calm authority of a serious print magazine and strong editorial typography.

- **References:** *The New Yorker*, *New Left Review*, *piauí*, *Granta*, *Dissent*, *Jacobin*,
  *Spectre*, and *Revista Retomada* (for editorial **Section** structure).
- **Magazine, not blog:** the homepage is an editorial table of contents organized by **Section**;
  each post features a centered editorial header, drop cap, pull quote, ornament divider, and end
  mark.
- **Explicitly rejected:** Playfair Display (cliché), system-font metadata, scroll-snap, auto-hiding
  headers, dossiers, tables of contents (TOC), series, and format labels (essay, note, etc.).
- **Failure modes to avoid:** motion fighting scroll, layout shifts (in the **Header** or during
  font loading), and third-party requests that leak reader IP addresses.

## Tokens

### Colors

Paper, ink, and the fractured-`c` red. Only the **accent color** comes from Ghost Admin
(*Settings → Brand → Accent color*, currently `#864343`), applied to `--color-accent` in
`theme/default.hbs` alongside `--color-btn-text: {{contrast_text_color @site.accent_color}}` so
accent-filled buttons and Koenig accent cards keep readable contrast for any Admin color (while
prose links inside accent-styled `.kg-signup-card` / `.kg-header-card` inherit card text color
via `:not(.kg-header-card-button)`). Everything else comes from Light and Dark theme tokens. All
text/background pairs pass WCAG AA (4.5:1) in both themes, verified by `npm run test:contrast`
(including `--color-surface-elevated` for floating panels and popovers).

| Token | Light | Dark | Usage |
|---|---|---|---|
| `--color-surface` | paper `#faf6f1` | `#171311` | page background |
| `--color-surface-soft` | `#f3ebe0` | `#221c19` | footer, boxes, `"Full image"` **Opening** letterbox |
| `--color-surface-elevated` | `#faf6f1` | `#221c19` | floating panels and popovers |
| `--color-text-main` | ink `#2c2420` | `#ece3d8` | primary text |
| `--color-text-secondary` | `#5e544e` | `#b5a99d` | metadata, captions |
| `--color-accent` | Admin; default `#c03a4a` | `#e36b78` | links, labels, drop cap, end mark, `c` cut |
| `--color-btn-text` | `#ffffff` (or `contrast_text_color`) | `#171311` | text on accent-filled buttons |
| `--color-border` | `#d9cfc2` | `#3b322c` | rules and dividers |
| `--color-border-control` | `#8a7e76` | `#786d65` | interactive control borders (≥ 3:1, SC 1.4.11) |

The default `#c03a4a` is the brand kit red (`#c43c4c`) darkened by the minimum step needed to pass
AA (4.5:1) over `--color-surface-soft` as well. In Dark mode, the accent switches to `--raw-red-light`
(`#e36b78`) and overrides the Admin value by selector specificity.

### Fonts

All fonts come from npm (`@fontsource*`) and are self-hosted by the theme—no external CDNs.

| Role | Font | Token |
|---|---|---|
| Headlines, **Section** names, pull quotes, drop cap | Libre Caslon Display | `--font-display` |
| Body copy | Source Serif 4 (variable `opsz`) | `--font-body` |
| Labels, bylines, buttons, navigation | Libre Franklin (variable) | `--font-ui` |
| Code | JetBrains Mono | `--font-mono` |

Libre Caslon Display, Source Serif 4, and Libre Franklin are preloaded (`theme/partials/font-preload.hbs`) and paired with
metric-adjusted fallback faces (`size-adjust`, `ascent-override`) so text does not shift when web
fonts arrive. Uppercase labels use `--tracking-caps` and `--tracking-label`.

### Space and Measurements

- Spacing: `--space-1` to `--space-16` (`0.25rem` to `4rem`). All values in `rem` so reader browser
  font settings are respected.
- Reading column: `--content-width` (`45rem`, ~70 characters), scaled by the **Reading Panel**
  ("Aa").
- Page column: `--max-width` (`75rem`), shared across content, **Bands**, **Section** pages,
  author pages, and footer; only the homepage **Opening** is wider (`--opening-w`: 88% of viewport
  up to `88rem`, never narrower than the page column), centered on the same axis.
- Side margins: `--gutter` (`1.5rem`; `1rem` on mobile). Touch target: `--touch-target` (`2.5rem` / 40 px).
- Images: always use `aspect-ratio` (`3:2` on cards) and upper-third focal crop
  (`--image-focus: 50% 30%`) to preserve faces and titles.
- On the homepage, display sizes scale fluidly with their container (`cqi` container queries) and
  viewport height (`svh`), bounded by `clamp()` (`--fs-home-*`).

### Header Geometry

| Token | Value (desktop / mobile) | Role |
|---|---|---|
| `--bar-h` | `3.5rem` | **Compact Bar** height |
| `--sections-h` | `2.25rem` / `40px` | **Section** strip (on mobile, the strip itself is the touch target) |
| `--mast-h` | `15rem` / `10.5rem` | **Masthead** above the **Section** strip |
| `--logo-h` | `2.25rem` | Logo height in the **Compact Bar** (`>= 0.5rem` vertical breathing room) |
| `--logo-scale` | `4.15` / `2.35` | Logo scale factor in the **Masthead** (`2.5` on `769px–1024px` tablets) |
| `--logo-drop` | `2rem` / `1.2rem` | Vertical logo offset in the **Masthead** |
| `--travel` | `--mast-h` − `--bar-h` | Scroll distance until the **Header** compacts |
| `--header-height` | `--bar-h` + `--sections-h` | Scroll-margin offset for anchor links and footnotes |

## Components

- **Header** (`partials/site/header.hbs`, `header.css`, `header.js`): a single fixed element outside
  `#swup` that transitions from **Masthead** (homepage, **Sections**, **Archive**, About) to
  **Compact Bar** (posts, author pages, and standard pages—already compact on load). Left: `☰` and
  search; right: `"Entrar"` and `"Inscrever-se"` (or `"Minha conta"` for signed-in members; person
  icon on mobile). In **Masthead** mode, shows the large logo, tagline, and date above the
  **Section** strip sourced from Primary navigation. The active **Section** is highlighted in
  accent red with an underline (`2px`, SC 1.4.1), including on post pages (matched via
  `data-section-url` and `.is-section`). Under `@media (max-height: 500px)` (short viewports /
  400% zoom), the header un-fixes to preserve reading height.
- **Drawer** (`partials/site/drawer.hbs`, `drawer.css`, `overlay.js`): left-side modal panel
  over a dimmed veil with **Sections** in Caslon, Secondary navigation (About + plain-text RSS
  link), and Light | Dark theme toggle (`aria-pressed`). Locks background scroll
  and marks the rest of the page `inert` while open. Closes on `Escape`, backdrop click, and
  navigation; restores focus to the `☰` trigger.
- **Card** (`partials/feed/card.hbs`, `card.css`): `lead`, `image`, `list` (thumbnail), and `title`
  (text-only) variants. Accent-red Franklin **Section** label, Caslon title, italic excerpt, and
  byline with reading time. Hover scales the image `1.02` inside its frame. `list` cards use a
  compact srcset (`300w`/`600w` via `compact_srcset=true` in homepage **Bands**). `.card__label` is
  hidden inside homepage **Bands** (`.band .card__label`) and configured **Section** archive pages
  (`.tag-page--section .card__label`), and remains visible in the **Opening**/`"Mais recentes"`,
  **Archive** (`/textos/`), author pages, secondary tag pages, and `"Leia também"`.
- **Band** (`partials/home/band.hbs`, `band.css`): one homepage strip per **Section** with a
  Caslon heading, `"Ver todos →"`, and a heavy rule; layouts `Lead with list`, `Three with image`,
  and `Titles only` are chosen in Ghost Admin. `band_index` scopes heading IDs (`band-N-<slug>`)
  so repeated Admin slugs cannot collide. Posts shown in the **Opening** are excluded from all
  **Bands** so no post repeats on the homepage.
- **Opening** (`partials/home/opening.hbs`, `home.css`): lead post title is the homepage `<h1>`.
  Always renders in full-screen layout with configurable image fit (`Fill` or `Full image`) and lead
  post selection (`Latest` or `Featured`), documented in [docs/MODES.md](docs/MODES.md).
- **Post** (`post.hbs`, `partials/post/body.hbs`, `partials/post/header.hbs`, `post.css`,
  `post-parser.js`): `post.hbs` and the `{{#post}}` branch of `custom-masthead.hbs` both delegate
  to `partials/post/body.hbs` for full feature parity. Centered header (**Section**, Caslon title,
  italic excerpt, `"Por … · date · N min de leitura"` byline, and server-rendered `#fonte-*`
  provenance via `partials/post/provenance.hbs` and `post/provenance-link.hbs`: structured
  `" | "`/`"|"` descriptions render `<aside class="article-provenance">` with label, publication,
  guarded title link, original date, and permission note; legacy plain descriptions stay
  `<p class="article-source">`); `3:2` feature image wider than the prose column with credit
  underneath; Caslon red drop cap; pull quote (`kg-blockquote-alt`) in Caslon between rules;
  `hr` styled as red `"∗ ∗ ∗"`; end mark (default `"∗"` from `partials/post/end-mark.hbs`, cloned
  from `<template id="cisma-end-mark">`) appended after the final word; popover-only interactive
  bidirectional footnotes (no wide-screen sidenotes; popover managed via `overlay.js`); centered
  post footer (hairline rule → centered thin-bordered secondary tag chips with soft-surface hover →
  author box using `partials/post/author-avatar.hbs` and optional `author.mastodon` link → hairline
  rule + centered ABNT NBR 6023 citation button); `"Leia também"` cross-section + closest-period
  related posts (`partials/post/related*.hbs`, showing each card's `.card__label`); and newsletter
  signup. Structured Highwire `citation_*` tags and translation JSON-LD `@graph` metadata emit into
  `{{{block "head_extra"}}}` via `partials/post/head-structured-data.hbs`. The **Reading Panel**
  (`reading-tools.hbs`, `reading-tools.css`, layered at `--z-panel: 130` above the progress bar)
  adjusts font scale, width (`"Largura"`, `width` key where higher = wider column, migrating
  legacy `margins` cookies), and line spacing only inside the article, announcing updates through a
  single `#reading-status` live region.
- **Shared Guard & Analytics Partials:**
  - `partials/guard/safe-url.hbs`: reusable URL validation block partial (rejects empty values,
    whitespace/control characters, backslashes, bare or triple-slash `http://`/`https://`, and
    non-`https://` schemes unless `allow_http=true`) used by `post/provenance-link.hbs`,
    `post/head-structured-data.hbs`, `site/mastodon-link.hbs`, and `site/website-link.hbs`.
  - `partials/post/if-translation.hbs`: newline-free internal `#original-*` tag guard shared by
    `default.hbs`, `post/body.hbs`, `post/byline.hbs`, and `post/head-structured-data.hbs`.
  - `partials/site/analytics.hbs`: first-party cookie-free GoatCounter loader omitted on loopback
    hosts (`localhost`, `127.0.0.1`, `[::1]`) using host-boundary checks; Swup page views strip
    query strings other than numeric `?page=N`.
- **Footer** (`partials/site/footer.hbs`, `footer.css`): newsletter box (`{{t "Subscribe by email"}}`
  — `"Receba novos textos por e-mail"` in Portuguese), logo and tagline, **Sections**, institutional
  links (`{{t "About"}}` — `"Sobre"` in Portuguese, including the plain-text RSS link), and
  `"© {year} {{@site.title}}"`. Post pages hide the footer newsletter box because the post footer
  already has one.

## Brand Extension Points

Two partials support native Ghost Light/Dark brand image settings (with automatic fallback to
typographic wordmark / asterisk glyph) while keeping their paths intact for transitional inline SVG
overrides during platform migration:

| Extension point | Default output (native Ghost settings) | Transitional override contract |
|---|---|---|
| `theme/partials/site/logo.hbs` (optional `class` param) | Uses `@site.logo` (light) and `@custom.dark_logo` (dark), emitting `<img class="logo logo--img logo--light">` + `<img class="logo logo--img logo--dark">` when both are set, falling back to `<span class="logo logo--wordmark">{{@site.title}}</span>` for any unset variant. Pure CSS toggles `.logo--light`/`.logo--dark` via `html[data-theme="dark"]` (and forces light in `@media print`). | Rendered inside labeled `<a>` wrappers in Header (`.hd__logo`), Footer (`.footer-logo`), and standalone `error.hbs` (`.error-page__brand`). Mark custom SVGs `aria-hidden="true" focusable="false"` without internal IDs. Style with `.logo`, `.logo__ink` (`fill: currentColor` inheriting `--color-text-main`), and `.logo__cut` (`fill: var(--color-accent)`). Height follows `--logo-h` (compact bar, scaled by `--logo-scale` in Masthead) and `--logo-footer-h` (footer and error page). |
| `theme/partials/post/end-mark.hbs` | Uses `@custom.end_mark` (light) and `@custom.dark_end_mark` (dark), mirroring the 4-case Light/Dark CSS toggle and falling back to `<span class="end-mark__glyph" aria-hidden="true">∗</span>` for any unset variant (light forced in `@media print`). | Emitted inside `<template id="cisma-end-mark">{{> "post/end-mark"}}</template>` in `theme/partials/post/body.hbs` (used by `post.hbs` and the `{{#post}}` branch of `custom-masthead.hbs`). `post-parser.js` clones `template.content.cloneNode(true)` into `<span class="end-mark" aria-hidden="true">` with no HTML string parsing (falls back to `.end-mark__glyph` `"∗"` when the template is absent; omits `.end-mark` if overridden to empty). Custom SVGs continue inheriting `.end-mark svg { display: block; width: auto; height: 0.7em; fill: var(--color-accent); }`. |

`apple-touch-icon` in `theme/default.hbs` is already derived from Ghost Admin's `@site.icon`
(`size="icon"`, 180×180).

## Motion

- Only `transform` and `opacity` are animated; heights never change, preventing layout shift.
- **Header:** scroll progress `--p` (`0` = **Masthead**, `1` = **Compact Bar**) derives from
  `scrollY ÷ --travel`, computed inside `requestAnimationFrame` from a passive scroll listener. The
  background and **Section** strip rise with the page while the logo shrinks into the **Compact
  Bar** and the tagline and date fade out.
- **Drawer and Reading Panel:** enter decelerating (`--transition-enter`, `0.22s`) and exit
  accelerating faster (`--transition-exit`, `0.18s`).
- **Page transitions (Swup):** `#swup` fades out on leave and fades back in rendered (`--transition-page`).
- **Card hover:** subtle `1.02` image zoom clipped to its frame.
- Under `prefers-reduced-motion`, transitions (**Drawer**, **Reading Panel**, Swup fade, card hover)
  are disabled via zeroed `--transition-*` tokens in `variables.css`. The **Header** has no
  independent animation—it directly tracks scroll position.
- Under `@media (forced-colors: active)`, system colors replace decorative contrast: borders restore
  on the **Header** panel, **Section** strip, `.skip-link`, and newsletter button; active `.choice`
  pills and the reading progress bar adopt `Highlight` / `HighlightText` with
  `forced-color-adjust: none`.
- Long URLs and inline code wrap cleanly on `320px` viewports (`overflow-wrap: anywhere` /
  `break-word`), and `@media print` resets `.kg-width-wide` / `.kg-width-full` images while printing
  `.article-provenance` with a `CanvasText` border and inline `(url)` suffixes.

## Sections and Tags

- **Section:** one per post, always its **first (primary) tag**. Recognized dynamically via
  `partials/section/if-section.hbs` whenever `section_slug` or `primary_tag.slug` matches one of
  `@custom.band_1`…`@custom.band_5`. Used in the **Header**, card labels, related posts, and
  **Bands**.
- **Routes:** `/categoria/{slug}/` for tags, `/autor/{slug}/` for authors, and `/textos/` for the
  chronological **Archive** in [`routes.example.yaml`](routes.example.yaml) (uploaded via
  *Labs → Routes*). Site-specific redirects can be uploaded alongside it in Ghost Admin.
  Templates never hardcode paths—they always use `{{url}}`.
- **Secondary tags** (e.g., Palestina, imperialismo): public tags placed after the **Section**,
  rendered centered as thin-bordered chips with soft-surface hover above the author box in post footers.
- **Translation:** public tag `"Traduções"` (`traducoes`) plus an internal `#original-<slug>` tag
  carrying the original author's name in its description (and an optional internal `#fonte-*` tag
  whose `" | "`/`"|"`-delimited description renders `<aside class="article-provenance">`, or a plain
  description rendered as `<p class="article-source">`, both server-side with `0` CLS). The Ghost
  author is the translator, and the byline becomes `"Por {original} · Tradução de {translator}"`.
  Editor guide: [Marking a Translation](README.md#marking-a-translation).

## Intentional Deviations from Design Guidelines

General web interface guidelines serve as defaults; where Cisma diverges, it is deliberate:

- **Caption under post feature images.** Editorial magazines must credit photographers and artists;
  `feature_image_caption` renders small and right-aligned beneath the image.
- **"One section per viewport" applies only to homepage Bands.** Each **Band** fits within a single
  viewport under the **Compact Bar** (viewport height is a ceiling, not a minimum floor—**Bands**
  flow naturally without forced empty space). Posts and pages flow freely so long-form reading is
  never constrained by scroll-snap.

## Known Limits

- **Legacy theme cookie:** returning readers with a `cisma_leitura` cookie from earlier versions
  keep their stored `"theme"` value until they toggle it in the **Drawer** or **Reading Panel**.
  Without a stored reader choice, the theme always defaults to Light.
- **Static page Masthead selection:** standard pages open in **Compact Bar** mode unless assigned
  the selectable `custom-masthead.hbs` (*Masthead*) template in Ghost Admin (which guards both Page
  and Post contexts since Ghost 6 lists root `custom-*.hbs` files in both template pickers).
- **Search and Portal rely on jsDelivr:** Ghost core loads `sodo-search` and Portal from the
  jsDelivr CDN. They can be self-hosted via `sodoSearch.url`/`sodoSearch.styles` and `portal.url`
  in Ghost's `config.production.json`.
- **Legacy translation source credit moves via JS:** posts with an internal `#fonte-*` tag render
  server-side with `0` CLS (`<aside class="article-provenance">` for `" | "`/`"|"`-delimited
  metadata, `<p class="article-source">` for plain descriptions). Legacy posts without `#fonte-*`
  still rely on `post-parser.js` to hoist the final paragraph into the article header after initial
  paint.
- **Ghost `img_url` keeps native formats instead of forcing `format="webp"`:** tested empirically
  on Ghost 6.84.0 with `sharp` active, `/content/images/size/w*/format/webp/...` returned `200 OK`
  (`Content-Type: image/webp`) and reduced all 9 tested raster fixtures by 0%–93.2% (JPEGs −5.0% to
  −24.3%, PNG screenshot −93.2% from 594 KB to 40 KB, existing WebP 0.0%). `images.unsplash.com`
  URLs receive `fm=webp&w=...` and other external URLs pass through unchanged. However, Ghost 6.84.0
  has two core caveats when `format="webp"` is requested on templates:
  1. `handle-image-sizes.js` skips its `shouldResizeFileExtension` guard whenever `format` is set,
     so vector `.svg` feature images get rasterized to WebP at each width.
  2. `@tryghost/image-transform` (`unsafeResizeFromBuffer`) bypasses the
     `resizedBuffer.length < originalBuffer.length` guard when `options.format` is set, so it can
     serve a larger WebP than an already-optimized source; when `sharp` is unavailable or fails it
     falls back via HTTP `302` to the unresized original, and cold requests run `sharp` at
     `concurrency(1)` while doubling cached image files on disk alongside native `/size/w*/` copies.
  As of `v1.2.0`, templates keep native formats and instead optimize LCP with `<link rel="preload"
  as="image" imagesrcset="..." imagesizes="..." fetchpriority="high">` (via `{{{block "preload"}}}`),
  `loading="eager"` + `fetchpriority="high"` on the hero/lead and top-of-feed first card, and
  `loading="lazy" decoding="async"` on off-screen images. Revisit WebP delivery once Ghost guards
  SVGs/size regressions or at the reverse-proxy/CDN layer with content negotiation.
