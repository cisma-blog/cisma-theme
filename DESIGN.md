# DESIGN.md: Cisma Theme Design System

What the theme looks like and why. canonical domain
terminology in [GLOSSARY.md](GLOSSARY.md); Admin settings in
[docs/MODES.md](docs/MODES.md); brand assets in Ghost Admin brand settings. The
values cited here live in `theme/assets/css/base/variables.css`, which is the source of truth.

## Direction

cisma.blog's product is its writing. The theme exists to make visitors want to read, with the calm
authority of a serious print magazine and strong editorial typography.

- **References:** *The New Yorker*, *New Left Review*, *piauí*, *Granta*, *Dissent*, *Jacobin*,
  *Spectre*, and *Revista Retomada* (for editorial **Section** structure).
- **Magazine, not blog:** the homepage is an editorial table of contents organized by **Section**;
  each post features a centered editorial header, drop cap, pull quote, ornament divider, and end
  mark.
- **Explicitly rejected:** Playfair Display (cliché), system-font metadata, scroll-snap, auto-hiding
  headers, dossiers, series, and format labels (essay, note, etc.).
- **Failure modes to avoid:** motion fighting scroll, layout shifts (in the **Header** or during
  font loading), and third-party requests that leak reader IP addresses.

## Tokens

### Colors

Paper, ink, and the fractured-`c` red. Only the **accent color** comes from Ghost Admin
(*Settings → Brand → Accent color*, currently `#864343`), applied to `--color-accent` in
`theme/default.hbs`. Everything else comes from Light and Dark theme tokens. All text/background
pairs pass WCAG AA (4.5:1) in both themes, verified by `npm run test:contrast`.

| Token | Light | Dark | Usage |
|---|---|---|---|
| `--color-surface` | paper `#faf6f1` | `#171311` | page background |
| `--color-surface-soft` | `#f3ebe0` | `#221c19` | footer, boxes, `"Full image"` **Opening** letterbox |
| `--color-text-main` | ink `#2c2420` | `#ece3d8` | primary text |
| `--color-text-secondary` | `#5e544e` | `#b5a99d` | metadata, captions |
| `--color-accent` | Admin; default `#c03a4a` | `#e36b78` | links, labels, drop cap, end mark, `c` cut |
| `--color-border` | `#d9cfc2` | `#3b322c` | rules and dividers |

The default `#c03a4a` is the brand kit red (`#c43c4c`) darkened by the minimum step needed to pass
AA (4.5:1) over `--color-surface-soft` as well. In Dark mode, the accent switches to `--raw-red-light`
(`#e36b78`) and overrides the Admin value by selector specificity.

### Fonts

All fonts come from npm (`@fontsource*`) and are self-hosted by the theme—no external CDNs.

| Role | Font | Token |
|---|---|---|
| Headlines, **Section** names, pull quotes, drop cap | Libre Caslon Display | `--font-display` |
| Body copy | Source Serif 4 (variable) | `--font-body` |
| Labels, bylines, buttons, navigation | Libre Franklin (variable) | `--font-ui` |
| Code | JetBrains Mono | `--font-mono` |

Caslon and Source Serif are preloaded (`theme/partials/font-preload.hbs`) and paired with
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
  accent red, including on post pages (matched via `article[data-section]` and `.is-section`).
- **Drawer** (`partials/site/drawer.hbs`, `drawer.css`, `navigation.js`): left-side modal panel
  over a dimmed veil with **Sections** in Caslon, Secondary navigation (About), and Light | Dark
  theme toggle (`aria-pressed`). Closes on `Escape`, backdrop click, and navigation; restores focus
  to the `☰` trigger.
- **Card** (`partials/feed/card.hbs`, `card.css`): `lead`, `image`, `list` (thumbnail), and `title`
  (text-only) variants. Accent-red Franklin **Section** label, Caslon title, italic excerpt, and
  byline with reading time. Hover scales the image `1.02` inside its frame.
- **Band** (`partials/home/band.hbs`, `band.css`): one homepage strip per **Section** with a
  Caslon heading, `"Ver todos →"`, and a heavy rule; layouts `Lead with list`, `Three with image`,
  and `Titles only` are chosen in Ghost Admin. Posts shown in the **Opening** are excluded from all
  **Bands** so no post repeats on the homepage.
- **Opening** (`partials/home/opening.hbs`, `home.css`): lead post title is the homepage `<h1>`.
  `Full screen` and `Classic` modes are documented in [docs/MODES.md](docs/MODES.md).
- **Post** (`post.hbs`, `partials/post/header.hbs`, `post.css`, `post-parser.js`): centered header
  (**Section**, Caslon title, italic excerpt, `"Por … · date · N min de leitura"` byline); `3:2`
  feature image wider than the prose column with credit underneath; optional Caslon red drop cap;
  pull quote (`kg-blockquote-alt`) in Caslon between rules; `hr` styled as red `"∗ ∗ ∗"`; end mark
  appended after the final word; bidirectional footnotes and
  references; post footer with secondary tags, author box (`partials/post/author-avatar.hbs`),
  `"Mais em {Section}"`, and newsletter signup. The **Reading Panel** (`reading-tools.hbs`,
  `reading-tools.css`) adjusts font scale, margins, and line spacing only inside the article.
- **Footer** (`partials/site/footer.hbs`, `footer.css`): newsletter box (`"Receba o Cisma no seu
  e-mail"`, or the Admin `signup_heading`), logo and tagline, **Sections**, institutional links, and
  `"© {year} Cisma"`. Post pages hide the footer newsletter box because the post footer already has
  one.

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
  are disabled. The **Header** has no independent animation—it directly tracks scroll position.

## Sections and Tags

- **Section:** one per post, always its **first (primary) tag**. There are five fixed **Sections**:
  `brasil` (Brasil), `mundo` (Mundo), `esquerda` (Esquerda), `teoria-e-historia` (Teoria e
  história), and `cultura` (Cultura). Used in the **Header**, card labels, and **Bands**.
- **Routes:** `/categoria/{slug}/` for tags, `/autor/{slug}/` for authors, and `/textos/` for the
  chronological **Archive** in `routes.yaml` (uploaded via *Labs → Routes*).
  Legacy URLs (`/secao/`, `/tag/`, `/author/`) 301-redirect via
  `redirects.yaml`. Templates never hardcode paths—they always use `{{url}}`.
- **Secondary tags** (e.g., Palestina, imperialismo): public tags placed after the **Section**,
  rendered without visual emphasis at the end of posts only.
- **Translation:** public tag `"Traduções"` (`traducoes`) plus an internal `#original-<slug>` tag
  carrying the original author's name in its description. The Ghost author is the translator, and
  the byline becomes `"Por {original} · Tradução de {translator}"`. Editor guide:
  [Marking a Translation](README.md#marking-a-translation).

## Intentional Deviations from Design Guidelines

General web interface guidelines serve as defaults; where Cisma diverges,
it is deliberate:

- **Caption under post feature images.** Editorial magazines must credit photographers and artists;
  `feature_image_caption` renders small and right-aligned beneath the image.
- **"One section per viewport" applies only to homepage Bands.** Each **Band** fits within a single
  viewport under the **Compact Bar** (viewport height is a ceiling, not a minimum floor—**Bands**
  flow naturally without forced empty space). Posts and pages flow freely so long-form reading is
  never constrained by scroll-snap.

## Known Limits

- **Drawer does not lock background scroll:** when the **Drawer** is open, the page behind it can
  still scroll (for example, by dragging on the backdrop on mobile).
- **Legacy theme cookie:** returning readers with a `cisma_leitura` cookie from earlier versions
  keep their stored `"theme"` value (usually `"light"`) until they toggle it in the **Drawer**, even
  if the Admin changes `initial_theme`.
- **About Masthead matched by slug:** the expanded **Masthead** applies to the page with slug
  `sobre`; other standard pages open in **Compact Bar** mode.
- **Search and Portal rely on jsDelivr:** Ghost core loads `sodo-search` and Portal from the
  jsDelivr CDN. They can be self-hosted via `sodoSearch.url`/`sodoSearch.styles` and `portal.url`
  in `config.production.json`.
- **Translation source credit moves via JS:** without JS, the final paragraph stays at the end of
  the post; with JS, `post-parser.js` hoists it into the article header after initial paint.
