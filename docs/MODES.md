# Homepage Modes and Theme Settings

Every setting below is configured in Ghost Admin under *Settings → Design & branding → Customize*,
with no code changes required. Screenshots are captured from local fixture content at `1920×1080`
(scaled to `1200×675`) and on a `390×844` mobile viewport (mobile **Opening** captures are full
`390×844` viewports, while mobile **Band** captures are `358×*` element crops).

## Opening

The **Opening** is the top block of the homepage: the lead post (whose title is the page's `<h1>`
headline) and the four `"Mais recentes"` posts. Configured via **Opening layout** (`opening_layout`)
under the `Homepage` group.

### Full screen (default)
The lead headline and feature image fill the entire first viewport. On the left: **Section** label,
large headline, excerpt, and byline aligned from the top; on the right: the image spanning the
viewport height. `"Mais recentes"` follows immediately below in a horizontal row without images,
below the fold. The headline scales dynamically to fill its column: short titles grow large, while
even a 150-character headline remains the largest text on the page.

**When to use:** when the lead story deserves the front page on its own and has a strong feature
image.

### Classic
A full `3:2` image, **Section** label, headline, and byline on the left; `"Mais recentes"` stacked
in a right-hand column—all visible within the first viewport. The lead column adjusts to the
viewport height.

**When to use:** on heavy news days when the next four stories need immediate above-the-fold
visibility. The headline is smaller than in `Full screen` (on short viewports, smaller than **Band**
headings).

On mobile, both modes render identically: image, headline, excerpt, byline, and `"Mais recentes"` as
a vertical list.

### Opening image fit
Configured via **Opening image fit** (`opening_image_fit`) in both modes:
- **Fill** (default): fills the frame and crops toward the upper third (`50% 30%`), preserving faces
  and titles. In `Full screen`, the frame matches the viewport height, so portrait images lose more
  at the top and bottom.
- **Full image**: displays the entire uncropped image centered inside the frame, with letterbox
  space filled by `--color-surface-soft`. Best for vertical artwork, maps, charts, and book covers.

### Lead post
Configured via **Lead post** (`lead_post`):
- **Latest** (default): the most recently published post.
- **Featured**: the newest post marked *Feature this post* in the Ghost editor. `"Mais recentes"`
  shows the 4 newest non-lead posts. Falls back to `Latest` if no post is marked featured.

## Section Bands

Below the **Opening** sit five **Bands**—one per **Section**, each fitting within a single viewport
and flowing continuously with uniform spacing. Each **Band** has two settings: **Band N**
(`band_1`…`band_5`, the **Section** tag slug, e.g. `brasil`) and **Band N layout**
(`band_1_layout`…`band_5_layout`). Each **Band** must use a distinct **Section**. Posts shown in the
**Opening** are excluded from all **Bands**, so no post repeats under any combination of settings.
**Bands**, `"Mais recentes"`, and the **Archive** share the main site column (`--max-width`) with
**Section** and author pages so side margins stay consistent; only the **Opening** widens (`88%` of
the viewport up to `88rem`, matching the site column below `~1300px`), centered on the same axis.
On short viewports, images in `Three with image` and titles in `Titles only` scale down to keep each
**Band** within one viewport.

### Lead with list (default for Bands 1 and 5)
One lead post with an image on the left and four thumbnail-list posts on the right (5 posts total).
**When to use:** high-volume **Sections** where a primary story anchors four follow-ups.

### Three with image (default for Bands 2 and 4)
Three posts side by side, each with image, title, and excerpt. **When to use:** **Sections** with
strong photography and stories of comparable weight.

### Titles only (default for Band 3)
Six image-free posts with excerpts in a 3-column, 2-row grid. **When to use:** debate and opinion
**Sections**, or when strong imagery is unavailable.

## All Theme Settings

There are 19 `config.custom` settings in `theme/package.json`. The accent color is configured
separately under *Settings → Brand → Accent color*; all other colors belong to the theme's Light and
Dark palettes.

| Group | Setting (`key`) | Values | Description |
|---|---|---|---|
| Site | **Initial theme** (`initial_theme`) | `Light` (default), `Dark`, `System` | Default theme before the reader picks one in the **Drawer**; reader choice wins. *Known limit:* returning readers with a legacy `cisma_leitura` cookie keep their saved theme until toggled |
| Site | **Feed layout** (`feed_layout`) | `Two columns`, `Three columns` (default), `Four columns`, `List`, `Alternating list` | Card layout on **Section**, author, and **Archive** (`/textos/`) pages. On page 1 of a **Section**, the newest post leads full-width above the feed (text left, image right). Grid rows always close cleanly: 1 leftover card spans full width beside its image; 2 (or 3 in `Four columns`) share the row |
| Site | **Author photos** (`author_photos`) | on (default) / off | Show author photos on author pages and post footers; renders initials when off |
| Site | **Signup heading** (`signup_heading`) | text; default `"Receba o Cisma no seu e-mail"` | Heading for newsletter signup boxes in post footers and site footer; falls back to default if blank |
| Homepage | **Opening layout** (`opening_layout`) | `Full screen` (default), `Classic` | **Opening** layout (see above) |
| Homepage | **Opening image fit** (`opening_image_fit`) | `Fill` (default), `Full image` | Whether the **Opening** lead image crops to fill or fits uncropped |
| Homepage | **Lead post** (`lead_post`) | `Latest` (default), `Featured` | Selects which post leads the homepage **Opening** |
| Homepage | **Band 1** … **Band 5** (`band_1`…`band_5`) | tag slug; defaults `brasil`, `mundo`, `esquerda`, `teoria-e-historia`, `cultura` | **Section** slug for each **Band**, in display order |
| Homepage | **Band 1 layout** … **Band 5 layout** (`band_1_layout`…`band_5_layout`) | `Lead with list`, `Three with image`, `Titles only` | Layout for each **Band** (see above) |
| Post | **Reading progress** (`reading_progress`) | on (default) / off | Thin progress bar at the top showing how much of the post has been read |
| Post | **Drop cap** (`drop_cap`) | on (default) / off | Editorial drop cap on the first paragraph of posts |
