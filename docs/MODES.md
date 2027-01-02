# Homepage Modes and Theme Settings

Every setting below is configured in Ghost Admin under *Settings → Design & branding → Customize*,
with no code changes required.

## Opening

The **Opening** is the top block of the homepage: the lead post (whose title is the page's `<h1>`
headline) and the four `"Mais recentes"` posts. It always uses the full-screen layout: the lead
headline and feature image fill the first viewport on desktop (label, headline, excerpt, and byline
on the left; full-height image on the right), with `"Mais recentes"` immediately below in a
horizontal row without images. On mobile, it stacks as image, headline, excerpt, byline, and
`"Mais recentes"` as a vertical list. The headline scales dynamically to fill its column so even a
150-character headline remains the largest text on the page.

### Opening image fit
Configured via **Opening image fit** (`opening_image_fit`):
- **Fill** (default): fills the frame and crops toward the upper third (`50% 30%`), preserving faces
  and titles. Because the frame matches the viewport height, portrait images lose more at the top
  and bottom.
- **Full image**: displays the entire uncropped image centered inside the frame, with letterbox
  space filled by `--color-surface-soft`. Best for vertical artwork, maps, charts, and book covers.

### Lead post
Configured via **Lead post** (`lead_post`):
- **Latest** (default): the most recently published post.
- **Featured**: the newest post marked *Feature this post* in the Ghost editor. `"Mais recentes"`
  shows the 4 newest non-lead posts. Falls back to `Latest` if no post is marked featured.

## Section Bands

Below the **Opening** sit up to five **Bands**—one per configured **Section**, each fitting within
a single viewport and flowing continuously with uniform spacing. Each **Band** has two settings:
**Band N** (`band_1`…`band_5`, the **Section** tag slug, default empty `""` to hide) and
**Band N layout** (`band_1_layout`…`band_5_layout`). `partials/section/if-section.hbs` recognizes
**Sections** dynamically from those five configured slugs. Each **Band** should use a distinct
**Section**. Posts shown in the **Opening** are excluded from all **Bands**, so no post repeats
under any combination of settings.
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

There are 16 `config.custom` settings in `theme/package.json` (plus Ghost's native Publication logo
`@site.logo`). The accent color is configured separately under *Settings → Brand → Accent color*;
all other colors belong to the theme's Light and Dark palettes. Initial theme is always Light
(reader choice in **Drawer** / **Reading Panel** persists in `cisma_leitura`); reading progress bar,
drop cap, author photos, and full-screen opening are always enabled.

| Group | Setting (`key`) | Values | Description |
|---|---|---|---|
| Site | **Dark logo** (`dark_logo`) | image | Optional logo variant for dark theme; falls back to Publication logo (`@site.logo`) or site title |
| Site | **Feed layout** (`feed_layout`) | `Two columns`, `Three columns` (default), `Four columns`, `List`, `Alternating list` | Card layout on **Section**, author, and **Archive** (`/textos/`) pages. On page 1 of a **Section**, the newest post leads full-width above the feed (text left, image right). Grid rows always close cleanly: 1 leftover card spans full width beside its image; 2 (or 3 in `Four columns`) share the row |
| Homepage | **Opening image fit** (`opening_image_fit`) | `Fill` (default), `Full image` | Whether the **Opening** lead image crops to fill or fits uncropped |
| Homepage | **Lead post** (`lead_post`) | `Latest` (default), `Featured` | Selects which post leads the homepage **Opening** |
| Homepage | **Band 1** … **Band 5** (`band_1`…`band_5`) | tag slug; default `""` (empty) | **Section** slug for each **Band**, in display order (leave empty to hide) |
| Homepage | **Band 1 layout** … **Band 5 layout** (`band_1_layout`…`band_5_layout`) | `Lead with list`, `Three with image`, `Titles only` | Layout for each **Band** (defaults: `Lead with list`, `Three with image`, `Titles only`, `Three with image`, `Lead with list`) |
| Post | **End mark** (`end_mark`) | image | Optional end mark image after the final paragraph of posts; falls back to asterisk glyph |
| Post | **Dark end mark** (`dark_end_mark`) | image | Optional dark theme variant of the post end mark; falls back to `end_mark` or asterisk glyph |
