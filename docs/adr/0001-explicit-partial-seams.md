# ADR 0001 — Explicit Partial Seams for Navigation and Pagination

- **Status:** Accepted
- **Date:** 2026-12-21
- **Context:** Ghost `6.84.0` (`express-hbs` async partial registration)

## Problem

Ghost ships built-in fallback templates for `{{navigation}}` (an English `<ul class="nav"><li class="nav-...">`) and `{{pagination}}` (an English `Page N of M` / `Older Posts` / `Newer Posts` bar). Themes can normally override them by placing `partials/navigation.hbs` and `partials/pagination.hbs` at the root of `theme/partials/`.

During the `v1.0.4` migration, we tested the official overrides (`theme/partials/navigation.hbs` + `{{navigation}}`, `theme/partials/pagination.hbs` + `{{pagination}}`) against live Ghost `6.84.0` under parallel Playwright load:

```bash
npx playwright test tests/e2e/pages.spec.js --repeat-each=5
```

**Empirical result:** `17 / 170` tests failed across both `desktop` and `mobile` workers:
- `locator('ul.nav')` received `5` instead of `0` (`pages.spec.js:240`).
- HTML responses contained `class="nav-` under 20 concurrent requests (`pages.spec.js:255`).
- Single-page author feeds rendered Ghost's built-in `<nav class="pagination">` (`pages.spec.js:167`).
- Mobile touch-target checks failed on injected `120×19px` `<ul><li><a>` links (`pages.spec.js:295`).

Ghost's `express-hbs` partial lookup races under concurrent dev-mode requests, transiently falling back to Ghost's built-in `navigation` and `pagination` templates whenever a theme registers those exact root partial names.

## Decision

Keep explicit, English-named, domain-scoped partial seams instead of colliding with Ghost's root helper override filenames:

- `theme/partials/site/nav-links.hbs` invoked via `{{> "site/nav-links" items=@site.navigation}}` and `{{> "site/nav-links" items=@site.secondary_navigation}}` (5 call sites across `site/header.hbs`, `site/drawer.hbs`, and `site/footer.hbs`).
- `theme/partials/feed/pagination.hbs` invoked via `{{> "feed/pagination" pagination}}` (3 call sites across `tag.hbs`, `author.hbs`, and `feed/archive.hbs`).

## Consequences

- **Positive:** 100% deterministic rendering under parallel load (`0` built-in Ghost fallbacks), 100% English domain naming aligned with `theme/partials/{site,feed}/`, and zero need for Portuguese filenames (`paginacao.hbs` / `links.hbs`) as collision avoidance.
- **Trade-off:** Active-link `aria-current="page"` is set client-side by `header.js` rather than by Ghost's `{{navigation}}` `current` flag.
- **Revisit condition:** Re-run `npx playwright test tests/e2e/pages.spec.js --repeat-each=5` when upgrading Ghost major/minor versions; switch to official `partials/navigation.hbs` + `partials/pagination.hbs` only when the concurrency test passes with `0` failures.
