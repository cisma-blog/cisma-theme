// Layer 2 synthetic component tests: Koenig dark mode contrast, members-forms PII guard,
// reading progress bar, Drawer scroll-lock, 320px Reading Panel containment, and lang="en" localization.
import { test, expect } from './fixtures.js';
import { readFileSync } from 'node:fs';
import {
    JS,
    ERROR_HBS,
    renderNewsletterBox,
    renderErrorHtml,
    renderCiteBlock,
    renderGhostTemplate,
    mountSyntheticPage,
} from './render.js';

const loadSyntheticPage = (page, { viewport = { width: 1280, height: 800 }, afterArticleHtml = '', ...opts } = {}) =>
    mountSyntheticPage(page, {
        viewport,
        withProgress: true,
        withDrawer: true,
        withReadingTools: true,
        withFooter: true,
        articleHeaderHtml: '<h1 class="article-title">Artigo</h1>',
        afterArticleHtml: `${afterArticleHtml}<section class="article-signup">${renderNewsletterBox()}</section>`,
        ...opts,
    });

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
        expect(await page.locator('.kg-callout-card').evaluate((el) => getComputedStyle(el).display), theme).toBe('block');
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
    expect(await bar.evaluate((el) => el.style.transform)).toMatch(/scaleX\(0\.[1-9]|scaleX\(1/);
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

    await page.click('#menu-toggle');
    await expect(page.locator('html')).toHaveAttribute('data-scroll-lock', 'true');
    expect(await page.evaluate(() => document.getElementById('swup').inert)).toBe(true);
    await expect(page.locator('#reading-panel')).toHaveAttribute('data-open', 'false');

    await page.keyboard.press('Escape');
    await expect(page.locator('html')).not.toHaveAttribute('data-scroll-lock');
    expect(await page.evaluate(() => document.getElementById('swup').inert)).toBe(false);
});

test('360px landscape: Reading Panel fits inside viewport with internal scroll containment', async ({ page }) => {
    await loadSyntheticPage(page, {
        viewport: { width: 640, height: 360 },
        bodyHtml: '<p>Leitura em paisagem.</p>',
    });

    await page.click('#reading-toggle');
    const metrics = await page.locator('#reading-panel').evaluate((el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, maxHeight: cs.maxHeight, overflowY: cs.overflowY, overscroll: cs.overscrollBehavior };
    });
    expect(metrics.maxHeight).not.toBe('none');
    expect(parseFloat(metrics.maxHeight)).toBeLessThanOrEqual(360);
    expect(metrics.overflowY).toBe('auto');
    expect(metrics.overscroll).toBe('contain');
    expect(metrics.top).toBeGreaterThanOrEqual(0);
    expect(metrics.bottom).toBeLessThanOrEqual(360);
});

test('dual newsletter-box instances avoid duplicate IDs, link clickable label, keep live regions mounted, and set aria-busy while loading', async ({ page }) => {
    const boxHtml = renderNewsletterBox();
    await mountSyntheticPage(page, {
        viewport: { width: 1280, height: 800 },
        bodyClass: 'tag-template',
        withFooter: true,
        mainHtml: `<section class="article-signup">${boxHtml}</section>`,
        footerHtml: boxHtml,
    });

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

    for (const scope of ['.article-signup', '.site-footer']) {
        const labelText = page.locator(`${scope} label.newsletter-form__field .newsletter-form__label`);
        await expect(labelText).toBeVisible();
        await labelText.click();
        await expect(page.locator(`${scope} input[data-members-email]`)).toBeFocused();
    }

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

    await form.evaluate((el) => el.classList.add('loading'));
    await expect(form).toHaveAttribute('aria-busy', 'true');
    await expect(form.locator('button[type="submit"]')).toHaveAttribute('aria-busy', 'true');
    expect(await form.evaluate((el) => {
        const ev = new Event('submit', { bubbles: true, cancelable: true });
        el.dispatchEvent(ev);
        return ev.defaultPrevented;
    })).toBe(true);

    await form.evaluate((el) => { el.classList.remove('loading'); el.classList.add('error'); });
    await expect(form).not.toHaveAttribute('aria-busy');
    await expect(form.locator('.message-error')).toBeVisible();
    await expect(form.locator('[data-members-error]')).not.toBeEmpty();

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

    await mountSyntheticPage(page, {
        url: 'https://cisma.test/500/',
        routeHtml: renderErrorHtml({ initialTheme: null, statusCode: 500, siteUrl: 'http://localhost:2368' }),
    });

    await expect(page.locator('html')).toHaveAttribute('data-theme-default', 'light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#faf6f1');
    await expect(page.locator('.error-page__code')).toHaveText('500');
});

test('imageless card leaves no empty media space across feed layouts', async ({ page }) => {
    const imagelessCard = (idx) => `
      <article class="card card--image">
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

    await mountSyntheticPage(page, {
        url: 'https://cisma.test/categoria/brasil/',
        viewport: { width: 1280, height: 800 },
        headerMode: 'masthead',
        bodyClass: 'tag-template',
        mainHtml: feedsHtml,
    });

    for (const cls of [...gridLayouts, ...listLayouts]) {
        const feed = page.locator(`.post-feed[data-layout="${cls}"]`);
        expect(await feed.evaluate((el) => el.getBoundingClientRect().width), `${cls}: .post-feed container width >= 60.5rem`).toBeGreaterThanOrEqual(968);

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
        articleFooterHtml: `<footer class="article-footer" data-article-url="https://cisma.test/artigo/">${
            renderCiteBlock({ title: 'Notas sobre o método' })
        }</footer>`,
    });

    await page.evaluate(() => {
        window.__copied = [];
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: async (text) => { window.__copied.push(text); } },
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

    await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: async () => { throw new Error('denied'); } },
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
                ${renderCiteBlock()}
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
        articleFooterHtml: `<footer class="article-footer" data-article-url="https://cisma.test/post/">${
            renderCiteBlock({ url: 'https://cisma.test/post/' })
        }</footer>`,
        afterArticleHtml: '<section class="more" aria-label="Leia também"><h2>Leia também</h2></section>',
    });

    await page.evaluate(() => {
        document.documentElement.style.setProperty('--font-scale', '1.5');
        document.documentElement.style.setProperty('--space-scale', '1.25');
    });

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
    expect(btnStyles).toEqual({
        color: 'rgb(0, 0, 0)',
        bg: 'rgba(0, 0, 0, 0)',
        borderTopWidth: '1px',
        borderTopStyle: 'solid',
        borderTopColor: 'rgb(0, 0, 0)',
        transitionDuration: '0s',
    });

    expect(await page.locator('.article-content a[href="https://example.org/fonte"]').evaluate((el) => getComputedStyle(el, '::after').content)).toContain('https://example.org/fonte');
    expect(await page.locator('.article-content .kg-bookmark-container').evaluate((el) => getComputedStyle(el, '::after').content)).toBe('none');
    expect(await page.locator('.article-content a[href="https://example.org/image-link"]').evaluate((el) => getComputedStyle(el, '::after').content)).toBe('none');
    expect(await page.locator('.article-footer').evaluate((el) => getComputedStyle(el, '::after').content)).toContain('https://cisma.test/post/');
});

test('members-forms restores footer proxyErr.textContent after a relayed error', async ({ page }) => {
    const boxHtml = renderNewsletterBox();
    await mountSyntheticPage(page, {
        viewport: { width: 1280, height: 800 },
        withFooter: true,
        mainHtml: '',
        footerHtml: boxHtml,
    });

    const result = await page.evaluate(async (signupHtml) => {
        const swup = document.getElementById('swup');
        const section = document.createElement('section');
        section.className = 'article-signup';
        section.innerHTML = signupHtml;
        swup.append(section);
        await new Promise((r) => queueMicrotask(r));

        const proxy = document.querySelector('.site-footer form[data-members-form]');
        const source = document.querySelector('.article-signup form[data-members-form]');
        const proxyErr = proxy.querySelector('[data-members-error]');
        const sourceErr = source.querySelector('[data-members-error]');
        source.querySelector('input[data-members-email]').value = 'reader@example.org';

        proxyErr.textContent = 'Original footer error';
        proxy.classList.add('error');
        await new Promise((r) => queueMicrotask(r));

        proxy.addEventListener('submit', (e) => {
            e.preventDefault();
            proxy.classList.add('loading');
            queueMicrotask(() => {
                proxyErr.textContent = 'Relayed error from Portal';
                proxy.classList.remove('loading');
                proxy.classList.add('error');
            });
        });

        source.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, 30));

        return {
            proxyErrorText: proxyErr.textContent,
            proxyHasErrorClass: proxy.classList.contains('error'),
            sourceErrorText: sourceErr.textContent,
            sourceHasErrorClass: source.classList.contains('error'),
            hasRelayedAttr: source.hasAttribute('data-relayed'),
        };
    }, boxHtml);

    expect(result).toEqual({
        proxyErrorText: 'Original footer error',
        proxyHasErrorClass: true,
        sourceErrorText: 'Relayed error from Portal',
        sourceHasErrorClass: true,
        hasRelayedAttr: false,
    });
});

test('citation button clears and re-sets status text via rAF on double-click', async ({ page }) => {
    await loadSyntheticPage(page, {
        bodyHtml: '<p>Parágrafo de teste.</p>',
        articleFooterHtml: `<footer class="article-footer" data-article-url="https://cisma.test/artigo/">${
            renderCiteBlock({ title: 'Notas sobre o método' })
        }</footer>`,
    });

    await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: async () => {} },
        });
        window.__rafQueue = [];
        window.requestAnimationFrame = (cb) => {
            window.__rafQueue.push(cb);
            return window.__rafQueue.length;
        };
    });

    const btn = page.locator('[data-cite-copy]');
    const status = page.locator('.article-cite__status[role="status"]');

    await btn.click();
    expect(await status.textContent()).toBe('');
    await page.evaluate(() => {
        window.__rafQueue.splice(0).forEach((cb) => cb(performance.now()));
    });
    await expect(status).toHaveText('Copiado');

    await btn.click();
    expect(await status.textContent()).toBe('');
    expect(await page.evaluate(() => window.__rafQueue.length)).toBe(1);
    await page.evaluate(() => {
        window.__rafQueue.splice(0).forEach((cb) => cb(performance.now()));
    });
    await expect(status).toHaveText('Copiado');
});

test('header.js in reading mode does not write inline --p or schedule rAF on scroll', async ({ page }) => {
    await mountSyntheticPage(page, {
        url: 'https://cisma.test/categoria/brasil/',
        viewport: { width: 1280, height: 800 },
        bodyClass: 'tag-template',
        htmlAttrs: 'style="--p: 0.5"',
        mainHtml: '<div style="height:2400px"><p>Lista.</p></div>',
    });

    const result = await page.evaluate(async () => {
        const inlineAfterInit = document.documentElement.style.getPropertyValue('--p');
        let rafCalls = 0;
        const origRaf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (cb) => {
            rafCalls++;
            return origRaf(cb);
        };
        window.dispatchEvent(new Event('scroll'));
        await new Promise((r) => origRaf(() => origRaf(r)));
        return {
            inlineAfterInit,
            inlineAfterScroll: document.documentElement.style.getPropertyValue('--p'),
            computedP: getComputedStyle(document.documentElement).getPropertyValue('--p').trim(),
            rafCalls,
        };
    });

    expect(result).toEqual({
        inlineAfterInit: '',
        inlineAfterScroll: '',
        computedP: '1',
        rafCalls: 0,
    });
});

test('lang="en" localizes header.js date format and all three CSS :lang(en) rules', async ({ page }) => {
    await mountSyntheticPage(page, {
        lang: 'en',
        headerMode: 'masthead',
        headerHtml: '<header class="hd" id="site-header"><div class="hd__row"></div><div class="hd__meta"><time class="hd__date"></time></div><nav class="hd__sections"></nav></header>',
        articleHeaderHtml: `
            <h1 class="article-title">English test</h1>
            <p class="byline"><span class="byline__orig">Alice Smith</span><span class="byline__orig">Bob Jones</span></p>`,
        bodyHtml: `
            <div class="kg-card kg-callout-card"><div class="kg-callout-text">Callout body.</div></div>
            <div class="footnotes"><ol class="footnotes-list"><li id="fn-1">Native note.</li></ol></div>`,
    });

    const result = await page.evaluate(() => {
        const dateEl = document.querySelector('.hd__date');
        const [y, m, d] = dateEl.dateTime.split('-').map(Number);
        const expectedDate = new Intl.DateTimeFormat('en', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        }).format(new Date(y, m - 1, d));

        const bylineJoin = getComputedStyle(document.querySelectorAll('.byline__orig')[1], '::before').content;
        const calloutLabel = getComputedStyle(document.querySelector('.kg-callout-card'), '::before').content;

        // Evaluate CSS :lang(en) fallback rule on a native .footnotes block lacking .footnotes__title
        const nativeFootnotes = document.createElement('div');
        nativeFootnotes.className = 'footnotes';
        nativeFootnotes.innerHTML = '<ol class="footnotes-list"><li>Untouched native note.</li></ol>';
        document.querySelector('.article-content').append(nativeFootnotes);
        const footnotesLabel = getComputedStyle(nativeFootnotes, '::before').content;

        return {
            dateText: dateEl.textContent,
            expectedDate,
            bylineJoin,
            calloutLabel,
            footnotesLabel,
        };
    });

    expect(result.dateText).toBe(result.expectedDate);
    expect(result.bylineJoin).toBe('" and "');
    expect(result.calloutLabel).toBe('"Note"');
    expect(result.footnotesLabel).toBe('"Notes"');
});

test('Fediverse Phase 1: footer.hbs and drawer.hbs render guarded rel="me noopener" Mastodon link beside RSS only when @site.mastodon is set', async ({ page }) => {
    const cases = [
        { mastodon: null, expectedHref: null },
        { mastodon: 'mastodon.social/@cisma', expectedHref: 'https://mastodon.social/@cisma' },
        { mastodon: 'https://mastodon.social/@cisma', expectedHref: 'https://mastodon.social/@cisma' },
        { mastodon: 'http://insecure.example/@cisma', expectedHref: null },
        { mastodon: 'javascript:alert(1)', expectedHref: null },
        { mastodon: '//evil.example/@cisma', expectedHref: null },
    ];

    for (const { mastodon, expectedHref } of cases) {
        const footerHtml = renderGhostTemplate('partials/site/footer.hbs', { site: { mastodon } });
        const drawerHtml = renderGhostTemplate('partials/site/drawer.hbs', { site: { mastodon } });
        await page.setContent(`<body>${footerHtml}${drawerHtml}</body>`);

        for (const [scope, cls] of [['.site-footer', '.site-footer__mastodon'], ['.drawer', '.drawer__mastodon']]) {
            const link = page.locator(`${scope} ${cls}`);
            if (expectedHref) {
                await expect(link, `${scope} for ${mastodon}`).toHaveCount(1);
                await expect(link).toHaveText('Mastodon');
                await expect(link).toHaveAttribute('href', expectedHref);
                await expect(link).toHaveAttribute('rel', 'me noopener');
                await expect(link.locator('svg')).toHaveCount(0);
            } else {
                await expect(link, `${scope} for ${mastodon}`).toHaveCount(0);
            }
        }
    }
});

test('Fediverse Phase 1: author.hbs renders guarded rel="me noopener" Mastodon link only when author.mastodon is set (no site fallback)', async ({ page }) => {
    const cases = [
        { mastodon: null, expectedHref: null },
        { mastodon: 'social.example/@elena', expectedHref: 'https://social.example/@elena' },
        { mastodon: 'https://social.example/@elena', expectedHref: 'https://social.example/@elena' },
        { mastodon: 'http://insecure.example/@elena', expectedHref: null },
        { mastodon: 'javascript:alert(1)', expectedHref: null },
        { mastodon: '//evil.example/@elena', expectedHref: null },
    ];

    for (const { mastodon, expectedHref } of cases) {
        const html = renderGhostTemplate('author.hbs', {
            site: { mastodon: 'mastodon.social/@cisma' },
            data: {
                author: { name: 'Elena Silva', mastodon },
                pagination: { total: 3, page: 1, pages: 1 },
                posts: [],
            },
        });
        await page.setContent(`<body>${html}</body>`);

        const link = page.locator('.author-hero__meta a[rel~="me"]');
        if (expectedHref) {
            await expect(link, `author.mastodon=${mastodon}`).toHaveCount(1);
            await expect(link).toHaveText('Mastodon');
            await expect(link).toHaveAttribute('href', expectedHref);
            await expect(link).toHaveAttribute('rel', 'me noopener');
        } else {
            await expect(link, `author.mastodon=${mastodon}`).toHaveCount(0);
        }
    }
});

test('Fediverse Phase 1: post.hbs emits SSR <meta name="fediverse:creator"> into default.hbs head_meta slot for valid #fediverse-* internal tags', async () => {
    const renderPost = (tags) => renderGhostTemplate('post.hbs', {
        layout: 'default.hbs',
        context: ['post'],
        data: {
            post: {
                title: 'Artigo de teste',
                url: 'https://cisma.test/artigo/',
                authors: [{ name: 'Ana Lima', url: '/autor/ana-lima/' }],
                tags,
            },
        },
    });

    const withValid = renderPost([
        { name: 'Mundo', visibility: 'public' },
        { name: '#fediverse-carolina', visibility: 'internal', description: '@carolina@mastodon.social' },
    ]);
    expect(withValid).toContain('<meta name="fediverse:creator" content="@carolina@mastodon.social" />');
    expect(withValid.indexOf('built/prefs.js')).toBeLessThan(withValid.indexOf('fediverse:creator'));
    expect(withValid.indexOf('fediverse:creator')).toBeLessThan(withValid.indexOf('built/main.js'));

    const withMultipleAndQuote = renderPost([
        { name: '#fediverse-a', visibility: 'internal', description: '@a@one.example' },
        { name: '#fediverse-b', visibility: 'internal', description: '@b@two.example" onclick="x' },
    ]);
    expect(withMultipleAndQuote).toContain('<meta name="fediverse:creator" content="@a@one.example" />');
    expect(withMultipleAndQuote).toContain('<meta name="fediverse:creator" content="@b@two.example&quot; onclick&#x3D;&quot;x" />');

    for (const invalidTags of [
        [{ name: 'Mundo', visibility: 'public', description: '@public@mastodon.social' }],
        [{ name: '#fediverse-empty', visibility: 'internal', description: '' }],
        [{ name: '#fediverse-noat', visibility: 'internal', description: 'user@mastodon.social' }],
        [{ name: '#fediverse-nodot', visibility: 'internal', description: '@incomplete' }],
        [{ name: '#fonte-ingles', visibility: 'internal', description: '@ignored@mastodon.social' }],
    ]) {
        expect(renderPost(invalidTags)).not.toContain('fediverse:creator');
    }
});

test('GoatCounter script is emitted for production URLs and omitted on localhost/127.0.0.1 in default.hbs and error.hbs', () => {
    for (const tpl of ['default.hbs', 'error.hbs']) {
        const prod = renderGhostTemplate(tpl, { site: { url: 'https://cisma.blog' } });
        expect(prod, `${tpl} prod`).toContain('<script data-goatcounter="https://cisma.blog/count" async src="/count.js"></script>');
        expect(prod.indexOf('</body>'), `${tpl} before </body>`).toBeGreaterThan(prod.indexOf('data-goatcounter'));
        if (tpl === 'default.hbs') {
            expect(prod.indexOf('data-goatcounter'), 'outside #swup').toBeGreaterThan(prod.indexOf('</main>'));
        }

        for (const localUrl of ['http://localhost:2368', 'http://127.0.0.1:2368']) {
            const local = renderGhostTemplate(tpl, { site: { url: localUrl } });
            expect(local, `${tpl} ${localUrl}`).not.toContain('data-goatcounter');
            expect(local, `${tpl} ${localUrl}`).not.toContain('/count.js');
        }
    }
});

test('Swup page:view calls window.goatcounter.count({ path }) on soft navigation only and no-ops cleanly when absent', async ({ page }) => {
    const htmlFor = (pathname, heading) => `<!DOCTYPE html>
<html lang="pt-BR" data-header="reading" data-theme-default="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#faf6f1" />
  <title>${heading} — Cisma</title>
  <link rel="stylesheet" href="/assets/built/screen.css?v=1" />
</head>
<body class="post-template">
<div class="site-wrapper">
  <main class="main-content transition-fade" id="swup" tabindex="-1">
    <h1>${heading}</h1>
    <a id="nav-next" href="${pathname === '/post/' ? '/textos/' : '/post/'}">Ir</a>
  </main>
  <div class="visually-hidden" id="route-announcer" aria-live="polite" aria-atomic="true"></div>
</div>
</body></html>`;

    await page.route('https://cisma.test/**', (route) => {
        const pathname = new URL(route.request().url()).pathname;
        if (pathname === '/assets/built/screen.css') return route.fulfill({ contentType: 'text/css', body: '' });
        if (pathname === '/textos/') return route.fulfill({ contentType: 'text/html', body: htmlFor('/textos/', 'Todos os textos') });
        return route.fulfill({ contentType: 'text/html', body: htmlFor('/post/', 'Artigo inicial') });
    });

    await page.goto('https://cisma.test/post/');
    await page.evaluate(() => {
        window.__gcCalls = [];
        window.goatcounter = { count: (opts) => window.__gcCalls.push(opts) };
    });
    await page.addScriptTag({ path: JS });
    await page.waitForFunction(() => document.documentElement.classList.contains('swup-enabled'));

    // Initial load must not call goatcounter.count (handled by /count.js itself)
    expect(await page.evaluate(() => window.__gcCalls)).toEqual([]);

    // Soft navigation with GoatCounter present
    await page.click('#nav-next');
    await page.waitForURL('https://cisma.test/textos/');
    await expect(page.locator('#swup h1')).toHaveText('Todos os textos');
    await expect.poll(() => page.evaluate(() => window.__gcCalls)).toEqual([{ path: '/textos/' }]);

    // Soft navigation with GoatCounter absent must succeed cleanly without errors
    await page.evaluate(() => { delete window.goatcounter; });
    await page.click('#nav-next');
    await page.waitForURL('https://cisma.test/post/');
    await expect(page.locator('#swup h1')).toHaveText('Artigo inicial');
});
