// Layer 2 synthetic component tests: Koenig dark mode contrast, members-forms PII guard,
// reading progress bar, Drawer scroll-lock, 320px Reading Panel containment, and lang="en" localization.
import { test, expect } from './fixtures.js';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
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

test('members-forms blocks native submission, announces offline error with aria-invalid, and clears on input', async ({ page }) => {
    await loadSyntheticPage(page, { bodyHtml: '<p>Conteúdo.</p>' });
    const form = page.locator('.article-signup form');
    const email = page.locator('.article-signup input[data-members-email]');
    await email.fill('leitor@example.org');
    await page.click('.article-signup button[type="submit"]');
    await expect(form).toHaveClass(/\berror\b/);
    await expect(form.locator('[data-members-error]')).toHaveText('Não foi possível conectar agora. Tente novamente em instantes.');
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    const describedBy = await email.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    await expect(form.locator(`#${describedBy}`)).toHaveClass(/\bmessage-error\b/);
    expect(page.url()).not.toContain('email=');

    await email.fill('outro@example.org');
    await expect(form).not.toHaveClass(/\berror\b/);
    await expect(email).not.toHaveAttribute('aria-invalid');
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
        /^SILVA, Maria\. Notas sobre o método\. Cisma, 03 maio 2026\. Disponível em: <https:\/\/cisma\.test\/artigo\/>\. Acesso em: \d{2} [a-zç.]+ \d{4}\.$/,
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
                <section class="author-box" aria-label="Sobre Maria Silva">
                    <div class="author-box__body"><h2 class="author-box__name"><a href="/autor/maria-silva/">Maria Silva</a></h2></div>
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
        { mastodon: '', expectedHref: null },
        { mastodon: '   ', expectedHref: null },
        { mastodon: '\t', expectedHref: null },
        { mastodon: ' mastodon.social/@cisma', expectedHref: null },
        { mastodon: 'mastodon.social/@a b', expectedHref: null },
        { mastodon: '/\\evil.example/@cisma', expectedHref: null },
        { mastodon: '\\evil.example/@cisma', expectedHref: null },
        { mastodon: '\\\\evil.example/@cisma', expectedHref: null },
        { mastodon: 'https://\\evil.example/@cisma', expectedHref: null },
        { mastodon: 'https://\\\\evil.example/@cisma', expectedHref: null },
        { mastodon: '\t//evil.example/@cisma', expectedHref: null },
        { mastodon: '\thttps://mastodon.social/@cisma', expectedHref: null },
        { mastodon: '\nhttps://mastodon.social/@cisma', expectedHref: null },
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
        { mastodon: '', expectedHref: null },
        { mastodon: '   ', expectedHref: null },
        { mastodon: '\t', expectedHref: null },
        { mastodon: ' social.example/@ana', expectedHref: null },
        { mastodon: 'social.example/@a na', expectedHref: null },
        { mastodon: '/\\evil.example/@ana', expectedHref: null },
        { mastodon: '\\evil.example/@ana', expectedHref: null },
        { mastodon: '\\\\evil.example/@ana', expectedHref: null },
        { mastodon: 'https://\\evil.example/@ana', expectedHref: null },
        { mastodon: 'https://\\\\evil.example/@ana', expectedHref: null },
        { mastodon: '\t//evil.example/@ana', expectedHref: null },
        { mastodon: '\thttps://social.example/@ana', expectedHref: null },
        { mastodon: '\nhttps://social.example/@ana', expectedHref: null },
        { mastodon: '\rhttps://social.example/@ana', expectedHref: null },
        { mastodon: 'https://', expectedHref: null },
        { mastodon: 'https:///evil.example/@ana', expectedHref: null },
        { mastodon: 'social.example/@ana', expectedHref: 'https://social.example/@ana' },
        { mastodon: 'https://social.example/@ana', expectedHref: 'https://social.example/@ana' },
        { mastodon: 'http://insecure.example/@ana', expectedHref: null },
        { mastodon: 'javascript:alert(1)', expectedHref: null },
        { mastodon: '//evil.example/@ana', expectedHref: null },
    ];

    for (const { mastodon, expectedHref } of cases) {
        const html = renderGhostTemplate('author.hbs', {
            site: { mastodon: 'mastodon.social/@cisma' },
            data: {
                author: { name: 'Ana Costa', mastodon },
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
                authors: [{ name: 'Maria Silva', url: '/autor/maria-silva/' }],
                tags,
            },
        },
    });

    const withValid = renderPost([
        { name: 'Mundo', visibility: 'public' },
        { name: '#fediverse-maria', visibility: 'internal', description: '@maria@mastodon.social' },
    ]);
    expect(withValid).toContain('<meta name="fediverse:creator" content="@maria@mastodon.social" />');
    expect(withValid.indexOf('built/prefs.js')).toBeLessThan(withValid.indexOf('fediverse:creator'));
    expect(withValid.indexOf('fediverse:creator')).toBeLessThan(withValid.indexOf('built/main.js'));

    const withMultipleAndQuote = renderPost([
        { name: '#fediverse-a', visibility: 'internal', description: '@a@one.example' },
        { name: '#fediverse-b', visibility: 'internal', description: '@b@two.example"onclick="x' },
    ]);
    expect(withMultipleAndQuote).toContain('<meta name="fediverse:creator" content="@a@one.example" />');
    expect(withMultipleAndQuote).toContain('<meta name="fediverse:creator" content="@b@two.example&quot;onclick&#x3D;&quot;x" />');

    for (const invalidTags of [
        [{ name: 'Mundo', visibility: 'public', description: '@public@mastodon.social' }],
        [{ name: '#fediverse-empty', visibility: 'internal', description: '' }],
        [{ name: '#fediverse-noat', visibility: 'internal', description: 'user@mastodon.social' }],
        [{ name: '#fediverse-nodot', visibility: 'internal', description: '@incomplete' }],
        [{ name: '#fediverse-bare', visibility: 'internal', description: '@.' }],
        [{ name: '#fediverse-space', visibility: 'internal', description: '@b@two.example" onclick="x' }],
        [{ name: '#fediverse-tab', visibility: 'internal', description: '@a\t@one.example' }],
        [{ name: '#fediverse-lf', visibility: 'internal', description: '@a\n@one.example' }],
        [{ name: '#fediverse-cr', visibility: 'internal', description: '@a\r@one.example' }],
        [{ name: '#fonte-ingles', visibility: 'internal', description: '@ignored@mastodon.social' }],
    ]) {
        expect(renderPost(invalidTags)).not.toContain('fediverse:creator');
    }
});

test('GoatCounter script is emitted for production/localhost-prefix domains and omitted on localhost/127.0.0.1/[::1] in default.hbs and error.hbs', () => {
    for (const tpl of ['default.hbs', 'error.hbs']) {
        for (const prodUrl of ['https://cisma.blog', 'https://localhost-news.example']) {
            const prod = renderGhostTemplate(tpl, { site: { url: prodUrl } });
            expect(prod, `${tpl} ${prodUrl}`).toContain(`<script data-goatcounter="${prodUrl}/count" async src="/count.js"></script>`);
            expect(prod.indexOf('</body>'), `${tpl} before </body>`).toBeGreaterThan(prod.indexOf('data-goatcounter'));
            if (tpl === 'default.hbs') {
                expect(prod.indexOf('data-goatcounter'), 'outside #swup').toBeGreaterThan(prod.indexOf('</main>'));
            }
        }

        for (const localUrl of ['http://localhost', 'http://localhost:2368', 'http://localhost/blog', 'http://127.0.0.1', 'http://127.0.0.1:2368', 'http://[::1]:2368', 'https://[::1]']) {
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

    // Mount wordmark default in header (compact reading mode) + footer + inline SVG override tokens check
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

    // @site.logo <img> scales cleanly inside header and footer containers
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

    // Inline SVG override contract: .logo__ink uses currentColor and .logo__cut uses --color-accent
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

test('brand extension point: post.hbs and custom-masthead.hbs emit #cisma-end-mark with default glyph and respect partial overrides', () => {
    const defaultEndMark = readFileSync('theme/partials/post/end-mark.hbs', 'utf8');
    const customEndMark = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M0 0h10v10H0z"/></svg>';
    const postData = { post: { title: 'Post', url: 'https://cisma.test/post/', authors: [{ name: 'Ana', url: '/autor/ana/' }], tags: [] } };

    for (const tpl of ['post.hbs', 'custom-masthead.hbs']) {
        const renderedDefault = renderGhostTemplate(tpl, {
            context: ['post'],
            data: postData,
            partials: { 'post/end-mark': defaultEndMark },
        });
        expect(renderedDefault, `${tpl} default`).toContain('<template id="cisma-end-mark">');
        expect(renderedDefault, `${tpl} default`).toContain('<span class="end-mark__glyph" aria-hidden="true">∗</span>');

        const renderedOverride = renderGhostTemplate(tpl, {
            context: ['post'],
            data: postData,
            partials: { 'post/end-mark': customEndMark },
        });
        expect(renderedOverride, `${tpl} override`).toContain(`<template id="cisma-end-mark">${customEndMark}</template>`);
    }
});

test('home/band.hbs guards slug against NQL metacharacters before running {{#get "posts"}}', () => {
    const runBand = (slug) => {
        const filters = [];
        renderGhostTemplate('partials/home/band.hbs', {
            data: { slug, format: 'Titles only', exclude: 'abc123' },
            helpers: {
                get(resource, options) {
                    filters.push({ resource, filter: options?.hash?.filter });
                    return '';
                },
            },
        });
        return filters;
    };

    // Ghost's {{#get}} helper receives the raw filter string and interpolates {{...}} itself
    expect(runBand('teoria-e-historia')).toEqual([
        { resource: 'posts', filter: 'primary_tag:{{slug}}+id:-[{{exclude}}]' },
    ]);

    for (const badSlug of [
        '-brasil',
        'a"b',
        "a'b",
        'a,b',
        'a[b',
        'a]b',
        'a+b',
        'a:b',
        'a b',
        'brasil\\x',
        'brasil\\\\x',
        'brasil)',
        'brasil(',
        'brasil~',
        'brasil\tx',
        'brasil\nx',
        'brasil\rx',
    ]) {
        expect(runBand(badSlug), `slug=${badSlug}`).toEqual([]);
    }

    // band_index prevents duplicate section IDs when two bands share a slug; omitting it preserves id="band-{slug}"
    const renderBandHtml = (bandIndex) => renderGhostTemplate('partials/home/band.hbs', {
        data: { ...(bandIndex ? { band_index: bandIndex } : {}), slug: 'brasil', format: 'Titles only', exclude: 'abc123' },
        helpers: {
            get(resource, options) {
                return options.fn({ band: [{ title: 'T', url: '/t/', primary_tag: { name: 'Brasil', url: '/categoria/brasil/' } }] }, { blockParams: [[{ title: 'T', url: '/t/', primary_tag: { name: 'Brasil', url: '/categoria/brasil/' } }]] });
            },
        },
        partials: { 'feed/card': '' },
    });
    expect(renderBandHtml('2')).toContain('id="band-2-brasil"');
    expect(renderBandHtml('2')).toContain('aria-labelledby="band-2-brasil"');
    expect(renderBandHtml(null)).toContain('id="band-brasil"');
    expect(renderBandHtml(null)).toContain('aria-labelledby="band-brasil"');
});

test('author.hbs website-link rejects whitespace, backslash, bare scheme, and triple-slash URLs', async ({ page }) => {
    const cases = [
        { website: null, expectedHref: null },
        { website: '', expectedHref: null },
        { website: '   ', expectedHref: null },
        { website: 'https://', expectedHref: null },
        { website: 'http://', expectedHref: null },
        { website: 'https:///evil.example', expectedHref: null },
        { website: 'http:///evil.example', expectedHref: null },
        { website: 'https://\\evil.example', expectedHref: null },
        { website: 'https://\\\\evil.example', expectedHref: null },
        { website: 'https://exa mple.org', expectedHref: null },
        { website: 'https://\texample.org', expectedHref: null },
        { website: 'https://\nexample.org', expectedHref: null },
        { website: 'https://\rexample.org', expectedHref: null },
        { website: 'javascript:alert(1)', expectedHref: null },
        { website: '//evil.example', expectedHref: null },
        { website: 'https://example.org', expectedHref: 'https://example.org' },
        { website: 'http://example.org', expectedHref: 'http://example.org' },
    ];

    for (const { website, expectedHref } of cases) {
        const html = renderGhostTemplate('author.hbs', {
            data: {
                author: { name: 'Ana Costa', website },
                pagination: { total: 1, page: 1, pages: 1 },
                posts: [],
            },
        });
        await page.setContent(`<body>${html}</body>`);
        const link = page.locator('.author-hero__meta a', { hasText: /^(Site|Website)$/ });
        if (expectedHref) {
            await expect(link, `author.website=${JSON.stringify(website)}`).toHaveCount(1);
            await expect(link).toHaveAttribute('href', expectedHref);
            await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        } else {
            await expect(link, `author.website=${JSON.stringify(website)}`).toHaveCount(0);
        }
    }
});

test('Swup rerunScripts skips inline/svg/upload scripts, allowlists attributes, and preserves nonce and integrity', async ({ page }) => {
    const sri = (body) => `sha384-${createHash('sha384').update(body).digest('base64')}`;
    const okBody = 'window.__okRan = (window.__okRan || 0) + 1;';
    const okSri = sri(okBody);
    const cardsBody = 'window.__cardsLoaded = (window.__cardsLoaded || []).concat(document.currentScript.src);';
    const cardsSri = sri(cardsBody);
    const requested = [];
    const htmlPageA = `<!DOCTYPE html>
<html lang="pt-BR" data-header="reading" data-theme-default="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#faf6f1" />
  <title>A</title>
  <link rel="stylesheet" href="/assets/built/screen.css?v=1" />
  <script src="https://evil.example/public/cards.min.js?v=1"></script>
  <script src="/other/public/cards.min.js?v=1"></script>
  <script src="/foo?x=/public/cards.min.js"></script>
  <script src="/public/cards.min.js?v=1" nonce="cards-nonce-1" integrity="${cardsSri}" crossorigin="anonymous" referrerpolicy="no-referrer"></script>
</head>
<body class="post-template">
<div class="site-wrapper">
  <main class="main-content transition-fade" id="swup" tabindex="-1">
    <h1>Page A</h1>
    <a id="go-b" href="/b/">Go B</a>
  </main>
  <div class="visually-hidden" id="route-announcer" aria-live="polite" aria-atomic="true"></div>
</div>
</body></html>`;

    const htmlPageB = `<!DOCTYPE html>
<html lang="pt-BR" data-header="reading" data-theme-default="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#faf6f1" />
  <title>B</title>
  <link rel="stylesheet" href="/assets/built/screen.css?v=1" />
</head>
<body class="post-template">
<div class="site-wrapper">
  <main class="main-content transition-fade" id="swup" tabindex="-1">
    <h1>Page B</h1>
    <div class="kg-toggle-card"></div>
    <script>window.__inlineRan = true;</script>
    <svg><script href="/assets/svg.js"></script></svg>
    <script src="/content/files/upload.js"></script>
    <script src=""></script>
    <script src="   "></script>
    <script src="https://evil.example/evil.js"></script>
    <script src="blob:https://cisma.test/evil"></script>
    <script id="ok-script" src="/assets/ok.js" nonce="ok-nonce-1" integrity="${okSri}" data-extra="strip" onload="window.__onloadAttr = true" crossorigin="anonymous" referrerpolicy="no-referrer"></script>
  </main>
  <div class="visually-hidden" id="route-announcer" aria-live="polite" aria-atomic="true"></div>
</div>
</body></html>`;

    await page.route('**/*', (route) => {
        const url = route.request().url();
        requested.push(url);
        if (url === 'https://cisma.test/a/') return route.fulfill({ contentType: 'text/html', body: htmlPageA });
        if (url === 'https://cisma.test/b/') return route.fulfill({ contentType: 'text/html', body: htmlPageB });
        if (url.startsWith('https://cisma.test/assets/built/screen.css')) return route.fulfill({ contentType: 'text/css', body: '' });
        if (url === 'https://cisma.test/assets/ok.js') return route.fulfill({ contentType: 'application/javascript', body: okBody });
        if (url.includes('/public/cards.min.js')) return route.fulfill({ contentType: 'application/javascript', body: cardsBody });
        return route.fulfill({ contentType: 'application/javascript', body: 'window.__badRan = true;' });
    });

    await page.goto('https://cisma.test/a/');
    await page.evaluate(() => {
        window.__okRan = 0;
        window.__inlineRan = false;
        window.__badRan = false;
        window.__onloadAttr = false;
        window.__cardsLoaded = [];
        window.__blobScriptInserts = 0;
        window.__okScriptAttrs = null;
        window.__cardScriptAttrs = null;
        window.__swupBusySeen = false;
        const swupEl = document.getElementById('swup');
        new MutationObserver(() => {
            if (swupEl.getAttribute('aria-busy') === 'true') window.__swupBusySeen = true;
        }).observe(swupEl, { attributes: true, attributeFilter: ['aria-busy'] });
        new MutationObserver((mutations) => {
            for (const m of mutations) {
                for (const node of m.addedNodes) {
                    if (node.tagName === 'SCRIPT' && node.getAttribute('src')?.startsWith('blob:')) {
                        window.__blobScriptInserts++;
                    }
                    if (node.tagName === 'SCRIPT' && node.getAttribute('src')?.endsWith('/assets/ok.js')) {
                        window.__okScriptAttrs = {
                            src: node.getAttribute('src'),
                            dataExtra: node.getAttribute('data-extra'),
                            onload: node.getAttribute('onload'),
                            nonce: node.nonce,
                            integrity: node.getAttribute('integrity'),
                            crossorigin: node.getAttribute('crossorigin'),
                            referrerpolicy: node.getAttribute('referrerpolicy'),
                        };
                    }
                    if (node.tagName === 'SCRIPT' && node.hasAttribute('data-cisma-reinit')) {
                        window.__cardScriptAttrs = {
                            nonce: node.nonce,
                            integrity: node.getAttribute('integrity'),
                            crossorigin: node.getAttribute('crossorigin'),
                            referrerpolicy: node.getAttribute('referrerpolicy'),
                        };
                    }
                }
            }
        }).observe(document.body, { childList: true, subtree: true });
    });
    await page.addScriptTag({ path: JS });
    await page.waitForFunction(() => document.documentElement.classList.contains('swup-enabled'));
    requested.length = 0;

    await page.click('#go-b');
    await page.waitForURL('https://cisma.test/b/');
    await expect(page.locator('#swup h1')).toHaveText('Page B');
    await expect(page.locator('#swup')).not.toHaveAttribute('aria-busy');
    await expect.poll(() => page.evaluate(() => window.__okRan)).toBe(1);
    await expect.poll(() => page.evaluate(() => window.__cardsLoaded)).toEqual([
        'https://cisma.test/public/cards.min.js?v=1',
    ]);
    expect(await page.evaluate(() => window.__swupBusySeen)).toBe(true);
    expect(await page.evaluate(() => window.__inlineRan)).toBe(false);
    expect(await page.evaluate(() => window.__badRan)).toBe(false);
    expect(await page.evaluate(() => window.__onloadAttr)).toBe(false);
    expect(await page.evaluate(() => window.__blobScriptInserts)).toBe(0);
    expect(await page.evaluate(() => window.__okScriptAttrs)).toEqual({
        src: 'https://cisma.test/assets/ok.js',
        dataExtra: null,
        onload: null,
        nonce: 'ok-nonce-1',
        integrity: okSri,
        crossorigin: 'anonymous',
        referrerpolicy: 'no-referrer',
    });
    expect(await page.evaluate(() => window.__cardScriptAttrs)).toEqual({
        nonce: 'cards-nonce-1',
        integrity: cardsSri,
        crossorigin: 'anonymous',
        referrerpolicy: 'no-referrer',
    });
    expect(requested.filter((u) => u.includes('evil.example') || u.includes('/content/files/'))).toEqual([]);
    expect(requested.filter((u) => u === 'https://cisma.test/b/')).toHaveLength(1);
});

test('Swup reinitGhostCards recovers reinitInFlight after 15s stalled script load', async ({ page }) => {
    await page.clock.install();
    const pageHtml = (heading, nextHref, withCard = true) => `<!DOCTYPE html>
<html lang="pt-BR" data-header="reading" data-theme-default="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#faf6f1" />
  <title>${heading}</title>
  <link rel="stylesheet" href="/assets/built/screen.css?v=1" />
  <script src="/public/cards.min.js?v=1"></script>
</head>
<body class="post-template">
<div class="site-wrapper">
  <main class="main-content transition-fade" id="swup" tabindex="-1">
    <h1>${heading}</h1>
    ${withCard ? '<div class="kg-toggle-card"></div>' : ''}
    <a id="next" href="${nextHref}">Next</a>
  </main>
</div>
</body></html>`;

    let cardsRequests = 0;
    let reinitCount = 0;
    let stalledRoute = null;
    await page.route('**/*', (route) => {
        const url = route.request().url();
        if (url === 'https://cisma.test/a/') return route.fulfill({ contentType: 'text/html', body: pageHtml('A', '/b/', false) });
        if (url === 'https://cisma.test/b/') return route.fulfill({ contentType: 'text/html', body: pageHtml('B', '/c/', true) });
        if (url === 'https://cisma.test/c/') return route.fulfill({ contentType: 'text/html', body: pageHtml('C', '/b/', true) });
        if (url.startsWith('https://cisma.test/assets/built/screen.css')) return route.fulfill({ contentType: 'text/css', body: '' });
        if (url === 'https://cisma.test/public/cards.min.js?v=1') {
            cardsRequests++;
            // Stall first reinit request (call #2 after initial <head> load) until recovery is verified
            if (cardsRequests === 2) {
                stalledRoute = route;
                return;
            }
            return route.fulfill({
                contentType: 'application/javascript',
                headers: { 'cache-control': 'no-store' },
                body: 'window.__cardsReinitRuns = (window.__cardsReinitRuns || 0) + 1;',
            });
        }
        return route.abort();
    });

    await page.goto('https://cisma.test/a/');
    await page.evaluate(() => {
        window.__cardsReinitRuns = 0;
        window.__reinitAppends = 0;
        new MutationObserver((mutations) => {
            for (const m of mutations) {
                for (const node of m.addedNodes) {
                    if (node.tagName === 'SCRIPT' && node.hasAttribute('data-cisma-reinit')) window.__reinitAppends++;
                }
            }
        }).observe(document.body, { childList: true });
    });
    await page.addScriptTag({ path: JS });
    await page.waitForFunction(() => document.documentElement.classList.contains('swup-enabled'));

    // First swap starts stalled reinit (#1)
    await page.click('#next');
    await expect(page.locator('#swup h1')).toHaveText('B');
    reinitCount = await page.evaluate(() => window.__reinitAppends);
    expect(reinitCount).toBe(1);

    // Second swap before 15s is blocked while reinitInFlight is true
    await page.click('#next');
    await expect(page.locator('#swup h1')).toHaveText('C');
    expect(await page.evaluate(() => window.__reinitAppends)).toBe(1);

    // After 15s timeout recovery, next swap re-appends cards.min.js
    await page.clock.fastForward(15001);
    await page.click('#next');
    await expect(page.locator('#swup h1')).toHaveText('B');
    await expect.poll(() => page.evaluate(() => window.__reinitAppends)).toBe(2);
    if (stalledRoute) {
        await stalledRoute.fulfill({
            contentType: 'application/javascript',
            headers: { 'cache-control': 'no-store' },
            body: 'window.__cardsReinitRuns = (window.__cardsReinitRuns || 0) + 1;',
        });
    }
    await expect.poll(() => page.evaluate(() => window.__cardsReinitRuns)).toBeGreaterThanOrEqual(1);
});

test('members-forms allowlists data-members-autoredirect to true/false only', async ({ page }) => {
    const boxHtml = renderNewsletterBox();
    await mountSyntheticPage(page, {
        viewport: { width: 1280, height: 800 },
        withFooter: true,
        mainHtml: '',
        footerHtml: boxHtml,
    });

    const observed = await page.evaluate(async (signupHtml) => {
        const swup = document.getElementById('swup');
        const proxy = document.querySelector('.site-footer form[data-members-form]');
        const seen = [];
        proxy.addEventListener('submit', (e) => {
            e.preventDefault();
            seen.push(proxy.getAttribute('data-members-autoredirect'));
        });

        for (const val of ['true', 'false', 'https://evil.example', '1', 'true ']) {
            const section = document.createElement('section');
            section.innerHTML = signupHtml;
            const source = section.querySelector('form[data-members-form]');
            source.dataset.membersAutoredirect = val;
            swup.append(section);
            await new Promise((r) => queueMicrotask(r));
            source.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            section.remove();
        }
        return seen;
    }, boxHtml);

    expect(observed).toEqual(['true', 'false', null, null, null]);
});

test('overlay registry uses Map so __proto__ and Object.prototype names cannot hijack state', async ({ page }) => {
    await mountSyntheticPage(page, {
        withMainJs: false,
        modules: true,
        bodyHtml: '<div id="p1" hidden></div><div id="p2" hidden></div>',
    });

    const result = await page.evaluate(async () => {
        const { registerOverlay } = await import('/modules/overlay.js');
        const protoHandle = registerOverlay('__proto__', { panel: document.getElementById('p1') });
        const ctorHandle = registerOverlay('constructor', { panel: document.getElementById('p2') });
        const opened = protoHandle.open();
        const ctorOpen = ctorHandle.isOpen();
        const protoOpen = protoHandle.isOpen();
        protoHandle.close('programmatic');
        return { opened, protoOpen, ctorOpen, polluted: ({}).panel !== undefined };
    });

    expect(result).toEqual({ opened: true, protoOpen: true, ctorOpen: false, polluted: false });
});

test('SSR structured metadata: translation emits @graph JSON-LD, excludes default schema, and populates Highwire citation_* meta tags', async ({ page }) => {
    await page.route('https://cisma.test/content/images/**', (route) => route.fulfill({
        contentType: 'image/gif',
        body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64'),
    }));
    const adversarialTitle = 'Quotes "here" \\ </script><script>alert(1)</script>';
    const basePost = {
        title: adversarialTitle,
        custom_excerpt: 'Resumo com "aspas" </script> e detalhe.',
        feature_image: 'https://cisma.test/content/images/hero.jpg',
        url: 'https://cisma.test/crise-longa/',
        published_at: '2026-05-03T12:00:00Z',
        updated_at: '2026-05-04T15:30:00Z',
        authors: [
            { name: 'Ana Tradutora', url: '/autor/ana-tradutora/' },
            { name: 'Bruno Revisor', url: '/autor/bruno-revisor/' },
        ],
        tags: [
            { name: 'Mundo', visibility: 'public' },
            { name: '#fediverse-a', visibility: 'internal', description: '@ana@social.example' },
            { name: '#original-one', visibility: 'internal', description: 'Clara Author' },
            { name: '#original-two', visibility: 'internal', description: 'David "Writer" Coauthor' },
            {
                name: '#fonte-jacobin',
                visibility: 'internal',
                description: 'Jacobin | The Long Crisis | https://jacobin.com/2026/01/crisis | 2026-01-15 | Republished with permission.',
            },
        ],
    };

    for (const tpl of ['post.hbs', 'custom-masthead.hbs']) {
        const html = renderGhostTemplate(tpl, {
            layout: 'default.hbs',
            context: ['post'],
            site: { title: 'Cisma', url: 'https://cisma.test', locale: 'pt-BR' },
            data: { post: basePost },
        });

        expect(html, `${tpl} excludes default schema`).not.toContain('<!-- ghost_head:schema -->');
        await page.setContent(html);

        const ldScripts = await page.locator('head script[type="application/ld+json"]').allTextContents();
        expect(ldScripts, `${tpl} ld+json count`).toHaveLength(1);
        expect(ldScripts[0], `${tpl} no raw script breakout`).not.toContain('</script>');
        expect(ldScripts[0], `${tpl} no SafeString wrapper`).not.toContain('"string"');

        const parsed = JSON.parse(ldScripts[0]);
        expect(parsed['@context']).toBe('https://schema.org');
        expect(parsed['@graph']).toEqual([
            {
                '@type': 'Article',
                '@id': 'https://cisma.test/crise-longa/#article',
                headline: adversarialTitle,
                url: 'https://cisma.test/crise-longa/',
                mainEntityOfPage: 'https://cisma.test/crise-longa/',
                datePublished: '2026-05-03T12:00:00Z',
                dateModified: '2026-05-04T15:30:00Z',
                inLanguage: 'pt-BR',
                description: 'Resumo com "aspas" </script> e detalhe.',
                image: 'https://cisma.test/content/images/hero.jpg',
                publisher: { '@type': 'Organization', name: 'Cisma', url: 'https://cisma.test' },
                translator: [
                    { '@type': 'Person', name: 'Ana Tradutora' },
                    { '@type': 'Person', name: 'Bruno Revisor' },
                ],
            },
            {
                '@id': 'https://cisma.test/crise-longa/#article',
                author: { '@type': 'Person', name: 'Clara Author' },
            },
            {
                '@id': 'https://cisma.test/crise-longa/#article',
                author: { '@type': 'Person', name: 'David "Writer" Coauthor' },
            },
            {
                '@id': 'https://cisma.test/crise-longa/#article',
                isBasedOn: {
                    '@type': 'CreativeWork',
                    publisher: { '@type': 'Organization', name: 'Jacobin' },
                    name: 'The Long Crisis',
                    url: 'https://jacobin.com/2026/01/crisis',
                    datePublished: '2026-01-15',
                },
            },
        ]);

        const metaValues = async (name) => page.locator(`head meta[name="${name}"]`).evaluateAll((els) => els.map((e) => e.content));
        expect(await metaValues('citation_title')).toEqual([adversarialTitle]);
        expect(await metaValues('citation_author')).toEqual(['Clara Author', 'David "Writer" Coauthor']);
        expect(await metaValues('citation_publication_date')).toEqual(['2026/05/03']);
        expect(await metaValues('citation_journal_title')).toEqual(['Cisma']);
        expect(await metaValues('citation_publisher')).toEqual(['Cisma']);
        expect(await metaValues('citation_language')).toEqual(['pt-BR']);
        expect(await metaValues('citation_fulltext_html_url')).toEqual(['https://cisma.test/crise-longa/']);
    }

    // Tight pipe delimiter (no surrounding spaces) and legacy plain #fonte-* emit clean JSON-LD values
    const tightHtml = renderGhostTemplate('post.hbs', {
        layout: 'default.hbs',
        context: ['post'],
        data: {
            post: {
                ...basePost,
                tags: [
                    { name: '#original-one', visibility: 'internal', description: 'Clara Author' },
                    { name: '#fonte-tight', visibility: 'internal', description: 'Jacobin|The Long Crisis|https://jacobin.com/2026/01/crisis|2026-01-15|Note' },
                    { name: '#fonte-legacy', visibility: 'internal', description: 'Publicado originalmente em Revista Sul.' },
                ],
            },
        },
    });
    await page.setContent(tightHtml);
    const tightParsed = JSON.parse(await page.locator('head script[type="application/ld+json"]').textContent());
    expect(tightParsed['@graph'].slice(2)).toEqual([
        {
            '@id': 'https://cisma.test/crise-longa/#article',
            isBasedOn: {
                '@type': 'CreativeWork',
                publisher: { '@type': 'Organization', name: 'Jacobin' },
                name: 'The Long Crisis',
                url: 'https://jacobin.com/2026/01/crisis',
                datePublished: '2026-01-15',
            },
        },
        {
            '@id': 'https://cisma.test/crise-longa/#article',
            isBasedOn: {
                '@type': 'CreativeWork',
                name: 'Publicado originalmente em Revista Sul.',
            },
        },
    ]);
});

test('SSR structured metadata: non-translation keeps default schema and uses Ghost authors; page context omits post metadata', async ({ page }) => {
    const postData = {
        title: 'Ensaio original',
        url: 'https://cisma.test/ensaio-original/',
        published_at: '2026-05-03T12:00:00Z',
        updated_at: '2026-05-03T12:00:00Z',
        authors: [
            { name: 'Elena Souza', url: '/autor/elena-souza/' },
            { name: 'Fábio Lima', url: '/autor/fabio-lima/' },
        ],
        tags: [{ name: 'Brasil', visibility: 'public' }],
    };

    for (const tpl of ['post.hbs', 'custom-masthead.hbs']) {
        const html = renderGhostTemplate(tpl, {
            layout: 'default.hbs',
            context: ['post'],
            site: { title: 'Cisma', url: 'https://cisma.test', locale: 'pt-BR' },
            data: { post: postData },
        });
        expect(html, `${tpl} keeps default schema`).toContain('<!-- ghost_head:schema -->');
        await page.setContent(html);
        await expect(page.locator('head script[type="application/ld+json"]')).toHaveCount(0);
        const authors = await page.locator('head meta[name="citation_author"]').evaluateAll((els) => els.map((e) => e.content));
        expect(authors).toEqual(['Elena Souza', 'Fábio Lima']);
        await expect(page.locator('head meta[name="citation_title"]')).toHaveAttribute('content', 'Ensaio original');
    }

    const pageHtml = renderGhostTemplate('custom-masthead.hbs', {
        layout: 'default.hbs',
        context: ['page'],
        data: { page: { title: 'Sobre', url: 'https://cisma.test/sobre/' } },
    });
    expect(pageHtml).toContain('<!-- ghost_head:schema -->');
    await page.setContent(pageHtml);
    await expect(page.locator('head meta[name="citation_title"]')).toHaveCount(0);
    await expect(page.locator('head script[type="application/ld+json"]')).toHaveCount(0);
});

test('SSR translation provenance: structured #fonte-*, tight delimiter, partial fields, malicious URLs, and legacy plain credit', async ({ page }) => {
    const renderProvenance = (description, lang = 'pt-BR') => renderGhostTemplate('partials/post/provenance.hbs', {
        lang,
        data: {
            tags: [{ name: '#fonte-test', visibility: 'internal', description }],
        },
    });

    for (const desc of [
        'Jacobin | The Long Crisis | https://jacobin.com/2026/01/crisis | 2026-01-15 | Republished with permission.',
        'Jacobin|The Long Crisis|https://jacobin.com/2026/01/crisis|2026-01-15|Republished with permission.',
    ]) {
        await page.setContent(`<body>${renderProvenance(desc)}</body>`);
        const aside = page.locator('aside.article-provenance');
        await expect(aside).toHaveAttribute('aria-label', 'Publicação original');
        await expect(aside.locator('.article-provenance__label')).toHaveText('Publicação original');
        await expect(aside.locator('.article-provenance__source')).toHaveText('Jacobin');
        const link = aside.locator('cite.article-provenance__title a');
        await expect(link).toHaveText('The Long Crisis');
        await expect(link).toHaveAttribute('href', 'https://jacobin.com/2026/01/crisis');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        await expect(aside.locator('.article-provenance__date')).toHaveText('2026-01-15');
        await expect(aside.locator('.article-provenance__note')).toHaveText('Republished with permission.');
    }

    // English locale label
    await page.setContent(`<body>${renderProvenance('Jacobin | The Long Crisis', 'en')}</body>`);
    await expect(page.locator('aside.article-provenance')).toHaveAttribute('aria-label', 'Original publication');
    await expect(page.locator('.article-provenance__title a')).toHaveCount(0);
    await expect(page.locator('.article-provenance__date')).toHaveCount(0);
    await expect(page.locator('.article-provenance__note')).toHaveCount(0);

    // Malicious / malformed URLs render unlinked in provenance and omitted in JSON-LD isBasedOn
    const badUrls = [
        'javascript:alert(1)',
        'http://a.example',
        '//a.example',
        'https://',
        'https:///evil',
        'https://\\evil',
        'https://a.example /x',
        'https://\ta.example',
        'https://\na.example',
        'https://\ra.example',
    ];
    for (const badUrl of badUrls) {
        const desc = `Jacobin|The Long Crisis|${badUrl}|2026-01-15`;
        await page.setContent(`<body>${renderProvenance(desc)}</body>`);
        await expect(page.locator('.article-provenance a'), `url=${JSON.stringify(badUrl)}`).toHaveCount(0);
        await expect(page.locator('cite.article-provenance__title'), `url=${JSON.stringify(badUrl)}`).toHaveText('The Long Crisis');

        const postHtml = renderGhostTemplate('post.hbs', {
            layout: 'default.hbs',
            context: ['post'],
            data: {
                post: {
                    title: 'Test',
                    url: 'https://cisma.test/test/',
                    authors: [{ name: 'Ana', url: '/autor/ana/' }],
                    tags: [
                        { name: '#original-one', visibility: 'internal', description: 'Clara Author' },
                        { name: '#fonte-bad', visibility: 'internal', description: desc },
                    ],
                },
            },
        });
        await page.setContent(postHtml);
        const parsed = JSON.parse(await page.locator('head script[type="application/ld+json"]').textContent());
        expect(parsed['@graph'][2].isBasedOn.url, `json-ld url=${JSON.stringify(badUrl)}`).toBeUndefined();
    }

    // Legacy plain #fonte-* without pipe delimiter keeps .article-source
    await page.setContent(`<body>${renderProvenance('Publicado originalmente em Revista Sul.')}</body>`);
    await expect(page.locator('aside.article-provenance')).toHaveCount(0);
    await expect(page.locator('p.article-source')).toHaveText('Publicado originalmente em Revista Sul.');
});

test('if-translation ignores #note-original-draft and byline omits empty #original-* description', async ({ page }) => {
    const html = renderGhostTemplate('post.hbs', {
        layout: 'default.hbs',
        context: ['post'],
        data: {
            post: {
                title: 'Nota editorial',
                url: 'https://cisma.test/nota-editorial/',
                authors: [{ name: 'Maria Silva', url: '/autor/maria-silva/' }],
                tags: [{ name: '#note-original-draft', visibility: 'internal', description: 'Internal note' }],
            },
        },
    });
    expect(html).not.toContain('data-translation');
    expect(html).toContain('<!-- ghost_head:schema -->');
    expect(html).not.toContain('Traduzido por');

    const emptyOrigHtml = renderGhostTemplate('partials/post/byline.hbs', {
        data: {
            authors: [{ name: 'Maria Silva', url: '/autor/maria-silva/' }],
            tags: [{ name: '#original-empty', visibility: 'internal', description: '' }],
        },
    });
    await page.setContent(`<body>${emptyOrigHtml}</body>`);
    await expect(page.locator('.byline__orig')).toHaveCount(0);
    await expect(page.locator('.byline')).not.toHaveClass(/byline--compact/);
});

test('custom-masthead.hbs post branch renders full post parity with post.hbs and author-box Mastodon link without site fallback', async ({ page }) => {
    await page.route('https://cisma.test/content/images/**', (route) => route.fulfill({
        contentType: 'image/gif',
        body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64'),
    }));
    const postData = {
        post: {
            title: 'Ensaio completo',
            url: 'https://cisma.test/ensaio-completo/',
            feature_image: 'https://cisma.test/content/images/hero.jpg',
            authors: [
                { name: 'Ana Costa', url: '/autor/ana-costa/', bio: 'Pesquisadora.', mastodon: 'social.example/@ana' },
                { name: 'Bruno Dias', url: '/autor/bruno-dias/', bio: 'Editor.', mastodon: '' },
            ],
            tags: [
                { name: 'Brasil', visibility: 'public', url: '/categoria/brasil/' },
                { name: 'Política', visibility: 'public', url: '/categoria/politica/' },
                { name: '#fediverse-ana', visibility: 'internal', description: '@ana@social.example' },
            ],
        },
    };
    const html = renderGhostTemplate('custom-masthead.hbs', {
        layout: 'default.hbs',
        context: ['post'],
        site: { mastodon: 'mastodon.social/@cisma' },
        partials: { 'post/related': '<section class="more" aria-label="Leia também"></section>' },
        data: postData,
    });
    expect(html).toContain('<meta name="fediverse:creator" content="@ana@social.example" />');
    expect(html).toContain('<link rel="preload" as="image"');
    await page.setContent(html);
    await expect(page.locator('footer.article-footer')).toHaveCount(1);
    await expect(page.locator('.article-cite')).toHaveCount(1);
    await expect(page.locator('section.more')).toHaveCount(1);
    await expect(page.locator('section.article-signup')).toHaveCount(1);
    await expect(page.locator('.author-box')).toHaveCount(2);
    const firstLinks = page.locator('.author-box').nth(0).locator('.author-box__links a[rel="me noopener"]');
    await expect(firstLinks).toHaveCount(1);
    await expect(firstLinks).toHaveAttribute('href', 'https://social.example/@ana');
    await expect(page.locator('.author-box').nth(1).locator('.author-box__links a[rel="me noopener"]')).toHaveCount(0);
});

test('default.hbs emits --color-btn-text via contrast_text_color for dark and light accent colors', () => {
    const darkAccent = renderGhostTemplate('default.hbs', { site: { accent_color: '#864343' } });
    expect(darkAccent).toContain('--color-accent: #864343;');
    expect(darkAccent).toContain('--color-btn-text: #FFFFFF;');

    const lightAccent = renderGhostTemplate('default.hbs', { site: { accent_color: '#F5E050' } });
    expect(lightAccent).toContain('--color-accent: #F5E050;');
    expect(lightAccent).toContain('--color-btn-text: #15171A;');
});

test('tag.hbs page 1 preloads lead image and feed/card.hbs compact_srcset emits 300w/600w and 400x400 for list variant', async ({ page }) => {
    await page.route('https://cisma.test/content/images/**', (route) => route.fulfill({
        contentType: 'image/gif',
        body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64'),
    }));
    const tagPage1 = renderGhostTemplate('tag.hbs', {
        layout: 'default.hbs',
        context: ['tag'],
        partials: { 'feed/card': readFileSync('theme/partials/feed/card.hbs', 'utf8') },
        data: {
            tag: { name: 'Brasil', slug: 'brasil', url: '/categoria/brasil/' },
            posts: [{ title: 'Capa', url: '/capa/', feature_image: 'https://cisma.test/content/images/lead.jpg' }],
            pagination: { total: 1, page: 1, pages: 1 },
        },
    });
    expect(tagPage1).toContain('<link rel="preload" as="image"');

    const tagPage2 = renderGhostTemplate('tag.hbs', {
        layout: 'default.hbs',
        context: ['tag', 'paged'],
        partials: { 'feed/card': readFileSync('theme/partials/feed/card.hbs', 'utf8') },
        data: {
            tag: { name: 'Brasil', slug: 'brasil', url: '/categoria/brasil/' },
            posts: [{ title: 'Antigo', url: '/antigo/', feature_image: 'https://cisma.test/content/images/old.jpg' }],
            pagination: { total: 13, page: 2, pages: 2 },
        },
    });
    expect(tagPage2).not.toContain('<link rel="preload" as="image"');

    const listCard = renderGhostTemplate('partials/feed/card.hbs', {
        data: {
            variant: 'list',
            compact_srcset: true,
            sizes: '9rem',
            title: 'Item da lista',
            url: '/item/',
            feature_image: 'https://cisma.test/content/images/thumb.jpg',
        },
    });
    await page.setContent(`<body>${listCard}</body>`);
    const img = page.locator('.card--list img');
    const srcset = await img.getAttribute('srcset');
    expect(srcset).toContain('300w');
    expect(srcset).toContain('600w');
    expect(srcset).not.toContain('1000w');
    expect(srcset).not.toContain('2000w');
    await expect(img).toHaveAttribute('width', '400');
    await expect(img).toHaveAttribute('height', '400');

    const leadCard = renderGhostTemplate('partials/feed/card.hbs', {
        data: {
            variant: 'lead',
            title: 'Destaque',
            url: '/destaque/',
            feature_image: 'https://cisma.test/content/images/lead.jpg',
        },
    });
    await page.setContent(`<body>${leadCard}</body>`);
    const leadImg = page.locator('.card--lead img');
    expect(await leadImg.getAttribute('srcset')).toContain('2000w');
    await expect(leadImg).toHaveAttribute('width', '600');
    await expect(leadImg).toHaveAttribute('height', '400');
});

test('members-forms resists DOM clobbering, allowlists form type, skips disabled extra fields, and recovers after 25s loading stall', async ({ page }) => {
    await page.clock.install();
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
        section.innerHTML = signupHtml;
        const source = section.querySelector('form[data-members-form]');
        source.dataset.membersForm = 'evil-action';
        source.insertAdjacentHTML('beforeend', `
            <input name="classList" type="hidden" value="x" />
            <input name="matches" type="hidden" value="x" />
            <input name="closest" type="hidden" value="x" />
            <input name="dataset" type="hidden" value="x" />
            <input name="querySelector" type="hidden" value="x" />
            <input type="text" data-members-name value="Disabled Name" disabled />
            <input type="hidden" data-members-label value="enabled-label" />
            <input type="hidden" data-members-label value="disabled-label" disabled />
        `);
        swup.append(section);
        await new Promise((r) => queueMicrotask(r));

        const proxy = document.querySelector('.site-footer form[data-members-form]');
        let observed = null;
        proxy.addEventListener('submit', (e) => {
            e.preventDefault();
            observed = {
                type: proxy.dataset.membersForm,
                names: [...proxy.querySelectorAll('input[data-members-name]')].map((el) => el.value),
                labels: [...proxy.querySelectorAll('input[data-members-label]')].map((el) => el.value),
            };
            proxy.classList.add('loading');
        });

        Element.prototype.querySelector.call(source, 'input[data-members-email]').value = 'reader@example.org';
        const ev = new Event('submit', { bubbles: true, cancelable: true });
        source.dispatchEvent(ev);
        await new Promise((r) => queueMicrotask(r));
        const getClassList = Object.getOwnPropertyDescriptor(Element.prototype, 'classList').get;
        return { prevented: ev.defaultPrevented, observed, loadingNow: getClassList.call(source).contains('loading') };
    }, boxHtml);

    expect(result).toEqual({
        prevented: true,
        observed: { type: 'subscribe', names: [], labels: ['enabled-label'] },
        loadingNow: true,
    });

    await page.clock.fastForward(25001);
    const sourceForm = page.locator('#swup form[data-members-form]');
    await expect.poll(() => sourceForm.evaluate((el) => {
        const list = Object.getOwnPropertyDescriptor(Element.prototype, 'classList').get.call(el);
        return { loading: list.contains('loading'), error: list.contains('error') };
    })).toEqual({ loading: false, error: true });
    await expect(sourceForm.locator('[data-members-error]')).toHaveText('Não foi possível conectar agora. Tente novamente em instantes.');
});

test('members-forms surfaces error when proxy form lacks email input', async ({ page }) => {
    const boxHtml = renderNewsletterBox();
    await mountSyntheticPage(page, {
        viewport: { width: 1280, height: 800 },
        withFooter: true,
        mainHtml: '',
        footerHtml: boxHtml,
    });

    await page.evaluate(async (signupHtml) => {
        document.querySelector('.site-footer input[data-members-email]').remove();
        const section = document.createElement('section');
        section.innerHTML = signupHtml;
        document.getElementById('swup').append(section);
        await new Promise((r) => queueMicrotask(r));
        section.querySelector('input[data-members-email]').value = 'reader@example.org';
        section.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    }, boxHtml);

    const sourceForm = page.locator('#swup form[data-members-form]');
    await expect(sourceForm).toHaveClass(/\berror\b/);
    await expect(sourceForm.locator('[data-members-error]')).toHaveText('Não foi possível conectar agora. Tente novamente em instantes.');
});

test('members-forms falls back to footer proxy offline message for native .kg-signup-card forms', async ({ page }) => {
    const boxHtml = renderNewsletterBox();
    await mountSyntheticPage(page, {
        viewport: { width: 1280, height: 800 },
        withFooter: true,
        mainHtml: '',
        footerHtml: boxHtml,
    });

    await page.evaluate(async () => {
        document.querySelector('.site-footer input[data-members-email]').remove();
        const card = document.createElement('div');
        card.className = 'kg-card kg-signup-card';
        card.innerHTML = `
            <form data-members-form="subscribe">
                <input data-members-email type="email" value="reader@example.org" />
                <div class="message-error"><span data-members-error>Generic invalid email</span></div>
            </form>`;
        document.getElementById('swup').append(card);
        await new Promise((r) => queueMicrotask(r));
        card.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    const cardForm = page.locator('.kg-signup-card form[data-members-form]');
    await expect(cardForm).toHaveClass(/\berror\b/);
    await expect(cardForm.locator('[data-members-error]')).toHaveText('Não foi possível conectar agora. Tente novamente em instantes.');
});

test('overlay preserves pre-existing inert siblings and supports declarative dismissOnOutsideClick', async ({ page }) => {
    await loadSyntheticPage(page, {
        viewport: { width: 320, height: 640 },
        bodyHtml: '<p>Texto.</p>',
        afterArticleHtml: '<div id="already-inert" inert>Pre-inert</div>',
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

test('header.js reading mode skips writeDate and markActiveLinks rejects non-http URLs', async ({ page }) => {
    await mountSyntheticPage(page, {
        url: 'https://cisma.test/categoria/brasil/',
        headerMode: 'reading',
        bodyClass: 'tag-template',
        headerHtml: '<header class="hd" id="site-header"><div class="hd__row"></div><div class="hd__meta"><time class="hd__date">keep</time></div><nav class="hd__sections"><a id="js-link" href="javascript:alert(1)">Bad</a></nav></header>',
        mainHtml: '<p>Lista.</p>',
    });
    await expect(page.locator('.hd__date')).toHaveText('keep');
    await expect(page.locator('#js-link')).not.toHaveAttribute('aria-current');
});

test('progress.js performs zero layout reads inside scroll rAF', async ({ page }) => {
    await loadSyntheticPage(page, { bodyHtml: '<div style="height:3000px"><p>Texto longo</p></div>' });
    const reads = await page.evaluate(async () => {
        const article = document.querySelector('body.post-template .article-content');
        let rectReads = 0;
        const origRect = article.getBoundingClientRect.bind(article);
        article.getBoundingClientRect = () => {
            rectReads++;
            return origRect();
        };
        window.scrollTo(0, 600);
        window.dispatchEvent(new Event('scroll'));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return { rectReads, transform: document.getElementById('reading-progress').style.transform };
    });
    expect(reads.rectReads).toBe(0);
    expect(reads.transform).toMatch(/scaleX\(0\.[1-9]|scaleX\(1/);
});

test('reading-tools announces contextual changes via single #reading-status region instead of output aria-live', async ({ page }) => {
    await loadSyntheticPage(page, { bodyHtml: '<p>Texto.</p>' });
    const liveAttrs = await page.locator('.reading-pill__value').evaluateAll((els) => els.map((el) => el.getAttribute('aria-live')));
    expect(liveAttrs).toEqual([null, null, null]);

    await page.click('#reading-toggle');
    await page.click('[data-step="scale"][data-dir="1"]');
    await expect(page.locator('#reading-status')).toHaveText('Tamanho do texto: 110%');

    await page.click('[data-prefs-reset]');
    await expect(page.locator('#reading-status')).toHaveText('Padrão restaurado');
});

test('reading-tools stacks above reading-progress and below drawer, and short landscape un-fixes header', async ({ page }) => {
    await loadSyntheticPage(page, {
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
});

test('ergonomics: footnote gap, article-tags control border, cite status height, author meta underline, footer touch target, justification cutoff, and fullscreen lead min-height', async ({ page }) => {
    await loadSyntheticPage(page, {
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
                    <div class="card__media"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="" /></div>
                    <div class="card__body"><h1 class="card__title">Manchete</h1><p class="card__dek">Resumo</p></div>
                </article>
            </section>`,
    });
    const layout = await page.evaluate(() => {
        const lead = getComputedStyle(document.querySelector('.home-top--fullscreen .card--lead'));
        const leadRect = document.querySelector('.home-top--fullscreen .card--lead').getBoundingClientRect();
        const titleFs = parseFloat(getComputedStyle(document.querySelector('.home-top--fullscreen .card__title')).fontSize);
        const authorLink = getComputedStyle(document.querySelector('.author-hero__meta a'));
        return {
            leadMinHeight: parseFloat(lead.minHeight),
            leadHeight: leadRect.height,
            titleFs,
            authorLinkDec: authorLink.textDecorationLine,
        };
    });
    expect(layout.leadMinHeight).toBeGreaterThan(0);
    expect(layout.leadHeight).toBeGreaterThanOrEqual(layout.leadMinHeight);
    expect(layout.titleFs).toBeGreaterThan(22);
    expect(layout.authorLinkDec).toBe('underline');
});
