// Layer 2 synthetic component tests for post-parser.js (DOM mXSS defense, listener preservation,
// duplicate citation IDs, loose lists, inline prefixes, and translation source credits with references).
import { test, expect } from './fixtures.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CSS = path.join(ROOT, 'theme/assets/built/screen.css');
const JS = path.join(ROOT, 'theme/assets/built/main.js');
const MODULES_DIR = path.join(ROOT, 'theme/assets/js/modules');

async function renderPost(page, { bodyHtml, translation = false, isPost = true, lang = 'pt-BR' }) {
    const html = `<!DOCTYPE html>
<html lang="${lang}" data-header="reading" data-theme="light">
<head><meta charset="utf-8" /></head>
<body class="${isPost ? 'post-template' : 'page-template'}">
<div class="site-wrapper">
  <header class="hd" id="site-header"><div class="hd__row"></div><nav class="hd__sections"></nav></header>
  <main id="swup" tabindex="-1">
    <article class="article"${translation ? ' data-translation' : ''}>
      <header class="article-header">
        <h1 class="article-title">Título de Teste</h1>
        <p class="byline">Por Autor</p>
      </header>
      <div class="article-content gh-content">${bodyHtml}</div>
    </article>
  </main>
</div>
</body></html>`;
    await page.route('https://cisma.test/**', (route) => route.fulfill({ contentType: 'text/html', body: html }));
    await page.goto('https://cisma.test/post/');
    await page.addStyleTag({ path: CSS });
    await page.evaluate(() => {
        window.__toggleClicks = 0;
        document.querySelector('.kg-toggle-heading')?.addEventListener('click', () => { window.__toggleClicks++; });
    });
    await page.addScriptTag({ path: JS });
}

test('TreeWalker preserves Koenig listeners, skips code/links/attributes, and generates unique ref IDs', async ({ page }) => {
    await renderPost(page, {
        bodyHtml: `
            <p data-x="[1]">Primeira citação[1] e repetição[1] com <code>array[1]</code> e <a href="/x">[1]</a>.</p>
            <div class="kg-toggle-card"><button class="kg-toggle-heading" type="button">Toggle</button></div>
            <p><em>[1]: Nota com <strong>ênfase</strong>.</em></p>
        `,
    });

    // Existing event listener on Koenig card survived initPostParser
    await page.click('.kg-toggle-heading');
    expect(await page.evaluate(() => window.__toggleClicks)).toBe(1);

    // Code, link, and attribute were NOT touched
    await expect(page.locator('code')).toHaveText('array[1]');
    await expect(page.locator('.gh-content > p > a')).toHaveText('[1]');
    await expect(page.locator('.gh-content > p').first()).toHaveAttribute('data-x', '[1]');

    // Two citations produced unique IDs ref-1 and ref-1-2
    const ids = await page.locator('sup.footnote-ref a').evaluateAll((els) => els.map((e) => e.id));
    expect(ids).toEqual(['ref-1', 'ref-1-2']);

    // Inline-formatted [1]: prefix was stripped cleanly; real <h2>Notas</h2> rendered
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
    const html = `<!DOCTYPE html>
<html lang="pt-BR" data-header="reading" data-theme="light">
<head><meta charset="utf-8" /></head>
<body class="post-template">
<div class="site-wrapper">
  <header class="hd" id="site-header"><div class="hd__row"></div><nav class="hd__sections"></nav></header>
  <main id="swup" tabindex="-1">
    <article class="article" data-translation>
      <header class="article-header">
        <h1 class="article-title">Tradução SSR</h1>
        <p class="byline">Por Autor</p>
        <p class="article-source">Publicado originalmente em Revista X.</p>
      </header>
      <div class="article-content gh-content">
        <p>Corpo do artigo traduzido.</p>
        <hr>
        <p>Nota editorial preservada.</p>
      </div>
    </article>
  </main>
</div>
</body></html>`;
    await page.route('https://cisma.test/**', (route) => route.fulfill({ contentType: 'text/html', body: html }));
    await page.goto('https://cisma.test/post/');
    await page.addStyleTag({ path: CSS });
    await page.addScriptTag({ path: JS });

    await expect(page.locator('.article-header .article-source')).toHaveCount(1);
    await expect(page.locator('.article-header .article-source')).toHaveText('Publicado originalmente em Revista X.');
    await expect(page.locator('.gh-content')).toContainText('Nota editorial preservada.');
});

test('tables stay display: table, are wrapped once in an accessible scroll region, and pre blocks are focusable', async ({ page }) => {
    await renderPost(page, {
        bodyHtml: `
            <table><thead><tr><th>Coluna A</th><th>Coluna B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>
            <pre><code>const x = 1;</code></pre>
        `,
    });

    // Run a second time both with and without data-cisma-parsed to verify wrapTables idempotency
    await page.addScriptTag({ path: JS });
    await page.evaluate(() => { delete document.querySelector('.gh-content').dataset.cismaParsed; });
    await page.addScriptTag({ path: JS });

    const wrappers = page.locator('.gh-content .table-scroll');
    await expect(wrappers).toHaveCount(1);
    await expect(wrappers).toHaveAttribute('tabindex', '0');
    await expect(wrappers).toHaveAttribute('role', 'region');
    const label = await wrappers.getAttribute('aria-label');
    expect(label && label.trim().length).toBeGreaterThan(0);

    const tableDisplay = await page.locator('.article-content table').evaluate((el) => getComputedStyle(el).display);
    expect(tableDisplay).toBe('table');
    const wrapperOverflow = await wrappers.evaluate((el) => getComputedStyle(el).overflowX);
    expect(wrapperOverflow).toBe('auto');
    await expect(page.locator('.article-content pre')).toHaveAttribute('tabindex', '0');
});

test('localizes footnote heading, ref/backref labels, and table region by html[lang]', async ({ page }) => {
    const bodyHtml = `
        <p>Sample citation[1].</p>
        <table><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>
        <p>[1]: Footnote body.</p>
    `;

    await renderPost(page, { lang: 'en', bodyHtml });
    await expect(page.locator('.footnotes h2.footnotes__title')).toHaveText('Notes');
    await expect(page.locator('sup.footnote-ref a')).toHaveAttribute('aria-label', 'Note 1');
    await expect(page.locator('.footnote-backref')).toHaveAttribute('aria-label', 'Back to note 1 in text');
    await expect(page.locator('.table-scroll')).toHaveAttribute('aria-label', 'Table');

    await renderPost(page, { lang: 'pt-BR', bodyHtml });
    await expect(page.locator('.footnotes h2.footnotes__title')).toHaveText('Notas');
    await expect(page.locator('sup.footnote-ref a')).toHaveAttribute('aria-label', 'Nota 1');
    await expect(page.locator('.footnote-backref')).toHaveAttribute('aria-label', 'Voltar à nota 1 no texto');
    await expect(page.locator('.table-scroll')).toHaveAttribute('aria-label', 'Tabela');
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

test('initFootnotesUI is idempotent across repeated calls and closeFootnotePopover closes cleanly', async ({ page }) => {
    const html = `<!DOCTYPE html>
<html lang="pt-BR" data-header="reading" data-theme="light">
<head><meta charset="utf-8" /></head>
<body class="post-template">
<div class="site-wrapper">
  <header class="hd" id="site-header"><div class="hd__row"></div><nav class="hd__sections"></nav></header>
  <main id="swup" tabindex="-1">
    <article class="article">
      <div class="article-content gh-content">
        <p>Parágrafo com referência[1].</p>
        <p>[1]: Definição da nota.</p>
      </div>
    </article>
  </main>
</div>
</body></html>`;
    await page.route('https://cisma.test/**', (route) => {
        const pathname = new URL(route.request().url()).pathname;
        if (pathname.startsWith('/modules/')) {
            const file = path.join(MODULES_DIR, path.basename(pathname));
            return route.fulfill({ contentType: 'application/javascript', body: readFileSync(file, 'utf8') });
        }
        return route.fulfill({ contentType: 'text/html', body: html });
    });
    await page.goto('https://cisma.test/post/');
    await page.addStyleTag({ path: CSS });

    await page.evaluate(async () => {
        const { initPostParser } = await import('/modules/post-parser.js');
        const { initFootnotesUI, closeFootnotePopover } = await import('/modules/footnotes-ui.js');
        initPostParser(document);
        initFootnotesUI(document);
        initFootnotesUI(document);
        delete document.querySelector('.gh-content').dataset.cismaFootnotesUi;
        initFootnotesUI(document);
        window.__closeFootnotePopover = closeFootnotePopover;
    });

    await expect(page.locator('[data-footnote-popover]')).toHaveCount(1);
    const ref = page.locator('sup.footnote-ref a').first();
    await ref.click();
    await expect(page.locator('[data-footnote-popover]')).toBeVisible();
    await expect(ref).toHaveAttribute('aria-expanded', 'true');

    // Second click on same ref toggles cleanly (proves no duplicate click handlers)
    await ref.click();
    await expect(page.locator('[data-footnote-popover]')).toBeHidden();
    await expect(ref).toHaveAttribute('aria-expanded', 'false');

    // Re-open then simulate Swup visit:start cleanup
    await ref.click();
    await expect(page.locator('[data-footnote-popover]')).toBeVisible();
    await page.evaluate(() => window.__closeFootnotePopover());
    await expect(page.locator('[data-footnote-popover]')).toBeHidden();
    await expect(ref).toHaveAttribute('aria-expanded', 'false');
});

test('wide viewports (1440x900) render zero sidenotes while keeping popover and bottom footnotes active', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await renderPost(page, {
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
