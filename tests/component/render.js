// Shared synthetic page mounting and cached built-asset fulfillment helpers for Layer 2 component tests.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
    ROOT,
    createGhostHandlebars,
    renderGhostTemplate,
    renderPartial,
    renderNewsletterBox,
    renderErrorHtml,
    renderCiteBlock,
} from '../helpers/ghost-hbs.mjs';

export {
    ROOT,
    createGhostHandlebars,
    renderGhostTemplate,
    renderPartial,
    renderNewsletterBox,
    renderErrorHtml,
    renderCiteBlock,
};

export const CSS = path.join(ROOT, 'theme/assets/built/screen.css');
export const JS = path.join(ROOT, 'theme/assets/built/main.js');
export const PREFS = path.join(ROOT, 'theme/assets/built/prefs.js');
export const MODULES_DIR = path.join(ROOT, 'theme/assets/js/modules');
export const ERROR_HBS = path.join(ROOT, 'theme/error.hbs');

const assetCache = new Map();

function readCachedAsset(filePath) {
    if (!assetCache.has(filePath)) assetCache.set(filePath, readFileSync(filePath));
    return assetCache.get(filePath);
}

/** Fulfill built theme assets, fonts, optional ES modules, and fallback HTML on https://cisma.test/**. */
export function fulfillBuiltAssets(route, { html = '', modules = false } = {}) {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/assets/built/prefs.js') {
        return route.fulfill({ contentType: 'application/javascript', body: readCachedAsset(PREFS) });
    }
    if (pathname === '/assets/built/main.js') {
        return route.fulfill({ contentType: 'application/javascript', body: readCachedAsset(JS) });
    }
    if (pathname === '/assets/built/screen.css') {
        return route.fulfill({ contentType: 'text/css', body: readCachedAsset(CSS) });
    }
    if (pathname.startsWith('/assets/built/fonts/')) {
        return route.fulfill({ contentType: 'font/woff2', body: readCachedAsset(path.join(ROOT, 'theme', pathname.slice(1))) });
    }
    if (modules && pathname.startsWith('/modules/')) {
        return route.fulfill({ contentType: 'application/javascript', body: readCachedAsset(path.join(MODULES_DIR, path.basename(pathname))) });
    }
    return route.fulfill({ contentType: 'text/html', body: html });
}

/** Wait until web fonts and active CSS animations have settled. */
export function waitForSettled(page) {
    return page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.allSettled(document.getAnimations({ subtree: true }).map((a) => a.finished));
    });
}

/** Build and mount a synthetic page with built theme assets on https://cisma.test. */
export async function mountSyntheticPage(page, {
    url = 'https://cisma.test/post/',
    lang = 'pt-BR',
    theme = 'light',
    headerMode = 'reading',
    bodyClass = 'post-template',
    title = 'Artigo de teste — Cisma',
    htmlAttrs = '',
    viewport = null,
    headerHtml = null,
    drawerHtml = null,
    articleAttrs = '',
    articleHeaderHtml = '<h1 class="article-title">Título de Teste</h1><p class="byline">Por Autor</p>',
    bodyHtml = '',
    articleFooterHtml = '',
    afterArticleHtml = '',
    mainHtml = null,
    footerHtml = '',
    withProgress = false,
    withDrawer = false,
    withReadingTools = false,
    withFooter = false,
    withAnnouncer = false,
    withPrefs = true,
    withMainJs = true,
    beforeMainJs = null,
    modules = false,
    settle = false,
    routeHtml = null,
} = {}) {
    if (viewport) await page.setViewportSize(viewport);

    const header = headerHtml ?? `<header class="hd" id="site-header"><div class="hd__row">${
        withDrawer ? '<div class="hd__side"><button class="icon-btn" id="menu-toggle" type="button" aria-label="Menu" aria-expanded="false" aria-controls="drawer">☰</button></div>' : ''
    }</div><nav class="hd__sections"></nav></header>`;
    const drawer = withDrawer && !header.includes('id="drawer"')
        ? (drawerHtml ?? '<div class="drawer" id="drawer" role="dialog" aria-modal="true" hidden><div class="drawer__scrim" data-drawer-close></div><div class="drawer__panel"><button class="drawer__close" type="button" data-drawer-close>✕</button></div></div>')
        : '';
    const mainInner = mainHtml ?? `
    <article class="article"${articleAttrs}>
      ${articleHeaderHtml ? `<header class="article-header">${articleHeaderHtml}</header>` : ''}
      <div class="article-content gh-content">${bodyHtml}</div>
      ${articleFooterHtml}
    </article>
    ${afterArticleHtml}`;

    const html = routeHtml ?? `<!DOCTYPE html>
<html lang="${lang}" data-header="${headerMode}"${withPrefs ? '' : ` data-theme="${theme}"`}${htmlAttrs ? ` ${htmlAttrs}` : ''}>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#faf6f1" />
  <title>${title}</title>
</head>
<body class="${bodyClass}">
<div class="site-wrapper">
  ${withProgress ? '<div class="reading-progress" id="reading-progress" aria-hidden="true"></div>' : ''}
  ${header}
  ${drawer}
  <main class="main-content" id="swup" tabindex="-1">${mainInner}</main>
  ${withFooter ? (footerHtml.trimStart().startsWith('<footer') ? footerHtml : `<footer class="site-footer">${footerHtml}</footer>`) : ''}
  ${withReadingTools ? renderPartial('site/reading-tools.hbs', { lang }) : ''}
  ${withAnnouncer ? '<div class="visually-hidden" id="route-announcer" aria-live="polite" aria-atomic="true"></div>' : ''}
</div>
</body></html>`;

    await page.route('https://cisma.test/**', (route) => fulfillBuiltAssets(route, { html, modules }));
    await page.goto(url);
    if (!routeHtml) {
        if (withPrefs) {
            await page.evaluate((t) => {
                if (t === 'dark') localStorage.setItem('cisma_leitura', JSON.stringify({ theme: 'dark' }));
                else localStorage.removeItem('cisma_leitura');
            }, theme);
            await page.addScriptTag({ path: PREFS });
        }
        await page.addStyleTag({ path: CSS });
        if (beforeMainJs) await beforeMainJs(page);
        if (withMainJs) await page.addScriptTag({ path: JS });
    }
    if (settle) await waitForSettled(page);
}

/** Shared synthetic article chrome preset used by layout, members, and citation specs. */
export function loadSyntheticArticlePage(page, { viewport = { width: 1280, height: 800 }, afterArticleHtml = '', ...opts } = {}) {
    return mountSyntheticPage(page, {
        viewport,
        withProgress: true,
        withDrawer: true,
        withReadingTools: true,
        withFooter: true,
        articleHeaderHtml: '<h1 class="article-title">Artigo</h1>',
        afterArticleHtml: `${afterArticleHtml}<section class="article-signup">${renderNewsletterBox()}</section>`,
        ...opts,
    });
}
