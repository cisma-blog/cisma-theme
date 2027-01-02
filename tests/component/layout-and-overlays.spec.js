// Layer 2 synthetic component tests: layout, themes, overlays, progress bar, print media, logo, and localization.
import { test, expect } from './fixtures.js';
import { readFileSync } from 'node:fs';
import {
    ERROR_HBS,
    renderErrorHtml,
    renderCiteBlock,
    renderGhostTemplate,
    mountSyntheticPage,
    loadSyntheticArticlePage,
} from './render.js';

/* --- Koenig cards and theme color --- */
test('Koenig button and callout cards keep legible contrast in both light and dark themes', async ({ page }) => {
    for (const theme of ['light', 'dark']) {
        await loadSyntheticArticlePage(page, {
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

test('switching Light and Dark themes syncs meta[name="theme-color"]', async ({ page }) => {
    await loadSyntheticArticlePage(page, { theme: 'dark', bodyHtml: '<p>Tema inicial escuro.</p>' });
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

test('error.hbs is standalone, omits data-theme-default, defaults to light, and syncs theme-color', async ({ page }) => {
    const raw = readFileSync(ERROR_HBS, 'utf8').replace(/\{\{!--[\s\S]*?--\}\}/g, '');
    expect(raw).not.toContain('{{!< default}}');
    expect(raw).not.toContain('{{#get');
    expect(raw).not.toContain('data-theme-default=');
    expect(raw).toContain('name="theme-color"');

    await mountSyntheticPage(page, {
        url: 'https://cisma.test/500/',
        routeHtml: renderErrorHtml({ statusCode: 500, siteUrl: 'http://localhost:2368' }),
    });

    await expect(page.locator('html')).not.toHaveAttribute('data-theme-default');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#faf6f1');
    await expect(page.locator('.error-page__code')).toHaveText('500');
});

/* --- Progress bar and header --- */
test('reading progress bar is fixed, visible, and updates transform on scroll', async ({ page }) => {
    await loadSyntheticArticlePage(page, { bodyHtml: '<div style="height:3000px"><p>Texto longo</p></div>' });
    const bar = page.locator('#reading-progress');
    const metrics = await bar.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { pos: cs.position, height: el.getBoundingClientRect().height, ariaHidden: el.getAttribute('aria-hidden') };
    });
    expect(metrics.pos).toBe('fixed');
    expect(metrics.height).toBeGreaterThanOrEqual(3);
    expect(metrics.ariaHidden).toBe('true');

    await page.evaluate(() => window.scrollTo(0, 1200));
    await expect.poll(() => bar.evaluate((el) => el.style.transform)).toMatch(/scaleX\(0\.[1-9]|scaleX\(1/);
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
        // Negative assertion: tick two frames via origRaf so any stray scroll rAF would run.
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

test('progress.js performs zero layout reads inside scroll rAF', async ({ page }) => {
    await loadSyntheticArticlePage(page, { bodyHtml: '<div style="height:3000px"><p>Texto longo</p></div>' });
    await page.evaluate(() => {
        const article = document.querySelector('body.post-template .article-content');
        window.__rectReads = 0;
        const origRect = article.getBoundingClientRect.bind(article);
        article.getBoundingClientRect = () => {
            window.__rectReads++;
            return origRect();
        };
        window.scrollTo(0, 600);
        window.dispatchEvent(new Event('scroll'));
    });
    await expect.poll(() => page.evaluate(() => document.getElementById('reading-progress').style.transform)).toMatch(/scaleX\(0\.[1-9]|scaleX\(1/);
    expect(await page.evaluate(() => window.__rectReads)).toBe(0);
});

test('progress.js refreshes cached metrics when layout height changes outside .article-content', async ({ page }) => {
    await loadSyntheticArticlePage(page, {
        htmlAttrs: 'style="overflow-anchor:none"',
        articleHeaderHtml: '<div id="above-spacer" style="height:0px"></div><h1 class="article-title">Artigo</h1>',
        bodyHtml: '<div style="height:2400px"><p>Texto longo</p></div>',
    });

    await page.evaluate(() => window.scrollTo(0, 1200));
    await expect.poll(() => page.evaluate(() => document.getElementById('reading-progress').style.transform)).toMatch(/scaleX\(0\.[1-9]|scaleX\(1/);

    // Grow an element outside .article-content without scroll anchoring so only ResizeObserver(body) updates metrics
    await page.evaluate(() => {
        document.getElementById('above-spacer').style.height = '2400px';
    });
    await expect.poll(() => page.evaluate(() => document.getElementById('reading-progress').style.transform)).toBe('scaleX(0)');
});

/* --- Overlays, reading panel, and drawer --- */
test('320px mobile: Reading Panel fits inside viewport and Drawer locks scroll + marks siblings inert', async ({ page }) => {
    await loadSyntheticArticlePage(page, {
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
    await loadSyntheticArticlePage(page, {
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

test('overlay preserves pre-existing inert siblings and supports declarative dismissOnOutsideClick', async ({ page }) => {
    await loadSyntheticArticlePage(page, {
        viewport: { width: 320, height: 640 },
        bodyHtml: '<p>Texto.</p>',
    });

    await page.click('#reading-toggle');
    await expect(page.locator('#reading-panel')).toBeVisible();
    await page.locator('body').click({ position: { x: 10, y: 10 } });
    await expect(page.locator('#reading-panel')).toBeHidden();

    await page.evaluate(() => { document.getElementById('swup').inert = false; });
    await page.evaluate(() => {
        const sibling = document.createElement('div');
        sibling.id = 'pre-inert-sibling';
        sibling.inert = true;
        document.querySelector('.site-wrapper').append(sibling);
    });
    await page.click('#menu-toggle');
    expect(await page.evaluate(() => document.getElementById('swup').inert)).toBe(true);
    expect(await page.evaluate(() => document.getElementById('pre-inert-sibling').inert)).toBe(true);
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => document.getElementById('swup').inert)).toBe(false);
    expect(await page.evaluate(() => document.getElementById('pre-inert-sibling').inert)).toBe(true);
});

test('reading-tools announces contextual changes via single #reading-status region instead of output aria-live', async ({ page }) => {
    await loadSyntheticArticlePage(page, { bodyHtml: '<p>Texto.</p>' });
    const liveAttrs = await page.locator('.reading-pill__value').evaluateAll((els) => els.map((el) => el.getAttribute('aria-live')));
    expect(liveAttrs).toEqual([null, null, null]);

    await page.click('#reading-toggle');
    await page.click('[data-step="scale"][data-dir="1"]');
    await expect(page.locator('#reading-status')).toHaveText('Tamanho do texto: 110%');

    await page.click('[data-prefs-reset]');
    await expect(page.locator('#reading-status')).toHaveText('Padrão restaurado');
});

test('reading-tools stacks above reading-progress and below drawer, and short landscape un-fixes header', async ({ page }) => {
    await loadSyntheticArticlePage(page, {
        viewport: { width: 640, height: 360 },
        bodyHtml: '<p>Leitura em paisagem curta.</p>',
    });

    const layers = await page.evaluate(() => {
        const tools = Number(getComputedStyle(document.querySelector('.reading-tools')).zIndex);
        const progress = Number(getComputedStyle(document.querySelector('.reading-progress')).zIndex);
        const drawer = Number(getComputedStyle(document.querySelector('.drawer')).zIndex);
        const hdPos = getComputedStyle(document.querySelector('.hd')).position;
        const wrapperPad = getComputedStyle(document.querySelector('.site-wrapper')).paddingTop;
        const scrollPadTop = getComputedStyle(document.documentElement).scrollPaddingTop;
        return { tools, progress, drawer, hdPos, wrapperPad, scrollPadTop };
    });

    expect(layers.tools).toBeGreaterThan(layers.progress);
    expect(layers.tools).toBeLessThan(layers.drawer);
    expect(layers.hdPos).toBe('relative');
    expect(layers.wrapperPad).toBe('0px');
    expect(layers.scrollPadTop).toBe('8px');

    await page.setViewportSize({ width: 1280, height: 800 });
    const desktopMetrics = await page.evaluate(() => {
        const rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize);
        return {
            hdPos: getComputedStyle(document.querySelector('.hd')).position,
            scrollPadTop: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop),
            expectedMinTop: (3.5 + 2.25 + 0.5) * rootFs,
        };
    });
    expect(desktopMetrics.hdPos).toBe('fixed');
    expect(desktopMetrics.scrollPadTop).toBeCloseTo(desktopMetrics.expectedMinTop, 1);

    // Masthead mode at 320x180 (short landscape / extreme zoom) un-fixes header and disables masthead transform.
    await mountSyntheticPage(page, {
        viewport: { width: 320, height: 180 },
        headerMode: 'masthead',
        headerHtml: '<header class="hd" id="site-header"><div class="hd__panel"></div><div class="hd__row"></div><a class="hd__logo" href="/">Cisma</a><div class="hd__meta"><time class="hd__date"></time></div><nav class="hd__sections"></nav></header>',
        bodyHtml: '<p>Masthead em viewport baixa.</p>',
    });
    const mastheadShort = await page.evaluate(() => {
        const hd = getComputedStyle(document.querySelector('.hd'));
        const row = getComputedStyle(document.querySelector('.hd__row'));
        const sections = getComputedStyle(document.querySelector('.hd__sections'));
        const meta = getComputedStyle(document.querySelector('.hd__meta'));
        const panel = getComputedStyle(document.querySelector('.hd__panel'));
        return {
            hdPos: hd.position,
            rowPos: row.position,
            sectionsPos: sections.position,
            sectionsTransform: sections.transform,
            panelTransform: panel.transform,
            metaDisplay: meta.display,
            wrapperPad: getComputedStyle(document.querySelector('.site-wrapper')).paddingTop,
            scrollPadTop: getComputedStyle(document.documentElement).scrollPaddingTop,
        };
    });
    expect(mastheadShort).toEqual({
        hdPos: 'relative',
        rowPos: 'relative',
        sectionsPos: 'relative',
        sectionsTransform: 'none',
        panelTransform: 'none',
        metaDisplay: 'none',
        wrapperPad: '0px',
        scrollPadTop: '8px',
    });
});

/* --- Feed cards, print media, logo, and localization --- */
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

test('print media hides chrome/controls and preserves article prose, footnotes, and references', async ({ page }) => {
    await loadSyntheticArticlePage(page, {
        theme: 'dark',
        articleHeaderHtml: `
            <h1 class="article-title">Artigo</h1>
            <aside class="article-provenance" aria-label="Publicação original">
                <span class="article-provenance__label">Publicação original</span>
                <span class="article-provenance__source">Jacobin</span>
                <cite class="article-provenance__title"><a href="https://jacobin.com/2026/01/crisis" rel="noopener noreferrer">The Long Crisis</a></cite>
                <span class="article-provenance__date">2026-01-15</span>
                <span class="article-provenance__note">Republished with permission.</span>
            </aside>`,
        bodyHtml: `
            <figure class="article-hero"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="Hero" /></figure>
            <p>Texto com nota[1] e <a href="https://example.org/fonte">referência externa</a>.</p>
            <figure class="kg-card kg-image-card kg-width-wide"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="Larga" /></figure>
            <figure class="kg-card kg-image-card kg-width-full"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="Total" /></figure>
            <table><thead><tr><th>Coluna</th></tr></thead><tbody><tr><td>Dado</td></tr></tbody></table>
            <div class="kg-card kg-button-card"><a class="kg-btn kg-btn-accent" href="https://example.org/cta">Ação</a></div>
            <figure class="kg-card kg-bookmark-card"><a class="kg-bookmark-container" href="https://example.org/bookmark">Bookmark</a></figure>
            <p><a href="https://example.org/image-link"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="Ilustração" /></a></p>
            <div class="kg-card kg-signup-card kg-style-accent"><p>Assine</p></div>
            <p>[1]: Nota explicativa preservada na impressão.</p>
            <h2>Referências</h2>
            <ul><li>SILVA, Maria. Ensaio. 2026.</li></ul>`,
        articleFooterHtml: `<footer class="article-footer" data-article-url="https://cisma.test/post/"><section class="author-box"><p>Autora</p></section>${
            renderCiteBlock({ url: 'https://cisma.test/post/' })
        }</footer>`,
        afterArticleHtml: '<section class="more" aria-label="Leia também"><h2>Leia também</h2></section><nav class="pagination" aria-label="Paginação"><a href="/page/2/">Mais</a></nav><div class="home-archive"><a href="/textos/">Todos</a></div>',
    });

    await page.evaluate(() => {
        document.documentElement.style.setProperty('--font-scale', '1.5');
        document.documentElement.style.setProperty('--space-scale', '1.25');
    });

    await page.locator('sup.footnote-ref a').first().click();
    await expect(page.locator('[data-footnote-popover]')).toBeVisible();
    await page.emulateMedia({ media: 'print' });

    for (const sel of ['.hd', '.reading-tools', '.reading-progress', '.article-signup', '.kg-signup-card', '.more', '.pagination', '.home-archive', '.site-footer', '.article-cite', '[data-footnote-popover]']) {
        await expect(page.locator(sel), sel).toBeHidden();
    }
    for (const sel of ['.article-title', '.article-provenance', '.article-content', '.footnotes', '.references']) {
        await expect(page.locator(sel), sel).toBeVisible();
    }
    expect(await page.locator('.article-provenance').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');

    const printLayout = await page.evaluate(() => {
        const wide = getComputedStyle(document.querySelector('.kg-width-wide'));
        const full = getComputedStyle(document.querySelector('.kg-width-full'));
        const hero = getComputedStyle(document.querySelector('.article-hero'));
        const author = getComputedStyle(document.querySelector('.author-box'));
        const thead = getComputedStyle(document.querySelector('.article-content thead'));
        return {
            wideMarginLeft: wide.marginLeft,
            wideMarginRight: wide.marginRight,
            wideMaxWidth: wide.maxWidth,
            fullMarginLeft: full.marginLeft,
            fullMarginRight: full.marginRight,
            fullMaxWidth: full.maxWidth,
            heroBreakInside: hero.breakInside,
            authorBreakInside: author.breakInside,
            theadDisplay: thead.display,
        };
    });
    expect(printLayout).toEqual({
        wideMarginLeft: '0px',
        wideMarginRight: '0px',
        wideMaxWidth: '100%',
        fullMarginLeft: '0px',
        fullMarginRight: '0px',
        fullMaxWidth: '100%',
        heroBreakInside: 'avoid',
        authorBreakInside: 'avoid',
        theadDisplay: 'table-header-group',
    });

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

    expect(await page.locator('.article-provenance__title a[href="https://jacobin.com/2026/01/crisis"]').evaluate((el) => getComputedStyle(el, '::after').content)).toContain('https://jacobin.com/2026/01/crisis');
    expect(await page.locator('.article-content a[href="https://example.org/fonte"]').evaluate((el) => getComputedStyle(el, '::after').content)).toContain('https://example.org/fonte');
    expect(await page.locator('.article-content .kg-bookmark-container').evaluate((el) => getComputedStyle(el, '::after').content)).toBe('none');
    expect(await page.locator('.article-content a[href="https://example.org/image-link"]').evaluate((el) => getComputedStyle(el, '::after').content)).toBe('none');
    expect(await page.locator('.article-footer').evaluate((el) => getComputedStyle(el, '::after').content)).toContain('https://cisma.test/post/');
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

        // Evaluate CSS :lang(en) fallback rule on a native .footnotes block lacking .footnotes__title.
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

test('brand extension point: site/logo.hbs defaults to wordmark, uses @site.logo img when set, and preserves inline SVG override tokens', async ({ page }) => {
    const wordmark = renderGhostTemplate('partials/site/logo.hbs', {
        site: { title: 'Gazeta Nova' },
        data: { class: 'hd__mark' },
    }).trim();
    expect(wordmark).toBe('<span class="logo logo--wordmark hd__mark" aria-hidden="true">Gazeta Nova</span>');

    const dataLogo = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><rect width="120" height="40" fill="#222"/></svg>');
    const imgLogo = renderGhostTemplate('partials/site/logo.hbs', {
        site: { title: 'Gazeta Nova', logo: dataLogo },
        data: { class: 'hd__mark' },
    }).trim();
    expect(imgLogo).toBe(`<img class="logo logo--img hd__mark" src="${dataLogo}" alt="" aria-hidden="true" />`);

    const errorWordmark = renderErrorHtml({ siteTitle: 'Gazeta Nova', siteUrl: 'http://localhost:2368' });
    expect(errorWordmark).toContain('<span class="logo logo--wordmark" aria-hidden="true">Gazeta Nova</span>');

    const errorImg = renderErrorHtml({ siteTitle: 'Gazeta Nova', siteLogo: dataLogo, siteUrl: 'http://localhost:2368' });
    expect(errorImg).toContain(`<img class="logo logo--img" src="${dataLogo}" alt="" aria-hidden="true" />`);

    // Mount wordmark default in header (compact reading mode) + footer + inline SVG override tokens check.
    await mountSyntheticPage(page, {
        viewport: { width: 1280, height: 800 },
        headerMode: 'reading',
        withFooter: true,
        settle: true,
        headerHtml: `<header class="hd" id="site-header"><div class="hd__row"></div><a class="hd__logo" href="/" aria-label="Gazeta Nova, página inicial" translate="no">${wordmark}</a><nav class="hd__sections"></nav></header>`,
        footerHtml: `<div class="site-footer__main"><div class="site-footer__brand"><a class="footer-logo" href="/" aria-label="Gazeta Nova, página inicial" translate="no"><span class="logo logo--wordmark" aria-hidden="true">Gazeta Nova</span></a></div></div>`,
        bodyHtml: '<p>Artigo.</p>',
    });

    const headerWordmark = await page.locator('.hd__logo .logo--wordmark').evaluate((el) => {
        const cs = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        const root = getComputedStyle(document.documentElement);
        const logoH = parseFloat(root.getPropertyValue('--logo-h')) * parseFloat(root.fontSize);
        const probe = document.createElement('span');
        probe.style.color = 'var(--color-text-main)';
        document.body.append(probe);
        const textMain = getComputedStyle(probe).color;
        probe.remove();
        return { height: box.height, logoH, color: cs.color, textMain, whiteSpace: cs.whiteSpace };
    });
    expect(Math.abs(headerWordmark.height - headerWordmark.logoH)).toBeLessThanOrEqual(1);
    expect(headerWordmark.color).toBe(headerWordmark.textMain);
    expect(headerWordmark.whiteSpace).toBe('nowrap');

    // @site.logo <img> scales cleanly inside header and footer containers.
    await mountSyntheticPage(page, {
        viewport: { width: 1280, height: 800 },
        headerMode: 'reading',
        withFooter: true,
        settle: true,
        headerHtml: `<header class="hd" id="site-header"><div class="hd__row"></div><a class="hd__logo" href="/" aria-label="Gazeta Nova, página inicial" translate="no">${imgLogo}</a><nav class="hd__sections"></nav></header>`,
        footerHtml: `<div class="site-footer__main"><div class="site-footer__brand"><a class="footer-logo" href="/" aria-label="Gazeta Nova, página inicial" translate="no"><img class="logo logo--img" src="${dataLogo}" alt="" aria-hidden="true" /></a></div></div>`,
        bodyHtml: '<p>Artigo.</p>',
    });
    const imgMetrics = await page.evaluate(() => {
        const root = getComputedStyle(document.documentElement);
        const fs = parseFloat(root.fontSize);
        const hd = document.querySelector('.hd__logo .logo--img').getBoundingClientRect();
        const ft = document.querySelector('.footer-logo .logo--img').getBoundingClientRect();
        return {
            hdH: hd.height,
            hdWant: parseFloat(root.getPropertyValue('--logo-h')) * fs,
            ftH: ft.height,
            ftWant: parseFloat(root.getPropertyValue('--logo-footer-h')) * fs,
        };
    });
    expect(Math.abs(imgMetrics.hdH - imgMetrics.hdWant)).toBeLessThanOrEqual(1);
    expect(Math.abs(imgMetrics.ftH - imgMetrics.ftWant)).toBeLessThanOrEqual(1);

    // Inline SVG override contract: .logo__ink uses currentColor and .logo__cut uses --color-accent.
    const customSvg = '<svg class="logo" viewBox="0 0 100 30" aria-hidden="true" focusable="false"><path class="logo__ink" d="M0 0h50v30H0z"/><path class="logo__cut" d="M50 0h50v30H50z"/></svg>';
    await mountSyntheticPage(page, {
        theme: 'dark',
        headerMode: 'reading',
        settle: true,
        headerHtml: `<header class="hd" id="site-header"><div class="hd__row"></div><a class="hd__logo" href="/" aria-label="Custom" translate="no">${customSvg}</a><nav class="hd__sections"></nav></header>`,
        bodyHtml: '<p>Artigo.</p>',
    });
    const svgColors = await page.evaluate(() => {
        const probe = (v) => {
            const s = document.createElement('span');
            s.style.color = `var(${v})`;
            document.body.append(s);
            const c = getComputedStyle(s).color;
            s.remove();
            return c;
        };
        return {
            ink: getComputedStyle(document.querySelector('.hd__logo .logo__ink')).fill,
            cut: getComputedStyle(document.querySelector('.hd__logo .logo__cut')).fill,
            textMain: probe('--color-text-main'),
            accent: probe('--color-accent'),
        };
    });
    expect(svgColors.ink).toBe(svgColors.textMain);
    expect(svgColors.cut).toBe(svgColors.accent);
});

test('native Light/Dark logo and end mark toggle via CSS and force light variants under @media print', async ({ page }) => {
    const lightLogo = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><rect width="120" height="40" fill="#111"/></svg>');
    const darkLogo = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><rect width="120" height="40" fill="#eee"/></svg>');
    const lightMark = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#864343"/></svg>');
    const darkMark = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#e29a9a"/></svg>');

    const logoBoth = renderGhostTemplate('partials/site/logo.hbs', { site: { title: 'Gazeta', logo: lightLogo }, custom: { dark_logo: darkLogo }, data: { class: 'hd__mark' } });
    const logoLightOnly = renderGhostTemplate('partials/site/logo.hbs', { site: { title: 'Gazeta', logo: lightLogo }, data: { class: 'hd__mark' } });
    const logoDarkOnly = renderGhostTemplate('partials/site/logo.hbs', { site: { title: 'Gazeta' }, custom: { dark_logo: darkLogo }, data: { class: 'hd__mark' } });
    const markBoth = renderGhostTemplate('partials/post/end-mark.hbs', { custom: { end_mark: lightMark, dark_end_mark: darkMark } });
    const markLightOnly = renderGhostTemplate('partials/post/end-mark.hbs', { custom: { end_mark: lightMark } });
    const markDarkOnly = renderGhostTemplate('partials/post/end-mark.hbs', { custom: { dark_end_mark: darkMark } });

    await mountSyntheticPage(page, {
        theme: 'light',
        withMainJs: false,
        mainHtml: `
            <div id="logo-both">${logoBoth}</div>
            <div id="logo-light-only">${logoLightOnly}</div>
            <div id="logo-dark-only">${logoDarkOnly}</div>
            <span class="end-mark" id="mark-both">${markBoth}</span>
            <span class="end-mark" id="mark-light-only">${markLightOnly}</span>
            <span class="end-mark" id="mark-dark-only">${markDarkOnly}</span>`,
    });

    const readDisplays = () => page.evaluate(() => {
        const d = (sel) => getComputedStyle(document.querySelector(sel)).display;
        return {
            logoBothLight: d('#logo-both .logo--light'),
            logoBothDark: d('#logo-both .logo--dark'),
            logoLightOnly: d('#logo-light-only .logo--img'),
            logoDarkOnlyWordmark: d('#logo-dark-only .logo--wordmark.logo--light'),
            logoDarkOnlyImg: d('#logo-dark-only .logo--img.logo--dark'),
            markBothLight: d('#mark-both .end-mark__img--light'),
            markBothDark: d('#mark-both .end-mark__img--dark'),
            markLightOnly: d('#mark-light-only .end-mark__img'),
            markDarkOnlyGlyph: d('#mark-dark-only .end-mark__glyph.end-mark__img--light'),
            markDarkOnlyImg: d('#mark-dark-only .end-mark__img.end-mark__img--dark'),
        };
    });

    expect(await readDisplays()).toEqual({
        logoBothLight: 'block',
        logoBothDark: 'none',
        logoLightOnly: 'block',
        logoDarkOnlyWordmark: 'inline-flex',
        logoDarkOnlyImg: 'none',
        markBothLight: 'block',
        markBothDark: 'none',
        markLightOnly: 'block',
        markDarkOnlyGlyph: 'inline-block',
        markDarkOnlyImg: 'none',
    });

    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    expect(await readDisplays()).toEqual({
        logoBothLight: 'none',
        logoBothDark: 'block',
        logoLightOnly: 'block',
        logoDarkOnlyWordmark: 'none',
        logoDarkOnlyImg: 'block',
        markBothLight: 'none',
        markBothDark: 'block',
        markLightOnly: 'block',
        markDarkOnlyGlyph: 'none',
        markDarkOnlyImg: 'block',
    });

    // @media print while in dark mode must force light logos and light end marks (including wordmark/glyph displays).
    await page.emulateMedia({ media: 'print' });
    expect(await readDisplays()).toEqual({
        logoBothLight: 'block',
        logoBothDark: 'none',
        logoLightOnly: 'block',
        logoDarkOnlyWordmark: 'inline-flex',
        logoDarkOnlyImg: 'none',
        markBothLight: 'block',
        markBothDark: 'none',
        markLightOnly: 'block',
        markDarkOnlyGlyph: 'inline-block',
        markDarkOnlyImg: 'none',
    });
});

test('ergonomics: footnote gap, article-tags control border, cite status height, author meta underline, footer touch target, justification cutoff, and fullscreen lead definite height', async ({ page }) => {
    await loadSyntheticArticlePage(page, {
        viewport: { width: 850, height: 800 },
        withFooter: true,
        settle: true,
        bodyHtml: '<p>Texto com notas[1][2] suficientemente longo para verificar alinhamento.</p><p>[1]: Um.</p><p>[2]: Dois.</p>',
        articleFooterHtml: `<footer class="article-footer" data-article-url="https://cisma.test/post/"><nav class="article-tags"><ul><li><a href="/t/">Tema</a></li></ul></nav>${renderCiteBlock()}</footer>`,
        footerHtml: '<div class="site-footer__main"><nav class="site-footer__nav"><a href="/a/">A</a></nav></div>',
    });

    const metrics = await page.evaluate(() => {
        const refs = document.querySelectorAll('.footnote-ref');
        const tagLink = getComputedStyle(document.querySelector('.article-tags a'));
        const status = getComputedStyle(document.querySelector('.article-cite__status'));
        const footerLink = getComputedStyle(document.querySelector('.site-footer__nav a'));
        const p = getComputedStyle(document.querySelector('.article-content > p'));
        const probe = document.createElement('span');
        probe.style.color = 'var(--color-border-control)';
        document.body.append(probe);
        const borderControl = getComputedStyle(probe).color;
        probe.remove();
        return {
            secondRefMargin: parseFloat(getComputedStyle(refs[1]).marginInlineStart),
            tagBorderColor: tagLink.borderTopColor,
            borderControl,
            statusMinHeight: parseFloat(status.minHeight),
            footerLinkMinWidth: parseFloat(footerLink.minWidth),
            pAlign850: p.textAlign,
        };
    });
    expect(metrics.secondRefMargin).toBeGreaterThan(0);
    expect(metrics.tagBorderColor).toBe(metrics.borderControl);
    expect(metrics.statusMinHeight).toBeGreaterThan(0);
    expect(metrics.footerLinkMinWidth).toBeGreaterThanOrEqual(40);
    expect(metrics.pAlign850).toBe('start');

    await page.setViewportSize({ width: 1000, height: 800 });
    expect(await page.locator('.article-content > p').first().evaluate((el) => getComputedStyle(el).textAlign)).toBe('justify');

    await mountSyntheticPage(page, {
        viewport: { width: 1280, height: 800 },
        headerMode: 'masthead',
        mainHtml: `
            <div class="author-hero"><div class="author-hero__meta"><a href="https://example.org">Site</a></div></div>
            <section class="home-top home-top--fullscreen">
                <article class="card card--lead card--title-60">
                    <div class="card__media"><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1200' height='2400'%3E%3C/svg%3E" alt="" /></div>
                    <div class="card__body"><h1 class="card__title">Manchete</h1><p class="card__dek">Resumo</p></div>
                </article>
            </section>`,
    });
    const layout = await page.evaluate(() => {
        const rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const lead = getComputedStyle(document.querySelector('.home-top--fullscreen .card--lead'));
        const leadRect = document.querySelector('.home-top--fullscreen .card--lead').getBoundingClientRect();
        const titleFs = parseFloat(getComputedStyle(document.querySelector('.home-top--fullscreen .card__title')).fontSize);
        const authorLink = getComputedStyle(document.querySelector('.author-hero__meta a'));
        return {
            rootFs,
            leadMinHeight: lead.minHeight,
            leadCssHeight: parseFloat(lead.height),
            leadHeight: leadRect.height,
            titleFs,
            authorLinkDec: authorLink.textDecorationLine,
        };
    });
    expect(layout.leadMinHeight).toBe('0px');
    expect(layout.leadHeight).toBeCloseTo(layout.leadCssHeight, 1);
    expect(layout.leadHeight).toBeGreaterThanOrEqual(26 * layout.rootFs);
    expect(layout.leadHeight).toBeLessThanOrEqual(56 * layout.rootFs);
    expect(layout.titleFs).toBeGreaterThan(22);
    expect(layout.authorLinkDec).toBe('underline');
});
