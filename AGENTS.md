# AGENTS.md

Rules for anyone who changes this repository, person or agent. This is the only instruction file:
[`CLAUDE.md`](CLAUDE.md) and any other agent file point here. Read [`README.md`](README.md) for
setup and usage, [`GLOSSARY.md`](GLOSSARY.md) for canonical terms, and
[`docs/architecture.md`](docs/architecture.md) for how the parts fit.

## Project in one sentence

A generic, self-contained Ghost 6 editorial theme for long-form reading, magazine sections, and
disciplined typography, with its own build pipeline, tests, and Nix flake.

## Goals that no change may break

- No site-specific data, brand assets, secrets, or personal details in the repository.
- No reader data sent to third parties: self-hosted fonts only, first-party preferences cookie,
  and no external font CDNs.
- Strict Ghost 6 compliance: `gscan --v6` and `gscan --zip --v6` pass with zero errors.
- Accessible, readable output: WCAG 2.2 AA contrast in Light and Dark themes, keyboard-accessible
  overlays, and deterministic visual baselines.
- Offline reproducibility: `flake.nix` builds and checks stay sandbox-pure with no network access.

## Map

| Path | What it is | Packaged in zip? |
|---|---|---|
| `theme/` | The Ghost 6 theme (`*.hbs`, `partials/`, `locales/`, `assets/{css,js}/`, `package.json`) | yes (templates, `locales/`, `partials/`, `assets/built/` only) |
| `scripts/` | Build, contrast, lint, and test-runner tooling plus their unit tests | no |
| `tests/` | Shared Handlebars harness (`helpers/`), unit tests (`unit/`), Playwright component (`component/`) and visual (`visual/`) suites | no |
| `docs/` | Living architecture, modes, roadmap, and numbered ADRs (`docs/adr/`) | no |
| `flake.nix`, `flake.lock` | Reproducible Nix package, offline check, dev shell, formatter, and `test` app | no |
| `routes.example.yaml` | Example Ghost routes, collection, and taxonomy contract | no |
| `.github/workflows/` | CI and release workflows (GitHub-owned actions pinned by SHA) | no |
| `AGENTS.md`, `CLAUDE.md` | These rules; `CLAUDE.md` points here | no |
| `LICENSE`, `THIRD_PARTY_NOTICES.md` | MIT license and bundled font/JS license notices | yes |
| `README.md`, `DESIGN.md`, `GLOSSARY.md`, `SECURITY.md`, `CHANGELOG.md` | Living docs, design tokens, vocabulary, security policy, and release history | no |

Only allowlisted files from `theme/` plus `LICENSE` and `THIRD_PARTY_NOTICES.md` ship in
`dist/cisma.zip` and the unpacked Nix package output (`copyThemeFiles()` in `scripts/build.mjs`).
Source `assets/css/`, `assets/js/`, sourcemaps, dotfiles, and test files never enter the package.

## Finding things

| You need | Look at |
|---|---|
| What a domain term means | [`GLOSSARY.md`](GLOSSARY.md) |
| Design tokens, typography, and component contracts | [`DESIGN.md`](DESIGN.md) and `theme/assets/css/base/variables.css` |
| How layers, seams, build, and tests fit together | [`docs/architecture.md`](docs/architecture.md) |
| All 16 `config.custom` settings and homepage modes | [`docs/MODES.md`](docs/MODES.md) and `theme/package.json` |
| Why `nav-links.hbs` and `pagination.hbs` are not root overrides | [`docs/adr/0001-explicit-partial-seams.md`](docs/adr/0001-explicit-partial-seams.md) |
| Current version plan and next milestones | [`docs/roadmap.md`](docs/roadmap.md) |
| Route, taxonomy, and collection contract | [`routes.example.yaml`](routes.example.yaml) |
| Brand extension points (`site/logo.hbs`, `post/end-mark.hbs`) | [`DESIGN.md`](DESIGN.md#brand-extension-points) |
| Build and deterministic ZIP allowlist | `scripts/build.mjs` |
| Contrast checks (4.5:1 text, 3.0:1 UI borders) | `scripts/contrast.mjs` |
| Header, link, and English-surface lint checks | `scripts/lint.mjs` |
| Vulnerability reporting and release verification | [`SECURITY.md`](SECURITY.md) |

## Commands

| Command | Proves that |
|---|---|
| `npm run lint` | File headers, living-doc relative links, and English-only developer surface pass |
| `npm run test:unit` | Build, contrast, lint, JS modules, SSR templates, and theme contracts pass |
| `npm run test:contrast` | Text (4.5:1) and UI border (3.0:1) contrast pass in Light and Dark themes |
| `npm run build` | `theme/assets/{css,js}` compiles cleanly with zero esbuild CSS warnings |
| `npm run test:theme` | `gscan theme --v6` passes |
| `npm run zip` | Deterministic `dist/cisma.zip` builds cleanly |
| `npm run test:zip` | `gscan dist/cisma.zip --zip --v6` passes |
| `npm run test:component` | Playwright component and `@axe-core/playwright` WCAG 2.2 AA tests pass |
| `npm run test:visual` | Deterministic offline Playwright visual snapshots match baselines |
| `npm test` | Unit, contrast, build, `gscan`, and component checks all pass |
| `nix fmt -- --check flake.nix` | `.nix` files are formatted with `nixfmt` |
| `nix build` | Reproducible unpacked theme builds offline into `./result` |
| `nix flake check` | Offline lint, unit, contrast, build, and `gscan` checks pass in the sandbox |
| `nix run .#test` | Affected checks pass (`--all` for full suite, `--list` to preview) |

Run `npm run lint && npm test` (or `nix run .#test`) before every commit, and run
`nix run .#test -- --all`, `nix fmt -- --check flake.nix`, and `nix flake check` before opening a pull
request. Nix only sees files tracked by git: `git add` new files before running Nix commands.

## Language and names

Everything in the repository is in English. Reader-facing text lives in Ghost's locale files
(`theme/locales/en.json`, `theme/locales/pt.json`, `theme/locales/pt-BR.json`) and is invoked
through `{{t "..."}}`.

- One name per concept. Check [`GLOSSARY.md`](GLOSSARY.md) before naming anything; add new domain
  terms there in the same pull request.
- Keep partial names domain-scoped (`theme/partials/{site,home,post,feed,section,guard,media,page,icons}/`).
- Keep files kebab-case, CSS custom properties prefixed (`--color-*`, `--space-*`, `--font-*`), and
  `config.custom` keys snake_case.
- Keep runtime contract identifiers intact (`cisma_leitura` cookie, `cisma-end-mark` template ID,
  `cisma-build` bundle stamp) and route templates generic.

## Writing

**Comments** describe what the code does so readers can navigate quickly. They never record
decisions, trade-offs, or history.

- Every `.js`, `.mjs`, `.css`, and `.hbs` file starts with a header comment (after `<!DOCTYPE html>`
  or `{{!< default}}` layout preambles where required by Ghost or HTML).
- Every CSS, JS, and template section carries a concise comment divider where it aids scanning.

**Commit messages** follow [Conventional Commits](https://www.conventionalcommits.org/):
`type(scope): summary`. The body explains why the change is needed and what it changes.

**Branches** are `type/short-kebab-description`: `feat/`, `fix/`, `refactor/`, `test/`, `docs/`,
`chore/`, `ci/`.

**Docs** use short sentences, active voice, one subject per section, and glossary terms.

**Program output** (CLI errors, build failures, lint messages, CI step names) is concise and
states what happened directly.

## Documents

Every document is one of two kinds:

- **Living**: must match the code today and is updated in the same pull request as behavior changes.
  `AGENTS.md`, `CLAUDE.md`, `README.md`, `DESIGN.md`, `GLOSSARY.md`, `SECURITY.md`,
  `docs/architecture.md`, `docs/MODES.md`, `docs/roadmap.md`. No dates in filenames. Relative links
  resolve from the document's own directory and are checked by `npm run lint`.
- **Record**: captures what was decided or planned at a point in time and is never rewritten.
  Numbered ADRs in `docs/adr/NNNN-title.md` and release entries in `CHANGELOG.md`. Superseded
  decisions get a new ADR.

**ADRs** record only hard-to-reverse decisions driven by a concrete trade-off or empirical finding.
Format: status, date, context, decision, consequences.

## Safety

- Never commit secrets, private keys, site-specific data, or personal e-mail addresses.
- Never add third-party network requests, external font CDNs, inline `<script>` execution, or
  `innerHTML` parsing in theme code.
- Never bypass URL guards (`partials/guard/safe-url.hbs`) or NQL guards (`partials/home/band-guard.hbs`).
- Never use raw hex/rgb colors, `--raw-*` tokens, or `!important` outside
  `theme/assets/css/base/variables.css`.
- Keep CI actions pinned by SHA, restricted to GitHub-owned `actions/*` with least permissions and
  no deploy secrets.
- Never merge directly to `main`; open pull requests for review and signed merges.
