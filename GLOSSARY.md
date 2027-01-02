# Cisma Theme

Editorial Ghost 6 theme designed for long-form reading, disciplined typography, and Admin-controlled magazine layouts.

## Language

**Section**:
An editorial desk configured in `@custom.band_1`…`@custom.band_5` (recognized dynamically by `partials/section/if-section.hbs`), always stored as a post's primary tag.
_Avoid_: Editoria, category, department, primary tag (when referring to the editorial desk)

**Masthead**:
The expanded state of the **Header** on discovery pages (homepage, **Section**, **Archive**, and About), displaying the large logo, tagline, and date above the **Section** strip.
_Avoid_: Capa, hero header

**Compact Bar**:
The condensed state of the **Header** on reading pages (posts, author pages, and standard pages) or after scrolling past the **Masthead**.
_Avoid_: Sticky header, reading header

**Drawer**:
The modal navigation overlay opened from the menu button, presenting **Sections**, secondary links, and the theme choice.
_Avoid_: Gaveta, sidebar, mobile menu

**Reading Panel**:
The non-modal floating overlay ("Aa") on reading pages that adjusts article font scale, width, line spacing, and theme.
_Avoid_: Popover, options panel, Aa menu

**Opening**:
The top block of the homepage combining the lead post and the four most recent posts in a full-screen layout with configurable image fit (`Fill` or `Full image`) and lead post selection (`Latest` or `Featured`).
_Avoid_: Abertura, hero, home top

**Band**:
A homepage strip dedicated to a single **Section**, rendered in Lead with list, Three with image, or Titles only layout without repeating posts from the **Opening**.
_Avoid_: Faixa, home section, shelf

**Archive**:
The chronological listing of all published posts at `/textos/` and on page 2+ of the homepage index.
_Avoid_: Arquivo, all-posts

**Translation**:
A post carrying an internal `#original-*` tag whose description names the original author, attributing the Ghost author as translator and displaying provenance in the article header (rendered server-side from an optional internal `#fonte-*` tag as `<aside class="article-provenance">` for structured metadata or `<p class="article-source">` for legacy plain descriptions, with client-side hoisting fallback when absent).
_Avoid_: Tradução, translated post
