// Layer 2 synthetic component tests: Koenig dark mode contrast, members-forms PII guard,
// reading progress bar, Drawer scroll-lock, and 320px Reading Panel containment.
import { test, expect } from './fixtures.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CSS = path.join(ROOT, 'theme/assets/built/screen.css');
const JS = path.join(ROOT, 'theme/assets/built/main.js');
const PREFS = path.join(ROOT, 'theme/assets/built/prefs.js');
const NEWSLETTER_HBS = path.join(ROOT, 'theme/partials/site/newsletter-box.hbs');
const ERROR_HBS = path.join(ROOT, 'theme/error.hbs');
const PT_BR = JSON.parse(readFileSync(path.join(ROOT, 'theme/locales/pt-BR.json'), 'utf8'));

function renderNewsletterPartial() {
    return readFileSync(NEWSLETTER_HBS, 'utf8')
        .replace(/\{\{!--[\s\S]*?--\}\}/g, '')
        .replace(/\{\{#if @custom\.signup_heading\}\}[\s\S]*?\{\{else\}\}([\s\S]*?)\{\{\/if\}\}/g, '$1')
        .replace(/\{\{t "([^"]+)"\}\}/g, (_, key) => PT_BR[key] ?? key);
}

function renderErrorTemplate({ initialTheme = null, statusCode = 500, siteTitle = 'Cisma', siteUrl = 'https://cisma.test/' } = {}) {
    let html = readFileSync(ERROR_HBS, 'utf8').replace(/\{\{!--[\s\S]*?--\}\}/g, '');
    html = html.replace(
        /\{\{#if @custom\.initial_theme\}\}\{\{#match[\s\S]*?\{\{\/match\}\}\{\{else\}\}([\s\S]*?)\{\{\/if\}\}/g,
        (_, fallback) => {
            if (!initialTheme) return fallback;
            if (initialTheme === 'Dark') return 'dark';
            if (initialTheme === 'System') return 'system';
            return 'light';
        },
    );
    return html
        .replace(/\{\{> "site\/logo"\}\}/g, '<svg class="logo" aria-hidden="true"></svg>')
        .replace(/\{\{asset "([^"]+)"\}\}/g, (_, rel) => `/assets/${rel}`)
        .replace(/\{\{@site\.locale\}\}/g, 'pt-BR')
        .replace(/\{\{@site\.title\}\}/g, siteTitle)
        .replace(/\{\{@site\.url\}\}/g, siteUrl)
        .replace(/\{\{statusCode\}\}/g, String(statusCode))
        .replace(/\{\{t "\{title\}, home page" title=@site\.title\}\}/g, `${siteTitle}, página inicial`)
        .replace(/\{\{t "([^"]+)"\}\}/g, (_, key) => PT_BR[key] ?? key);
}

async function loadSyntheticPage(page, { theme = 'light', bodyHtml = '', articleFooterHtml = '', afterArticleHtml = '', footerHtml = '', panelRows = '', viewport = { width: 1280, height: 800 } } = {}) {
    await page.setViewportSize(viewport);
    const html = `<!DOCTYPE html>
<html lang="pt-BR" data-header="reading" data-theme-default="${theme}">
<head><meta charset="utf-8" /><meta name="theme-color" content="#faf6f1" /></head>
<body class="post-template">
<div class="site-wrapper">
  <div class="reading-progress" id="reading-progress" aria-hidden="true"></div>
  <header class="hd" id="site-header">
    <div class="hd__row">
      <div class="hd__side">
        <button class="icon-btn" id="menu-toggle" type="button" aria-label="Menu" aria-expanded="false" aria-controls="drawer">☰</button>
      </div>
    </div>
    <nav class="hd__sections"></nav>
  </header>
  <div class="drawer" id="drawer" role="dialog" aria-modal="true" hidden>
    <div class="drawer__scrim" data-drawer-close></div>
    <div class="drawer__panel"><button class="drawer__close" type="button" data-drawer-close>✕</button></div>
  </div>
  <main class="main-content" id="swup" tabindex="-1">
    <article class="article">
      <header class="article-header"><h1 class="article-title">Artigo</h1></header>
      <div class="article-content gh-content">${bodyHtml}</div>
      ${articleFooterHtml}
    </article>
    ${afterArticleHtml}
    <section class="article-signup">
      <div class="newsletter-box">
        <form data-members-form="subscribe" method="post" class="newsletter-form">
          <div class="newsletter-form-group">
            <input data-members-email type="email" name="email" required />
            <button type="submit"><span class="button-text">Inscrever-se</span></button>
          </div>
          <div class="message-error" role="alert"><span data-members-error>Erro</span></div>
        </form>
      </div>
    </section>
  </main>
  <footer class="site-footer">${footerHtml}</footer>
  <div class="reading-tools">
    <button class="reading-tools__toggle" id="reading-toggle" type="button" aria-expanded="false" aria-controls="reading-panel">Aa</button>
    <div class="reading-tools__panel" id="reading-panel" role="dialog" aria-labelledby="reading-title" hidden>
      <h2 class="reading-tools__title" id="reading-title">Leitura</h2>
      ${panelRows || '<button type="button" data-step="scale" data-dir="1">+</button>'}
      <div class="reading-tools__theme" role="group" aria-label="Tema">
        <button class="reading-tools__theme-btn" type="button" data-theme-set="light" aria-pressed="true">Claro</button>
        <button class="reading-tools__theme-btn" type="button" data-theme-set="dark" aria-pressed="false">Escuro</button>
      </div>
    </div>
  </div>
</div>
</body></html>`;
    await page.route('https://cisma.test/**', (route) => route.fulfill({ contentType: 'text/html', body: html }));
    await page.goto('https://cisma.test/post/');
    await page.addScriptTag({ path: PREFS });
    await page.addStyleTag({ path: CSS });
    await page.addScriptTag({ path: JS });
}

test('Koenig button and callout cards keep legible contrast in both light and dark themes', async ({ page }) => {
    for (const theme of ['light', 'dark']) {
        await loadSyntheticPage(page, {
            theme,
            bodyHtml: `
                <p>Texto comum com <a href="/x">link</a>.</p>
                <div class="kg-card kg-button-card"><a class="kg-btn kg-btn-accent" href="/cta">Ação</a></div>
                <div class="kg-card kg-callout-card kg-callout-card-white"><div class="kg-callout-text">Aviso importante.</div></div>
            `,
        });

        const btn = await page.locator('.kg-btn-accent').evaluate((el) => {
            const cs = getComputedStyle(el);
            return { color: cs.color, bg: cs.backgroundColor, dec: cs.textDecorationLine };
        });
        expect(btn.color, theme).not.toBe(btn.bg);
        expect(btn.dec, theme).toBe('none');

        const callout = await page.locator('.kg-callout-card').evaluate((el) => getComputedStyle(el).display);
        expect(callout, theme).toBe('block');
    }
});

test('members-forms blocks native submission and shows error when Portal is absent (zero PII leak)', async ({ page }) => {
    await loadSyntheticPage(page, { bodyHtml: '<p>Conteúdo.</p>' });
    await page.fill('.article-signup input[data-members-email]', 'leitor@example.org');
    await page.click('.article-signup button[type="submit"]');
    await expect(page.locator('.article-signup form')).toHaveClass(/\berror\b/);
    expect(page.url()).not.toContain('email=');
});

test('reading progress bar is fixed, visible, and updates transform on scroll', async ({ page }) => {
    await loadSyntheticPage(page, { bodyHtml: '<div style="height:3000px"><p>Texto longo</p></div>' });
    const bar = page.locator('#reading-progress');
    const metrics = await bar.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { pos: cs.position, height: el.getBoundingClientRect().height, ariaHidden: el.getAttribute('aria-hidden') };
    });
    expect(metrics.pos).toBe('fixed');
    expect(metrics.height).toBeGreaterThanOrEqual(3);
    expect(metrics.ariaHidden).toBe('true');

    await page.evaluate(() => window.scrollTo(0, 1200));
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const transform = await bar.evaluate((el) => el.style.transform);
    expect(transform).toMatch(/scaleX\(0\.[1-9]|scaleX\(1/);
});

test('320px mobile: Reading Panel fits inside viewport and Drawer locks scroll + marks siblings inert', async ({ page }) => {
    await loadSyntheticPage(page, {
        viewport: { width: 320, height: 640 },
        bodyHtml: '<p>Texto em tela estreita.</p>',
    });

    await page.click('#reading-toggle');
    const panelBox = await page.locator('#reading-panel').boundingBox();
    expect(panelBox.x).toBeGreaterThanOrEqual(0);
    expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(320.5);

    // Opening Drawer preempts Reading Panel, locks scroll, and sets inert on #swup
    await page.click('#menu-toggle');
    await expect(page.locator('html')).toHaveAttribute('data-scroll-lock', 'true');
    expect(await page.evaluate(() => document.getElementById('swup').inert)).toBe(true);
    await expect(page.locator('#reading-panel')).toHaveAttribute('data-open', 'false');

    await page.keyboard.press('Escape');
    await expect(page.locator('html')).not.toHaveAttribute('data-scroll-lock');
    expect(await page.evaluate(() => document.getElementById('swup').inert)).toBe(false);
});

test('360px landscape: Reading Panel fits inside viewport with internal scroll containment', async ({ page }) => {
    const rows = ['scale', 'width', 'spacing'].map((kind) => `
      <div class="reading-row">
        <span class="reading-row__label">${kind}</span>
        <div class="reading-pill">
          <button class="reading-pill__btn" type="button" data-step="${kind}" data-dir="-1">−</button>
          <output class="reading-pill__value" data-step-value="${kind}">100%</output>
          <button class="reading-pill__btn" type="button" data-step="${kind}" data-dir="1">+</button>
        </div>
      </div>`).join('');
    await loadSyntheticPage(page, {
        viewport: { width: 640, height: 360 },
        bodyHtml: '<p>Leitura em paisagem.</p>',
        panelRows: `${rows}<div class="reading-tools__foot"><button class="reading-tools__reset" type="button" data-prefs-reset>Restaurar padrão</button></div>`,
    });

    await page.click('#reading-toggle');
    const panel = page.locator('#reading-panel');
    const metrics = await panel.evaluate((el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return {
            top: r.top,
            bottom: r.bottom,
            maxHeight: cs.maxHeight,
            overflowY: cs.overflowY,
            overscroll: cs.overscrollBehavior,
        };
    });
    expect(metrics.maxHeight).not.toBe('none');
    expect(parseFloat(metrics.maxHeight)).toBeLessThanOrEqual(360);
    expect(metrics.overflowY).toBe('auto');
    expect(metrics.overscroll).toBe('contain');
    expect(metrics.top).toBeGreaterThanOrEqual(0);
    expect(metrics.bottom).toBeLessThanOrEqual(360);
});

test('dual newsletter-box instances avoid duplicate IDs, link clickable label, keep live regions mounted, and set aria-busy while loading', async ({ page }) => {
    const boxHtml = renderNewsletterPartial();
    await page.setViewportSize({ width: 1280, height: 800 });
    const html = `<!DOCTYPE html>
<html lang="pt-BR" data-header="reading" data-theme-default="light">
<head><meta charset="utf-8" /><meta name="theme-color" content="#faf6f1" /></head>
<body class="tag-template">
<div class="site-wrapper">
  <header class="hd" id="site-header"><div class="hd__row"></div><nav class="hd__sections"></nav></header>
  <main class="main-content" id="swup" tabindex="-1">
    <section class="article-signup">${boxHtml}</section>
  </main>
  <footer class="site-footer">${boxHtml}</footer>
</div>
</body></html>`;
    await page.route('https://cisma.test/**', (route) => route.fulfill({ contentType: 'text/html', body: html }));
    await page.goto('https://cisma.test/post/');
    await page.addScriptTag({ path: PREFS });
    await page.addStyleTag({ path: CSS });
    await page.addScriptTag({ path: JS });

    const duplicateIds = await page.evaluate(() => {
        const seen = new Set();
        const dupes = [];
        for (const el of document.querySelectorAll('[id]')) {
            if (seen.has(el.id)) dupes.push(el.id);
            seen.add(el.id);
        }
        return dupes;
    });
    expect(duplicateIds).toEqual([]);

    // Clicking the visible label text focuses the email input in both boxes
    for (const scope of ['.article-signup', '.site-footer']) {
        const labelText = page.locator(`${scope} label.newsletter-form__field .newsletter-form__label`);
        await expect(labelText).toBeVisible();
        await labelText.click();
        await expect(page.locator(`${scope} input[data-members-email]`)).toBeFocused();
    }

    // Live regions stay mounted and are NOT display: none when idle; no redundant aria-live on role="status"/"alert"
    const form = page.locator('.article-signup form[data-members-form]');
    const regions = await form.locator('.message-live').evaluateAll((els) => els.map((el) => ({
        role: el.getAttribute('role'),
        ariaLive: el.getAttribute('aria-live'),
        display: getComputedStyle(el).display,
    })));
    expect(regions).toEqual([
        { role: 'status', ariaLive: null, display: 'block' },
        { role: 'alert', ariaLive: null, display: 'block' },
    ]);

    // Loading state sets aria-busy="true" on form and submit button and blocks duplicate submit
    await form.evaluate((el) => el.classList.add('loading'));
    await expect(form).toHaveAttribute('aria-busy', 'true');
    await expect(form.locator('button[type="submit"]')).toHaveAttribute('aria-busy', 'true');
    const submitBlocked = await form.evaluate((el) => {
        const ev = new Event('submit', { bubbles: true, cancelable: true });
        el.dispatchEvent(ev);
        return ev.defaultPrevented;
    });
    expect(submitBlocked).toBe(true);

    // Error state removes aria-busy and displays live error text
    await form.evaluate((el) => { el.classList.remove('loading'); el.classList.add('error'); });
    await expect(form).not.toHaveAttribute('aria-busy');
    await expect(form.locator('.message-error')).toBeVisible();
    await expect(form.locator('[data-members-error]')).not.toBeEmpty();

    // Success state displays live success text
    await form.evaluate((el) => { el.classList.remove('error'); el.classList.add('success'); });
    await expect(form.locator('.message-success')).toBeVisible();
    await expect(form.locator('.message-success')).toContainText('Quase lá!');
});

test('switching Light and Dark themes syncs meta[name="theme-color"]', async ({ page }) => {
    await loadSyntheticPage(page, { theme: 'dark', bodyHtml: '<p>Tema inicial escuro.</p>' });
    const meta = page.locator('meta[name="theme-color"]');
    await expect(meta).toHaveAttribute('content', '#171311');

    await page.click('#reading-toggle');
    await page.click('[data-theme-set="light"]');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(meta).toHaveAttribute('content', '#faf6f1');

    await page.click('[data-theme-set="dark"]');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(meta).toHaveAttribute('content', '#171311');
});

test('error.hbs is standalone, carries data-theme-default safely without @custom, and syncs theme-color', async ({ page }) => {
    const raw = readFileSync(ERROR_HBS, 'utf8').replace(/\{\{!--[\s\S]*?--\}\}/g, '');
    expect(raw).not.toContain('{{!< default}}');
    expect(raw).not.toContain('{{#get');
    expect(raw).toContain('data-theme-default=');
    expect(raw).toContain('name="theme-color"');

    const rendered = renderErrorTemplate({ initialTheme: null, statusCode: 500 });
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
        return route.fulfill({ contentType: 'text/html', body: rendered });
    });
    await page.goto('https://cisma.test/500/');

    await expect(page.locator('html')).toHaveAttribute('data-theme-default', 'light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#faf6f1');
    await expect(page.locator('.error-page__code')).toHaveText('500');
});

test('imageless card leaves no empty media space across feed layouts', async ({ page }) => {
    const imagelessCard = (idx) => `
      <article class="card card--image" data-primary-tag="brasil">
        <div class="card__body">
          <p class="card__label">Brasil</p>
          <h2 class="card__title"><a class="card__title-link" href="/post-${idx}/">Título sem imagem ${idx}</a></h2>
          <p class="byline">Por Autora · 4 min</p>
        </div>
      </article>`;
    const gridLayouts = ['article-grid', 'article-grid--two', 'article-grid--four'];
    const listLayouts = ['article-list', 'article-list--alternating'];
    // Render 1 orphan card per grid layout so @container post-feed activates --card-cols: 7fr 5fr
    // (requiring .card__body:only-child { grid-column: 1 / -1 }), and 2 cards per list layout to cover row-reverse.
    const feedsHtml = [
        ...gridLayouts.map((cls) => `<div class="post-feed" data-layout="${cls}"><div class="${cls}">${imagelessCard(1)}</div></div>`),
        ...listLayouts.map((cls) => `<div class="post-feed" data-layout="${cls}"><div class="${cls}">${imagelessCard(1)}${imagelessCard(2)}</div></div>`),
    ].join('');

    await page.setViewportSize({ width: 1280, height: 800 });
    const html = `<!DOCTYPE html>
<html lang="pt-BR" data-header="masthead" data-theme-default="light">
<head><meta charset="utf-8" /><meta name="theme-color" content="#faf6f1" /></head>
<body class="tag-template">
<div class="site-wrapper">
  <header class="hd" id="site-header"><div class="hd__row"></div><nav class="hd__sections"></nav></header>
  <main class="main-content" id="swup" tabindex="-1">${feedsHtml}</main>
</div>
</body></html>`;
    await page.route('https://cisma.test/**', (route) => route.fulfill({ contentType: 'text/html', body: html }));
    await page.goto('https://cisma.test/categoria/brasil/');
    await page.addScriptTag({ path: PREFS });
    await page.addStyleTag({ path: CSS });
    await page.addScriptTag({ path: JS });

    for (const cls of [...gridLayouts, ...listLayouts]) {
        const feed = page.locator(`.post-feed[data-layout="${cls}"]`);
        const feedWidth = await feed.evaluate((el) => el.getBoundingClientRect().width);
        expect(feedWidth, `${cls}: .post-feed container width >= 60.5rem`).toBeGreaterThanOrEqual(968);

        const cards = feed.locator('.card');
        await expect(cards.locator('.card__media'), cls).toHaveCount(0);
        const metrics = await cards.evaluateAll((els) => els.map((card) => {
            const cardRect = card.getBoundingClientRect();
            const bodyRect = card.querySelector('.card__body').getBoundingClientRect();
            const cardStyle = getComputedStyle(card);
            return {
                cardWidth: cardRect.width,
                bodyWidth: bodyRect.width,
                leftGap: Math.abs(bodyRect.left - cardRect.left),
                cardCols: cardStyle.getPropertyValue('--card-cols').trim(),
                tracks: cardStyle.gridTemplateColumns.trim().split(/\s+/).length,
            };
        }));
        for (const m of metrics) {
            if (gridLayouts.includes(cls)) {
                expect(m.cardCols, `${cls}: orphan --card-cols rule active`).toContain('7fr');
                expect(m.tracks, `${cls}: card grid has 2 tracks`).toBe(2);
            }
            expect(m.leftGap, `${cls}: left gap`).toBeLessThanOrEqual(1);
            expect(m.cardWidth - m.bodyWidth, `${cls}: unused width`).toBeLessThanOrEqual(1);
        }
    }
});

test('citation button copies ABNT string, updates mounted live region, and is idempotent across Swup re-init', async ({ page }) => {
    await loadSyntheticPage(page, {
        bodyHtml: '<p>Parágrafo de teste.</p>',
        articleFooterHtml: `
            <footer class="article-footer" data-article-url="https://cisma.test/artigo/">
                <div class="article-cite"
                    data-cite-title="Notas sobre o método"
                    data-cite-authors="Ana Lima"
                    data-cite-date="2026-05-03"
                    data-cite-url="https://cisma.test/artigo/"
                    data-cite-site="Cisma"
                    data-cite-copied="Copiado"
                    data-cite-error="Não foi possível copiar">
                    <button class="article-cite__btn" type="button" data-cite-copy>Citar este artigo</button>
                    <span class="article-cite__status" role="status"></span>
                </div>
            </footer>`,
    });

    await page.evaluate(() => {
        window.__copied = [];
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {
                writeText: async (text) => { window.__copied.push(text); },
            },
        });
    });

    // Re-execute main.js bundle to simulate Swup content:replace re-running initPage()
    await page.addScriptTag({ path: JS });

    const btn = page.locator('[data-cite-copy]');
    const status = page.locator('.article-cite__status[role="status"]');
    expect(await status.evaluate((el) => getComputedStyle(el).display)).not.toBe('none');

    await btn.click();
    await expect(status).toHaveText('Copiado');
    const copied = await page.evaluate(() => window.__copied);
    expect(copied).toHaveLength(1);
    expect(copied[0]).toMatch(
        /^LIMA, Ana\. Notas sobre o método\. Cisma, 03 maio 2026\. Disponível em: <https:\/\/cisma\.test\/artigo\/>\. Acesso em: \d{2} [a-zç.]+ \d{4}\.$/,
    );

    // Fallback failure path when clipboard rejects and execCommand returns false
    await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {
                writeText: async () => { throw new Error('denied'); },
            },
        });
        document.execCommand = () => false;
    });
    await btn.click();
    await expect(status).toHaveText('Não foi possível copiar');
});

test('article footer centers secondary tags and centers citation control beneath author box with hairline rule', async ({ page }) => {
    await loadSyntheticPage(page, {
        bodyHtml: '<p>Parágrafo de teste.</p>',
        articleFooterHtml: `
            <footer class="article-footer" data-article-url="https://cisma.test/artigo/">
                <nav class="article-tags" aria-label="Assuntos do texto">
                    <ul><li><a href="/categoria/traducoes/">Traduções</a></li></ul>
                </nav>
                <section class="author-box" aria-label="Sobre Ana Lima">
                    <div class="author-box__body"><h2 class="author-box__name"><a href="/autor/ana-lima/">Ana Lima</a></h2></div>
                </section>
                <div class="article-cite"
                    data-cite-title="Artigo"
                    data-cite-authors="Ana Lima"
                    data-cite-date="2026-05-03"
                    data-cite-url="https://cisma.test/artigo/"
                    data-cite-site="Cisma"
                    data-cite-copied="Copiado"
                    data-cite-error="Não foi possível copiar">
                    <button class="article-cite__btn" type="button" data-cite-copy>Citar este artigo</button>
                    <span class="article-cite__status" role="status"></span>
                </div>
            </footer>`,
    });

    const layout = await page.evaluate(() => {
        const footer = document.querySelector('.article-footer').getBoundingClientRect();
        const tagsList = document.querySelector('.article-tags ul');
        const author = document.querySelector('.author-box').getBoundingClientRect();
        const citeEl = document.querySelector('.article-cite');
        const cite = citeEl.getBoundingClientRect();
        const btn = document.querySelector('.article-cite__btn').getBoundingClientRect();
        return {
            tagsJustify: getComputedStyle(tagsList).justifyContent,
            citeBorderTop: parseFloat(getComputedStyle(citeEl).borderTopWidth),
            citeBelowAuthor: cite.top >= author.bottom - 1,
            btnCenterDelta: Math.abs((btn.left + btn.right) / 2 - (footer.left + footer.right) / 2),
        };
    });
    expect(layout.tagsJustify).toBe('center');
    expect(layout.citeBorderTop).toBe(1);
    expect(layout.citeBelowAuthor).toBe(true);
    expect(layout.btnCenterDelta).toBeLessThanOrEqual(1);
});

test('print media hides chrome/controls and preserves article prose, footnotes, and references', async ({ page }) => {
    await loadSyntheticPage(page, {
        theme: 'dark',
        bodyHtml: `
            <p>Texto com nota[1] e <a href="https://example.org/fonte">referência externa</a>.</p>
            <div class="kg-card kg-button-card"><a class="kg-btn kg-btn-accent" href="https://example.org/cta">Ação</a></div>
            <figure class="kg-card kg-bookmark-card"><a class="kg-bookmark-container" href="https://example.org/bookmark">Bookmark</a></figure>
            <p><a href="https://example.org/image-link"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="Ilustração" /></a></p>
            <div class="kg-card kg-signup-card kg-style-accent"><p>Assine</p></div>
            <p>[1]: Nota explicativa preservada na impressão.</p>
            <h2>Referências</h2>
            <ul><li>SILVA, Maria. Ensaio. 2026.</li></ul>`,
        articleFooterHtml: `
            <footer class="article-footer" data-article-url="https://cisma.test/post/">
                <div class="article-cite"
                    data-cite-title="Artigo"
                    data-cite-authors="Ana Lima"
                    data-cite-date="2026-05-03"
                    data-cite-url="https://cisma.test/post/"
                    data-cite-site="Cisma"
                    data-cite-copied="Copiado"
                    data-cite-error="Não foi possível copiar">
                    <button class="article-cite__btn" type="button" data-cite-copy>Citar este artigo</button>
                    <span class="article-cite__status" role="status"></span>
                </div>
            </footer>`,
        afterArticleHtml: `
            <section class="more" aria-label="Leia também"><h2>Leia também</h2></section>`,
    });

    // Simulate enlarged Reading Panel typography before printing
    await page.evaluate(() => {
        document.documentElement.style.setProperty('--font-scale', '1.5');
        document.documentElement.style.setProperty('--space-scale', '1.25');
    });

    // Open footnote popover so we also verify print hides [data-footnote-popover]
    await page.locator('sup.footnote-ref a').first().click();
    await expect(page.locator('[data-footnote-popover]')).toBeVisible();

    await page.emulateMedia({ media: 'print' });

    for (const sel of ['.hd', '.reading-tools', '.reading-progress', '.article-signup', '.kg-signup-card', '.more', '.site-footer', '.article-cite', '[data-footnote-popover]']) {
        await expect(page.locator(sel), sel).toBeHidden();
    }
    for (const sel of ['.article-title', '.article-content', '.footnotes', '.references']) {
        await expect(page.locator(sel), sel).toBeVisible();
    }

    const proseTypography = await page.locator('.article-content > p').first().evaluate((el) => {
        const cs = getComputedStyle(el);
        return { fontSize: parseFloat(cs.fontSize), lineHeight: parseFloat(cs.lineHeight) };
    });
    expect(proseTypography.fontSize).toBeCloseTo((11 * 96) / 72, 1);
    expect(proseTypography.lineHeight).toBeCloseTo(proseTypography.fontSize * 1.5, 1);

    const btnStyles = await page.locator('.kg-btn-accent').evaluate((el) => {
        const cs = getComputedStyle(el);
        return {
            color: cs.color,
            bg: cs.backgroundColor,
            borderTopWidth: cs.borderTopWidth,
            borderTopStyle: cs.borderTopStyle,
            borderTopColor: cs.borderTopColor,
            transitionDuration: cs.transitionDuration,
        };
    });
    expect(btnStyles.color).toBe('rgb(0, 0, 0)');
    expect(btnStyles.bg).toBe('rgba(0, 0, 0, 0)');
    expect(btnStyles.borderTopWidth).toBe('1px');
    expect(btnStyles.borderTopStyle).toBe('solid');
    expect(btnStyles.borderTopColor).toBe('rgb(0, 0, 0)');
    expect(btnStyles.transitionDuration).toBe('0s');

    const linkAfter = await page.locator('.article-content a[href="https://example.org/fonte"]').evaluate(
        (el) => getComputedStyle(el, '::after').content,
    );
    expect(linkAfter).toContain('https://example.org/fonte');

    const bookmarkAfter = await page.locator('.article-content .kg-bookmark-container').evaluate(
        (el) => getComputedStyle(el, '::after').content,
    );
    expect(bookmarkAfter).toBe('none');

    const imageLinkAfter = await page.locator('.article-content a[href="https://example.org/image-link"]').evaluate(
        (el) => getComputedStyle(el, '::after').content,
    );
    expect(imageLinkAfter).toBe('none');

    const footerAfter = await page.locator('.article-footer').evaluate(
        (el) => getComputedStyle(el, '::after').content,
    );
    expect(footerAfter).toContain('https://cisma.test/post/');
});
