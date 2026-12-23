// Layer 2 synthetic component tests for post-parser.js (DOM mXSS defense, listener preservation,
// duplicate citation IDs, loose lists, inline prefixes, and translation source credits with references).
import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CSS = path.join(ROOT, 'theme/assets/built/screen.css');
const JS = path.join(ROOT, 'theme/assets/built/main.js');

async function renderPost(page, { bodyHtml, translation = false, isPost = true }) {
    const html = `<!DOCTYPE html>
<html lang="pt-BR" data-header="reading" data-theme="light">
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
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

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
    expect(errors).toEqual([]);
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
