# Architecture

Concise map of how Cisma Theme is structured, built, and verified. Canonical domain vocabulary lives
in [`../GLOSSARY.md`](../GLOSSARY.md), visual tokens and component specs in
[`../DESIGN.md`](../DESIGN.md), Ghost Admin settings in [`MODES.md`](MODES.md), and upcoming work
in [`roadmap.md`](roadmap.md).

## Layers

```text
theme/
├── *.hbs               Ghost route templates (home, index, archive, post, page, custom-masthead, tag, author, error, error-404, default)
├── partials/           Domain-scoped Handlebars seams (site, home, post, feed, section, guard, media, page, icons)
├── locales/            Ghost 6 i18n bundles (en.json, pt.json, pt-BR.json) with 1:1 key parity
├── assets/css/         base/ (tokens, fonts, layout, typography, animations, print) -> components/ -> layouts/ -> screen.css
├── assets/js/          prefs.js (blocking before paint), main.js (deferred runtime), modules/
└── package.json        Ghost >=6.57.1 manifest, 16 config.custom settings, image_sizes
```

CSS follows strict unidirectional layering: `base/variables.css` defines all raw colors and semantic
tokens; every other stylesheet consumes semantic tokens only (zero raw hex/rgb, zero `--raw-*`
references, zero `!important`).

JS splits into two bundles:
- `prefs.js` runs synchronously in `<head>` to apply reader preferences (`cisma_leitura` cookie) and
  `html[data-theme]` before first paint, preventing flash of wrong theme.
- `main.js` loads deferred ahead of `{{ghost_head}}` and coordinates header scroll transitions
  (`header.js`), reading progress (`progress.js`), unified overlays (`overlay.js`), footnotes and
  end marks (`post-parser.js`, `footnotes-ui.js`), citations (`citation.js`), newsletter proxy
  handling (`members-forms.js`), and Swup soft navigation (`swup-controller.js`).

## Template Seams

- **Navigation and pagination:** [`adr/0001-explicit-partial-seams.md`](adr/0001-explicit-partial-seams.md)
  keeps explicit domain-scoped partials (`site/nav-links.hbs`, `feed/pagination.hbs`) rather than
  root Ghost overrides to avoid concurrent `express-hbs` fallback races.
- **Brand extension points:** `partials/site/logo.hbs` and `partials/post/end-mark.hbs` render
  native Ghost Light/Dark brand settings (`@site.logo`, `@custom.dark_logo`, `@custom.end_mark`,
  `@custom.dark_end_mark`) with pure CSS theme switching and typographic/glyph fallbacks. Both paths
  remain stable for transitional overrides ([`../DESIGN.md`](../DESIGN.md#brand-extension-points)).
- **Shared guards and structured data:**
  - `partials/guard/safe-url.hbs` validates outbound URLs before rendering links or metadata.
  - `partials/home/band-guard.hbs` filters NQL metacharacters before `{{#get "posts"}}`.
  - `partials/section/if-section.hbs` matches section slugs dynamically against `@custom.band_1`…`band_5`.
  - `partials/post/if-translation.hbs` detects `#original-*` tags consistently across `default.hbs`,
    `post/body.hbs`, `post/byline.hbs`, and `post/head-structured-data.hbs`.
  - `partials/post/body.hbs` gives `post.hbs` and `custom-masthead.hbs` full feature parity.
  - `partials/site/analytics.hbs` emits first-party analytics only on non-loopback hosts.

## Build Pipeline

`scripts/build.mjs` compiles `theme/assets/{css,js}` via esbuild into `theme/assets/built/`:
1. Resolves the build stamp (`CISMA_BUILD_SHA` -> `GITHUB_SHA` -> `git rev-parse HEAD`).
2. Strips non-Latin `@fontsource` subsets and legacy `.woff` URLs.
3. Escalates any esbuild CSS warning into a build failure while preserving the previous output.
4. Swaps `built.next/` atomically into `built/` and writes `theme/partials/font-preload.hbs`.
5. Packages `dist/cisma.zip` deterministically (`SOURCE_DATE_EPOCH`, UTC, sorted allowlist) via
   `copyThemeFiles()`, shared with the unpacked output in `flake.nix`.

## Verification Pyramid

1. **Static lint (`npm run lint`):** `scripts/lint.mjs` enforces header comments, living-doc
   relative links, and English-only developer surface.
2. **Unit & contract (`npm run test:unit`, `npm run test:contrast`):** pure JS tests, SSR template
   rendering via `tests/helpers/ghost-hbs.mjs`, manifest/locale/CSS/workflow contracts, and AA
   contrast checks (4.5:1 text, 3.0:1 UI borders) in Light and Dark themes.
3. **Ghost validation (`npm run test:theme`, `npm run test:zip`):** official `gscan --v6` checks on
   both `theme/` and `dist/cisma.zip`.
4. **Browser component (`npm run test:component`):** Playwright specs against real compiled assets
   with automated `@axe-core/playwright` WCAG 2.2 AA scans.
5. **Visual regression (`npm run test:visual`):** deterministic offline Playwright screenshots across
   desktop/mobile views, Light/Dark themes, and brand close-ups.
6. **Nix sandbox (`nix flake check`):** runs lint, unit, contrast, build, and `gscan` offline.
   `nix run .#test` runs affected checks (or `--all` with Playwright when Chromium is cached).
