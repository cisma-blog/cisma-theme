// Layer 2 synthetic component tests for post-parser.js (DOM mXSS defense, listener preservation,
// duplicate citation IDs, loose lists, inline prefixes, and translation source credits with references).
import { test, expect } from './fixtures.js';
import { JS, mountSyntheticPage } from './render.js';

const renderPost = (page, { bodyHtml, translation = false, isPost = true, lang = 'pt-BR', ...opts }) =>
    mountSyntheticPage(page, {
        lang,
        bodyClass: isPost ? 'post-template' : 'page-template',
        articleAttrs: translation ? ' data-translation' : '',
        withPrefs: false,
        bodyHtml,
        ...opts,
    });

test('TreeWalker preserves Koenig listeners, skips code/links/attributes, and generates unique ref IDs', async ({ page }) => {
    await renderPost(page, {
        bodyHtml: `
            <p data-x="[1]">Primeira citação[1] e repetição[1] com <code>array[1]</code> e <a href="/x">[1]</a>.</p>
            <div class="kg-toggle-card"><button class="kg-toggle-heading" type="button">Toggle</button></div>
            <p><em>[1]: Nota com <strong>ênfase</strong>.</em></p>
        `,
        beforeMainJs: (p) => p.evaluate(() => {
            window.__toggleClicks = 0;
            document.querySelector('.kg-toggle-heading')?.addEventListener('click', () => { window.__toggleClicks++; });
        }),
    });

    await page.click('.kg-toggle-heading');
    expect(await page.evaluate(() => window.__toggleClicks)).toBe(1);

    await expect(page.locator('code')).toHaveText('array[1]');
    await expect(page.locator('.gh-content > p > a')).toHaveText('[1]');
    await expect(page.locator('.gh-content > p').first()).toHaveAttribute('data-x', '[1]');

    const ids = await page.locator('sup.footnote-ref a').evaluateAll((els) => els.map((e) => e.id));
    expect(ids).toEqual(['ref-1', 'ref-1-2']);

    await expect(page.locator('.footnotes h2.footnotes__title')).toHaveText('Notas');
    await expect(page.locator('#fn-1')).toContainText('Nota com ênfase.');
    await expect(page.locator('#fn-1')).not.toContainText('[1]:');
});

test('loose-list definitions preserve all paragraphs and remove emptied <ul>', async ({ page }) => {
    await renderPost(page, {
        bodyHtml: `
            <p>Corpo do texto[1].</p>
            <ul><li><p>[1]: Primeiro parágrafo.</p><p>Segundo parágrafo.</p></li></ul>
        `,
    });

    await expect(page.locator('.gh-content > ul')).toHaveCount(0);
    await expect(page.locator('#fn-1')).toContainText('Primeiro parágrafo.');
    await expect(page.locator('#fn-1')).toContainText('Segundo parágrafo.');
});

test('translation with References hoists source credit cleanly and ignores trailing empty <p><br></p>', async ({ page }) => {
    await renderPost(page, {
        translation: true,
        bodyHtml: `
            <p>Texto traduzido com calma.</p>
            <h2>Referências</h2>
            <ul><li>MARX, Karl. O Capital.</li></ul>
            <hr>
            <p>Publicado originalmente em <a href="https://example.org"><em>Revista</em></a>.</p>
            <p><br></p>
        `,
    });

    await expect(page.locator('.article-header .article-source')).toContainText('Revista');
    await expect(page.locator('.references h2')).toHaveText('Referências');
    await expect(page.locator('.references')).not.toContainText('Publicado originalmente');
    await expect(page.locator('.gh-content .end-mark')).toHaveCount(1);
});

test('SSR #fonte-* .article-source skips client-side hoisting (zero CLS, no duplication)', async ({ page }) => {
    await renderPost(page, {
        translation: true,
        articleHeaderHtml: `
            <h1 class="article-title">Tradução SSR</h1>
            <p class="byline">Por Autor</p>
            <p class="article-source">Publicado originalmente em Revista X.</p>`,
        bodyHtml: `
            <p>Corpo do artigo traduzido.</p>
            <hr>
            <p>Nota editorial preservada.</p>`,
    });

    await expect(page.locator('.article-header .article-source')).toHaveCount(1);
    await expect(page.locator('.article-header .article-source')).toHaveText('Publicado originalmente em Revista X.');
    await expect(page.locator('.gh-content')).toContainText('Nota editorial preservada.');
});

test('tables stay display: table, are wrapped once, number untitled regions, and set tabindex="0" only on overflow', async ({ page }) => {
    await renderPost(page, {
        bodyHtml: `
            <table><thead><tr><th>Coluna A</th><th>Coluna B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>
            <table style="min-width:1400px"><thead><tr><th>Larga A</th><th>Larga B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>
            <pre><code>const x = 1;</code></pre>
            <pre style="white-space:pre"><code>${'const longIdentifier = 1234567890; '.repeat(12)}</code></pre>
        `,
    });

    // Run a second time both with and without data-cisma-parsed to verify wrapTables idempotency
    await page.addScriptTag({ path: JS });
    await page.evaluate(() => { delete document.querySelector('.gh-content').dataset.cismaParsed; });
    await page.addScriptTag({ path: JS });

    const wrappers = page.locator('.gh-content .table-scroll');
    await expect(wrappers).toHaveCount(2);
    await expect(wrappers.nth(0)).toHaveAttribute('role', 'region');
    await expect(wrappers.nth(0)).toHaveAttribute('aria-label', 'Tabela 1');
    await expect(wrappers.nth(0)).not.toHaveAttribute('tabindex');
    await expect(wrappers.nth(1)).toHaveAttribute('aria-label', 'Tabela 2');
    await expect(wrappers.nth(1)).toHaveAttribute('tabindex', '0');

    expect(await page.locator('.article-content table').first().evaluate((el) => getComputedStyle(el).display)).toBe('table');
    expect(await wrappers.first().evaluate((el) => getComputedStyle(el).overflowX)).toBe('auto');
    const pres = page.locator('.article-content pre');
    await expect(pres.nth(0)).not.toHaveAttribute('tabindex');
    await expect(pres.nth(1)).toHaveAttribute('tabindex', '0');
});

test('localizes footnote heading, ref/backref labels, and numbered table region by html[lang]', async ({ page }) => {
    const bodyHtml = `
        <p>Sample citation[1].</p>
        <table><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>
        <p>[1]: Footnote body.</p>
    `;

    await renderPost(page, { lang: 'en', bodyHtml });
    await expect(page.locator('.footnotes h2.footnotes__title')).toHaveText('Notes');
    await expect(page.locator('sup.footnote-ref a')).toHaveAttribute('aria-label', 'Note 1');
    await expect(page.locator('.footnote-backref')).toHaveAttribute('aria-label', 'Back to note 1 in text');
    await expect(page.locator('.table-scroll')).toHaveAttribute('aria-label', 'Table 1');

    await renderPost(page, { lang: 'pt-BR', bodyHtml });
    await expect(page.locator('.footnotes h2.footnotes__title')).toHaveText('Notas');
    await expect(page.locator('sup.footnote-ref a')).toHaveAttribute('aria-label', 'Nota 1');
    await expect(page.locator('.footnote-backref')).toHaveAttribute('aria-label', 'Voltar à nota 1 no texto');
    await expect(page.locator('.table-scroll')).toHaveAttribute('aria-label', 'Tabela 1');
});

test('clicking footnote ref opens accessible popover without backref, Escape closes and restores focus', async ({ page }) => {
    await renderPost(page, {
        bodyHtml: `
            <p>Texto com nota<span id="marker"></span>[1] para testar o popover.</p>
            <p>[1]: Conteúdo com <em>ênfase</em> e <a href="https://example.org">link externo</a>.</p>
        `,
    });

    const ref = page.locator('sup.footnote-ref a').first();
    const popover = page.locator('[data-footnote-popover]');
    await expect(ref).toHaveAttribute('aria-expanded', 'false');
    await expect(ref).toHaveAttribute('data-footnote-id', '1');
    await expect(page.locator('#fn-1')).toHaveAttribute('data-footnote-id', '1');

    await ref.click();
    await expect(popover).toBeVisible();
    await expect(ref).toHaveAttribute('aria-expanded', 'true');
    const controlsId = await ref.getAttribute('aria-controls');
    expect(controlsId).toBeTruthy();
    await expect(popover).toHaveAttribute('id', controlsId);
    await expect(popover).toContainText('Conteúdo com ênfase e link externo.');
    await expect(popover).not.toContainText('↩');
    await expect(popover.locator('.footnote-backref')).toHaveCount(0);
    await expect(popover.locator('a[href="#fn-1"]')).toHaveCount(1);

    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
    await expect(ref).toHaveAttribute('aria-expanded', 'false');
    await expect(ref).toBeFocused();
});

test('initFootnotesUI is idempotent across repeated calls and closeAllOverlays closes cleanly', async ({ page }) => {
    await renderPost(page, {
        articleHeaderHtml: '',
        withMainJs: false,
        modules: true,
        bodyHtml: `
            <p>Parágrafo com referência[1].</p>
            <p>[1]: Definição da nota.</p>
        `,
    });

    await page.evaluate(async () => {
        const { initPostParser } = await import('/modules/post-parser.js');
        const { initFootnotesUI } = await import('/modules/footnotes-ui.js');
        const { closeAllOverlays } = await import('/modules/overlay.js');
        initPostParser(document);
        initFootnotesUI(document);
        initFootnotesUI(document);
        window.__closeAllOverlays = closeAllOverlays;
    });

    await expect(page.locator('[data-footnote-popover]')).toHaveCount(1);
    const ref = page.locator('sup.footnote-ref a').first();
    await ref.click();
    await expect(page.locator('[data-footnote-popover]')).toBeVisible();
    await expect(ref).toHaveAttribute('aria-expanded', 'true');

    await ref.click();
    await expect(page.locator('[data-footnote-popover]')).toBeHidden();
    await expect(ref).toHaveAttribute('aria-expanded', 'false');

    await ref.click();
    await expect(page.locator('[data-footnote-popover]')).toBeVisible();
    await page.evaluate(() => window.__closeAllOverlays('programmatic'));
    await expect(page.locator('[data-footnote-popover]')).toBeHidden();
    await expect(ref).toHaveAttribute('aria-expanded', 'false');
});

test('reading panel and footnote popover are mutually exclusive and Escape dismisses active overlay without focus conflict', async ({ page }) => {
    await renderPost(page, {
        articleHeaderHtml: '',
        withDrawer: true,
        withReadingTools: true,
        bodyHtml: `
            <p>Parágrafo com referência[1] e <a href="#alvo" id="outside-link">link fora</a>.</p>
            <p>[1]: Definição da nota.</p>
        `,
    });

    const ref = page.locator('sup.footnote-ref a').first();
    const popover = page.locator('[data-footnote-popover]');
    const readingToggle = page.locator('#reading-toggle');
    const readingPanel = page.locator('#reading-panel');

    await ref.click();
    await expect(popover).toBeVisible();
    await readingToggle.click();
    await expect(readingPanel).toBeVisible();
    await expect(popover).toBeHidden();
    await expect(ref).toHaveAttribute('aria-expanded', 'false');
    await expect(readingToggle).toBeFocused();

    await ref.click();
    await expect(popover).toBeVisible();
    await expect(readingPanel).toBeHidden();
    await expect(readingToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(popover.locator('.footnote-popover__close')).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
    await expect(readingPanel).toBeHidden();
    await expect(ref).toBeFocused();

    await readingToggle.click();
    await expect(readingPanel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(readingPanel).toBeHidden();
    await expect(readingToggle).toBeFocused();
});

test('Tab past last focusable item or Shift+Tab from close button dismisses footnote popover and returns focus to ref', async ({ page }) => {
    await renderPost(page, {
        bodyHtml: `
            <p>Texto com nota[1] no meio do parágrafo.</p>
            <p>[1]: Corpo com <a href="https://example.org">link interno</a>.</p>
        `,
    });

    const ref = page.locator('sup.footnote-ref a').first();
    const popover = page.locator('[data-footnote-popover]');
    const closeBtn = popover.locator('.footnote-popover__close');
    const bodyLink = popover.locator('.footnote-popover__body a');
    const jumpLink = popover.locator('.footnote-popover__jump');

    await ref.click();
    await expect(popover).toBeVisible();
    await expect(closeBtn).toBeFocused();
    const ctrlShiftTabAllowed = await closeBtn.evaluate((el) => el.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }),
    ));
    expect(ctrlShiftTabAllowed).toBe(true);
    await expect(popover).toBeVisible();
    await page.keyboard.press('Shift+Tab');
    await expect(popover).toBeHidden();
    await expect(ref).toHaveAttribute('aria-expanded', 'false');
    await expect(ref).toBeFocused();

    await ref.click();
    await expect(closeBtn).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(bodyLink).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(jumpLink).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(popover).toBeHidden();
    await expect(ref).toHaveAttribute('aria-expanded', 'false');
    await expect(ref).toBeFocused();
});

test('wide viewports (1440x900) render zero sidenotes while keeping popover and bottom footnotes active', async ({ page }) => {
    await renderPost(page, {
        viewport: { width: 1440, height: 900 },
        bodyHtml: `
            <p>Primeiro parágrafo com duas notas[1] e segunda nota[2] próximas.</p>
            <p>Segundo parágrafo de desenvolvimento do argumento editorial.</p>
            <p>[1]: Primeira nota explicativa.</p>
            <p>[2]: Segunda nota explicativa.</p>
        `,
    });

    await expect(page.locator('.footnote-sidenotes')).toHaveCount(0);
    await expect(page.locator('.footnote-sidenote')).toHaveCount(0);
    await expect(page.locator('.footnotes')).toBeVisible();
    await expect(page.locator('#fn-1')).toBeVisible();

    await page.locator('sup.footnote-ref a').first().click();
    await expect(page.locator('[data-footnote-popover]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-footnote-popover]')).toBeHidden();
});

test('end mark clones default glyph from #cisma-end-mark template in --color-accent', async ({ page }) => {
    for (const theme of ['light', 'dark']) {
        await renderPost(page, {
            theme,
            bodyHtml: '<p>Parágrafo final.</p>',
            articleFooterHtml: '<template id="cisma-end-mark"><span class="end-mark__glyph" aria-hidden="true">∗</span></template>',
        });

        const mark = page.locator('.gh-content .end-mark');
        await expect(mark, theme).toHaveCount(1);
        await expect(mark, theme).toHaveAttribute('aria-hidden', 'true');
        await expect(mark.locator('svg'), theme).toHaveCount(0);
        const glyph = mark.locator('.end-mark__glyph');
        await expect(glyph, theme).toHaveText('∗');
        const colors = await glyph.evaluate((el) => ({
            color: getComputedStyle(el).color,
            probe: (() => {
                const s = document.createElement('span');
                s.style.color = 'var(--color-accent)';
                document.body.append(s);
                const c = getComputedStyle(s).color;
                s.remove();
                return c;
            })(),
        }));
        expect(colors.color, theme).toBe(colors.probe);
    }
});

test('end mark clones inline SVG override from #cisma-end-mark template in SVG namespace with accent fill', async ({ page }) => {
    const customSvg = '<svg data-custom-mark="1" viewBox="0 0 24 12" aria-hidden="true" focusable="false"><path d="M0 0h24v12H0z"/></svg>';
    await renderPost(page, {
        bodyHtml: '<p>Parágrafo final com SVG customizado.</p>',
        articleFooterHtml: `<template id="cisma-end-mark">${customSvg}</template>`,
    });

    const mark = page.locator('.gh-content .end-mark');
    await expect(mark).toHaveCount(1);
    await expect(mark.locator('svg[data-custom-mark="1"] path')).toHaveCount(1);
    const metrics = await mark.locator('svg').evaluate((svg) => {
        const s = document.createElement('span');
        s.style.color = 'var(--color-accent)';
        document.body.append(s);
        const accent = getComputedStyle(s).color;
        s.remove();
        const box = svg.getBoundingClientRect();
        const fs = parseFloat(getComputedStyle(svg.parentElement).fontSize);
        return {
            ns: svg.namespaceURI,
            fill: getComputedStyle(svg.querySelector('path')).fill,
            accent,
            height: box.height,
            width: box.width,
            fs,
        };
    });
    expect(metrics.ns).toBe('http://www.w3.org/2000/svg');
    expect(metrics.fill).toBe(metrics.accent);
    expect(metrics.height).toBeGreaterThan(metrics.fs * 0.55);
    expect(metrics.height).toBeLessThan(metrics.fs * 0.85);
    expect(metrics.width).toBeGreaterThan(metrics.height);
});

test('end mark falls back to ∗ glyph when #cisma-end-mark template is absent and omits mark when empty', async ({ page }) => {
    await renderPost(page, { bodyHtml: '<p>Sem template.</p>' });
    const mark = page.locator('.gh-content .end-mark');
    await expect(mark).toHaveCount(1);
    await expect(mark).toHaveText('∗');
    await expect(mark.locator('svg')).toHaveCount(0);

    await renderPost(page, {
        bodyHtml: '<p>Template vazio.</p>',
        articleFooterHtml: '<template id="cisma-end-mark"></template>',
    });
    await expect(page.locator('.gh-content .end-mark')).toHaveCount(0);

    // Template outside <article> must be ignored (falls back to default glyph)
    await renderPost(page, {
        bodyHtml: '<p>Template fora do artigo.</p>',
        afterArticleHtml: '<template id="cisma-end-mark"><span data-outside="1">X</span></template>',
    });
    await expect(page.locator('.gh-content .end-mark')).toHaveText('∗');
    await expect(page.locator('[data-outside="1"]')).toHaveCount(0);
});

test('footnote popover refuses to clone elements outside .gh-content', async ({ page }) => {
    await renderPost(page, {
        bodyHtml: '<p>Texto com nota maliciosa<sup class="footnote-ref"><a href="#fn-outside">1</a></sup>.</p>',
        afterArticleHtml: '<div id="fn-outside">SECRET_OUTSIDE_CONTENT</div>',
    });

    const ref = page.locator('sup.footnote-ref a[href="#fn-outside"]');
    await ref.click();
    await expect(page.locator('[data-footnote-popover]')).toBeHidden();
    await expect(page.locator('[data-footnote-popover]')).not.toContainText('SECRET_OUTSIDE_CONTENT');
});

test('SSR .article-provenance skips client-side moveSourceCredit hoisting', async ({ page }) => {
    await renderPost(page, {
        translation: true,
        articleHeaderHtml: `
            <h1 class="article-title">Tradução com provenance</h1>
            <p class="byline">Por Autor</p>
            <aside class="article-provenance" aria-label="Publicação original">
                <span class="article-provenance__label">Publicação original</span>
                <span class="article-provenance__source">Jacobin</span>
            </aside>`,
        bodyHtml: `
            <p>Corpo do artigo traduzido.</p>
            <hr>
            <p>Nota editorial preservada.</p>`,
    });

    await expect(page.locator('.article-header .article-provenance')).toHaveCount(1);
    await expect(page.locator('.article-header .article-source')).toHaveCount(0);
    await expect(page.locator('.gh-content hr')).toHaveCount(1);
    await expect(page.locator('.gh-content')).toContainText('Nota editorial preservada.');
});

test('groupReferences does not absorb .article-provenance placed after References heading', async ({ page }) => {
    await renderPost(page, {
        bodyHtml: `
            <p>Corpo do artigo.</p>
            <h2>Referências</h2>
            <ul><li>SILVA, Maria. Ensaio. 2026.</li></ul>
            <aside class="article-provenance" aria-label="Publicação original">
                <span class="article-provenance__source">Jacobin</span>
            </aside>`,
    });

    await expect(page.locator('.references h2')).toHaveText('Referências');
    await expect(page.locator('.references li')).toHaveCount(1);
    await expect(page.locator('.references .article-provenance')).toHaveCount(0);
    await expect(page.locator('.gh-content .article-provenance')).toHaveCount(1);
});

test('moveSourceCredit bails out when .article-source or .article-provenance exists anywhere in article', async ({ page }) => {
    await renderPost(page, {
        translation: true,
        bodyHtml: `
            <p>Corpo do artigo traduzido.</p>
            <aside class="article-provenance"><span class="article-provenance__source">Fonte</span></aside>
            <hr>
            <p>Nota editorial preservada.</p>`,
    });
    await expect(page.locator('.article-header .article-source')).toHaveCount(0);
    await expect(page.locator('.gh-content hr')).toHaveCount(1);
    await expect(page.locator('.gh-content')).toContainText('Nota editorial preservada.');
});

test('SKIP_REF_ANCESTORS skips interactive, form, and embedded elements', async ({ page }) => {
    await renderPost(page, {
        bodyHtml: `
            <p>Texto[1] com <button type="button">btn[1]</button> <label>lbl[1]</label> <select><option>opt[1]</option></select></p>
            <iframe title="frame[1]" srcdoc=""></iframe>
            <object>obj[1]</object>
            <p>[1]: Nota.</p>`,
    });
    await expect(page.locator('sup.footnote-ref')).toHaveCount(1);
    await expect(page.locator('.gh-content button')).toHaveText('btn[1]');
    await expect(page.locator('.gh-content label')).toHaveText('lbl[1]');
    await expect(page.locator('.gh-content option')).toHaveText('opt[1]');
});

test('initPostParser uses content.ownerDocument when invoked on a separate HTML document', async ({ page }) => {
    await renderPost(page, { withMainJs: false, modules: true, bodyHtml: '<p>Host</p>' });
    const result = await page.evaluate(async () => {
        const { initPostParser } = await import('/modules/post-parser.js');
        const other = document.implementation.createHTMLDocument('Other');
        other.documentElement.lang = 'en';
        other.body.className = 'post-template';
        other.body.innerHTML = '<article><div class="gh-content"><p>Ref[1]</p><p>[1]: Def</p></div></article>';
        initPostParser(other);
        const fn = other.querySelector('#fn-1');
        return {
            heading: other.querySelector('.footnotes__title')?.textContent,
            sameOwner: fn?.ownerDocument === other,
            endMarkOwner: other.querySelector('.end-mark')?.ownerDocument === other,
        };
    });
    expect(result).toEqual({ heading: 'Notes', sameOwner: true, endMarkOwner: true });
});

test('footnotes render in numeric order rather than lexicographic order', async ({ page }) => {
    await renderPost(page, {
        bodyHtml: `
            <p>References[10], [2], and [1].</p>
            <p>[10]: Tenth note.</p>
            <p>[2]: Second note.</p>
            <p>[1]: First note.</p>
        `,
    });

    const ids = await page.locator('.footnotes-list > li').evaluateAll((els) => els.map((el) => el.id));
    expect(ids).toEqual(['fn-1', 'fn-2', 'fn-10']);
});

test('moveSourceCredit hoists 279-character credit and rejects credits at or above 280 characters', async ({ page }) => {
    const credit279 = 'a'.repeat(279);
    await renderPost(page, {
        translation: true,
        bodyHtml: `<p>Body.</p><hr><p>${credit279}</p>`,
    });
    await expect(page.locator('.article-header .article-source')).toHaveText(credit279);

    const credit280 = 'b'.repeat(280);
    await renderPost(page, {
        translation: true,
        bodyHtml: `<p>Body.</p><hr><p>${credit280}</p>`,
    });
    await expect(page.locator('.article-header .article-source')).toHaveCount(0);
    await expect(page.locator('.gh-content hr')).toHaveCount(1);
    await expect(page.locator('.gh-content')).toContainText(credit280);
});

test('tables and code blocks toggle tabindex="0" across viewport resize and zoom', async ({ page }) => {
    await renderPost(page, {
        viewport: { width: 1280, height: 800 },
        bodyHtml: `
            <table style="min-width:480px"><thead><tr><th>Coluna A</th><th>Coluna B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>
            <pre style="white-space:pre"><code>${'x'.repeat(55)}</code></pre>
        `,
    });

    const wrapper = page.locator('.gh-content .table-scroll').first();
    const pre = page.locator('.article-content pre').first();
    await expect(wrapper).not.toHaveAttribute('tabindex');
    await expect(pre).not.toHaveAttribute('tabindex');

    await page.setViewportSize({ width: 320, height: 800 });
    await expect(wrapper).toHaveAttribute('tabindex', '0');
    await expect(pre).toHaveAttribute('tabindex', '0');

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(wrapper).not.toHaveAttribute('tabindex');
    await expect(pre).not.toHaveAttribute('tabindex');
});

test('captioned table does not consume fallback counter for subsequent uncaptioned table', async ({ page }) => {
    await renderPost(page, {
        bodyHtml: `
            <table><caption>Dados econômicos</caption><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>
            <table><thead><tr><th>B</th></tr></thead><tbody><tr><td>2</td></tr></tbody></table>
        `,
    });

    const wrappers = page.locator('.gh-content .table-scroll');
    await expect(wrappers).toHaveCount(2);
    await expect(wrappers.nth(0)).toHaveAttribute('aria-label', 'Dados econômicos');
    await expect(wrappers.nth(1)).toHaveAttribute('aria-label', 'Tabela 1');
});
