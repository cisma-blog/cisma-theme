// Automated WCAG 2.2 AA scans (axe-core) for synthetic component states in Light and Dark themes.
import { test, expect } from './fixtures.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CSS = path.join(ROOT, 'theme/assets/built/screen.css');
const JS = path.join(ROOT, 'theme/assets/built/main.js');
const PREFS = path.join(ROOT, 'theme/assets/built/prefs.js');
const PT_BR = JSON.parse(readFileSync(path.join(ROOT, 'theme/locales/pt-BR.json'), 'utf8'));

const readPartial = (rel) => readFileSync(path.join(ROOT, 'theme/partials', rel), 'utf8')
    .replace(/\{\{!--[\s\S]*?--\}\}/g, '');

const LOGO_SVG = readPartial('site/logo.hbs').replace(/\{\{#if class\}\}[\s\S]*?\{\{\/if\}\}/g, '');
const MENU_ICON = readPartial('icons/menu.hbs');
const CLOSE_ICON = readPartial('icons/close.hbs');
const SEARCH_ICON = readPartial('icons/search.hbs');
const ACCOUNT_ICON = readPartial('icons/account.hbs');
const SUN_ICON = readPartial('icons/sun.hbs');
const MOON_ICON = readPartial('icons/moon.hbs');

function renderNewsletterPartial() {
    return readPartial('site/newsletter-box.hbs')
        .replace(/\{\{#if @custom\.signup_heading\}\}[\s\S]*?\{\{else\}\}([\s\S]*?)\{\{\/if\}\}/g, '$1')
        .replace(/\{\{t "([^"]+)"\}\}/g, (_, key) => PT_BR[key] ?? key);
}

function renderErrorTemplate({ theme = 'light', statusCode = 500, siteTitle = 'Cisma', siteUrl = 'https://cisma.test/' } = {}) {
    let html = readFileSync(path.join(ROOT, 'theme/error.hbs'), 'utf8')
        .replace(/\{\{!--[\s\S]*?--\}\}/g, '');
    html = html.replace(
        /\{\{#if @custom\.initial_theme\}\}\{\{#match[\s\S]*?\{\{\/match\}\}\{\{else\}\}[\s\S]*?\{\{\/if\}\}/g,
        theme,
    );
    return html
        .replace(/\{\{> "site\/logo"\}\}/g, LOGO_SVG)
        .replace(/\{\{asset "([^"]+)"\}\}/g, (_, rel) => `/assets/${rel}`)
        .replace(/\{\{@site\.locale\}\}/g, 'pt-BR')
        .replace(/\{\{@site\.title\}\}/g, siteTitle)
        .replace(/\{\{@site\.url\}\}/g, siteUrl)
        .replace(/\{\{statusCode\}\}/g, String(statusCode))
        .replace(/\{\{t "\{title\}, home page" title=@site\.title\}\}/g, `${siteTitle}, página inicial`)
        .replace(/\{\{t "([^"]+)"\}\}/g, (_, key) => PT_BR[key] ?? key);
}

function buildPostHtml({ theme = 'light', bodyClass = 'post-template' } = {}) {
    const newsletter = renderNewsletterPartial();
    return `<!DOCTYPE html>
<html lang="pt-BR" data-header="reading" data-theme-default="${theme}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="${theme === 'dark' ? '#171311' : '#faf6f1'}" />
  <title>Artigo de teste — Cisma</title>
</head>
<body class="${bodyClass}">
<div class="site-wrapper">
  <div class="reading-progress" id="reading-progress" aria-hidden="true"></div>
  <a class="skip-link" href="#swup">Pular para o conteúdo</a>
  <header class="hd" id="site-header">
    <div class="hd__panel" aria-hidden="true"></div>
    <div class="hd__row">
      <div class="hd__side">
        <button class="icon-btn" id="menu-toggle" type="button" aria-label="Menu" aria-expanded="false" aria-controls="drawer">${MENU_ICON}</button>
        <button class="icon-btn" type="button" data-ghost-search aria-label="Buscar">${SEARCH_ICON}</button>
      </div>
      <div class="hd__side hd__side--end">
        <a class="hd__login" href="#/portal/signin">Entrar</a>
        <a class="hd__signup" href="#/portal/signup">Inscrever-se</a>
        <a class="icon-btn hd__account" href="#/portal/signup" aria-label="Entrar ou inscrever-se">${ACCOUNT_ICON}</a>
      </div>
    </div>
    <a class="hd__logo" href="/" aria-label="Cisma, página inicial" translate="no">${LOGO_SVG}</a>
    <div class="hd__meta"><span class="hd__tagline">Revista crítica</span><time class="hd__date"></time></div>
    <nav class="hd__sections" aria-label="Editorias">
      <a href="/categoria/brasil/">Brasil</a>
      <a href="/categoria/mundo/" aria-current="page">Mundo</a>
    </nav>
  </header>
  <div class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="Menu" hidden>
    <div class="drawer__scrim" data-drawer-close></div>
    <div class="drawer__panel">
      <button class="icon-btn drawer__close" type="button" aria-label="Fechar menu" data-drawer-close>${CLOSE_ICON}</button>
      <nav class="drawer__nav" aria-label="Editorias">
        <a href="/categoria/brasil/">Brasil</a>
        <a href="/categoria/mundo/" aria-current="page">Mundo</a>
      </nav>
      <nav class="drawer__nav drawer__nav--small" aria-label="Institucional">
        <a href="/sobre/">Sobre</a>
        <a class="drawer__rss" href="/rss/">RSS</a>
      </nav>
      <div class="drawer__theme">
        <div class="choice-group">
          <span class="choice-group__label">Tema</span>
          <div class="choice-group__row" role="group" aria-label="Tema">
            <button class="choice" type="button" data-theme-set="light" aria-pressed="true">${SUN_ICON}Claro</button>
            <button class="choice" type="button" data-theme-set="dark" aria-pressed="false">${MOON_ICON}Escuro</button>
          </div>
        </div>
      </div>
    </div>
  </div>
  <main class="main-content" id="swup" tabindex="-1">
    <article class="article">
      <header class="article-header">
        <a class="article-section" href="/categoria/mundo/">Mundo</a>
        <h1 class="article-title">Ensaio de acessibilidade</h1>
        <p class="byline">Por Maria Silva · 12 de dezembro de 2026 · 5 min de leitura</p>
      </header>
      <div class="article-content gh-content has-dropcap">
        <p>Parágrafo com nota de rodapé[1] e <a href="/referencia/">link no texto</a>.</p>
        <table>
          <thead><tr><th scope="col">Item</th><th scope="col">Valor</th></tr></thead>
          <tbody><tr><td>A</td><td>1</td></tr><tr><td>B</td><td>2</td></tr></tbody>
        </table>
        <pre><code>const tema = 'cisma';</code></pre>
        <blockquote><p>Uma citação destacada com contraste legível.</p></blockquote>
        <p>[1]: Nota explicativa sobre o argumento apresentado.</p>
      </div>
      <footer class="article-footer" data-article-url="https://cisma.test/post/">
        <nav class="article-tags" aria-label="Assuntos do texto">
          <ul>
            <li><a href="/categoria/traducoes/">Traduções</a></li>
            <li><a href="/categoria/palestina/">Palestina</a></li>
          </ul>
        </nav>
        <div class="article-cite"
          data-cite-title="Ensaio de acessibilidade"
          data-cite-authors="Maria Silva"
          data-cite-date="2026-12-12"
          data-cite-url="https://cisma.test/post/"
          data-cite-site="Cisma"
          data-cite-copied="Copiado"
          data-cite-error="Não foi possível copiar">
          <button class="article-cite__btn" type="button" data-cite-copy>Citar este artigo</button>
          <span class="article-cite__status" role="status"></span>
        </div>
      </footer>
    </article>
    <section class="article-signup" aria-label="Inscrição por e-mail">${newsletter}</section>
  </main>
  <footer class="site-footer">
    ${newsletter}
    <div class="site-footer__main">
      <div class="site-footer__brand">
        <a class="footer-logo" href="/" aria-label="Cisma, página inicial" translate="no">${LOGO_SVG}</a>
      </div>
      <nav class="site-footer__nav" aria-label="Editorias (rodapé)">
        <h2 class="site-footer__heading">Editorias</h2>
        <a href="/categoria/brasil/">Brasil</a>
        <a href="/categoria/mundo/">Mundo</a>
      </nav>
      <nav class="site-footer__nav" aria-label="Institucional (rodapé)">
        <h2 class="site-footer__heading">O Cisma</h2>
        <a href="/sobre/">Sobre</a>
        <a class="site-footer__rss" href="/rss/">RSS</a>
      </nav>
    </div>
    <p class="site-footer__legal">&copy; 2026 Cisma</p>
  </footer>
  <div class="reading-tools">
    <button class="reading-tools__toggle" id="reading-toggle" type="button" aria-label="Ajustes de leitura" aria-expanded="false" aria-controls="reading-panel">Aa</button>
    <div class="reading-tools__panel" id="reading-panel" role="dialog" aria-labelledby="reading-title" hidden>
      <h2 class="reading-tools__title" id="reading-title">Leitura</h2>
      <div class="reading-row" role="group" aria-labelledby="reading-size-label">
        <span class="reading-row__label" id="reading-size-label">Tamanho do texto</span>
        <div class="reading-pill">
          <button class="reading-pill__btn" type="button" data-step="scale" data-dir="-1" aria-label="Diminuir texto">−</button>
          <output class="reading-pill__value" data-step-value="scale" aria-live="polite"></output>
          <button class="reading-pill__btn" type="button" data-step="scale" data-dir="1" aria-label="Aumentar texto">+</button>
        </div>
      </div>
      <div class="reading-row" role="group" aria-labelledby="reading-width-label">
        <span class="reading-row__label" id="reading-width-label">Largura</span>
        <div class="reading-pill">
          <button class="reading-pill__btn" type="button" data-step="width" data-dir="-1" aria-label="Diminuir largura">−</button>
          <output class="reading-pill__value" data-step-value="width" aria-live="polite"></output>
          <button class="reading-pill__btn" type="button" data-step="width" data-dir="1" aria-label="Aumentar largura">+</button>
        </div>
      </div>
      <div class="reading-row" role="group" aria-labelledby="reading-spacing-label">
        <span class="reading-row__label" id="reading-spacing-label">Espaçamento</span>
        <div class="reading-pill">
          <button class="reading-pill__btn" type="button" data-step="spacing" data-dir="-1" aria-label="Diminuir espaçamento">−</button>
          <output class="reading-pill__value" data-step-value="spacing" aria-live="polite"></output>
          <button class="reading-pill__btn" type="button" data-step="spacing" data-dir="1" aria-label="Aumentar espaçamento">+</button>
        </div>
      </div>
      <div class="reading-tools__foot">
        <button class="reading-tools__reset" type="button" data-prefs-reset>Restaurar padrão</button>
        <div class="reading-tools__theme" role="group" aria-label="Tema">
          <button class="reading-tools__theme-btn" type="button" data-theme-set="light" aria-pressed="true">Claro</button>
          <span class="reading-tools__theme-sep" aria-hidden="true">·</span>
          <button class="reading-tools__theme-btn" type="button" data-theme-set="dark" aria-pressed="false">Escuro</button>
        </div>
      </div>
    </div>
  </div>
  <div class="visually-hidden" id="route-announcer" aria-live="polite" aria-atomic="true"></div>
</div>
</body></html>`;
}

async function waitForSettled(page) {
    await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.allSettled(document.getAnimations({ subtree: true }).map((a) => a.finished));
    });
}

async function loadPost(page, { theme, bodyClass = 'post-template' }) {
    const html = buildPostHtml({ theme, bodyClass });
    await page.route('https://cisma.test/**', (route) => route.fulfill({ contentType: 'text/html', body: html }));
    await page.goto('https://cisma.test/post/');
    await page.addScriptTag({ path: PREFS });
    await page.addStyleTag({ path: CSS });
    await page.addScriptTag({ path: JS });
    await waitForSettled(page);
}

for (const theme of ['light', 'dark']) {
    test.describe(`WCAG 2.2 AA synthetic (${theme})`, () => {
        test('post with table, footnotes, and newsletter box has zero violations', async ({ page, makeAxeBuilder }) => {
            await loadPost(page, { theme });
            const results = await makeAxeBuilder().analyze();
            expect(results.violations).toEqual([]);
        });

        test('dual visible newsletter boxes have zero violations and unique IDs', async ({ page, makeAxeBuilder }) => {
            await loadPost(page, { theme, bodyClass: 'tag-template' });
            await expect(page.locator('.newsletter-box')).toHaveCount(2);
            const results = await makeAxeBuilder().analyze();
            expect(results.violations).toEqual([]);
        });

        test('open Reading Panel has zero violations', async ({ page, makeAxeBuilder }) => {
            await loadPost(page, { theme });
            await page.getByRole('button', { name: 'Ajustes de leitura' }).click();
            await expect(page.getByRole('dialog', { name: 'Leitura' })).toBeVisible();
            await waitForSettled(page);
            const results = await makeAxeBuilder().analyze();
            expect(results.violations).toEqual([]);
        });

        test('open Drawer has zero violations', async ({ page, makeAxeBuilder }) => {
            await loadPost(page, { theme });
            await page.getByRole('button', { name: 'Menu', exact: true }).click();
            await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible();
            await waitForSettled(page);
            const results = await makeAxeBuilder().analyze();
            expect(results.violations).toEqual([]);
        });

        test('open footnote popover has zero violations', async ({ page, makeAxeBuilder }) => {
            await loadPost(page, { theme });
            await page.locator('sup.footnote-ref a').first().click();
            await expect(page.locator('[data-footnote-popover]')).toBeVisible();
            await waitForSettled(page);
            const results = await makeAxeBuilder().analyze();
            expect(results.violations).toEqual([]);
        });

        test('standalone error.hbs has zero violations', async ({ page, makeAxeBuilder }) => {
            const html = renderErrorTemplate({ theme, statusCode: 500 });
            await page.route('https://cisma.test/**', (route) => {
                const pathname = new URL(route.request().url()).pathname;
                if (pathname === '/assets/built/prefs.js') {
                    return route.fulfill({ contentType: 'application/javascript', body: readFileSync(PREFS) });
                }
                if (pathname === '/assets/built/screen.css') {
                    return route.fulfill({ contentType: 'text/css', body: readFileSync(CSS) });
                }
                if (pathname.startsWith('/assets/built/fonts/')) {
                    const fontPath = path.join(ROOT, 'theme', pathname.replace(/^\//, ''));
                    return route.fulfill({ contentType: 'font/woff2', body: readFileSync(fontPath) });
                }
                return route.fulfill({ contentType: 'text/html', body: html });
            });
            await page.goto('https://cisma.test/500/');
            await waitForSettled(page);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            const results = await makeAxeBuilder().analyze();
            expect(results.violations).toEqual([]);
        });
    });
}
