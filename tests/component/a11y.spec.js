// Automated WCAG 2.2 AA scans (axe-core) for synthetic component states in Light and Dark themes.
import { test, expect } from './fixtures.js';
import {
    renderPartial,
    renderNewsletterBox,
    renderErrorHtml,
    renderCiteBlock,
    renderGhostTemplate,
    waitForSettled,
    mountSyntheticPage,
} from './render.js';

const LOGO_HTML = renderPartial('site/logo.hbs', { vars: { '@site.title': 'Cisma' } });
const MENU_ICON = renderPartial('icons/menu.hbs');
const CLOSE_ICON = renderPartial('icons/close.hbs');
const SEARCH_ICON = renderPartial('icons/search.hbs');
const ACCOUNT_ICON = renderPartial('icons/account.hbs');
const THEME_CHOICE = renderPartial('site/theme-choice.hbs');

const FULL_HEADER = `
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
    <a class="hd__logo" href="/" aria-label="Cisma, página inicial" translate="no">${LOGO_HTML}</a>
    <div class="hd__meta"><span class="hd__tagline">Revista crítica</span><time class="hd__date"></time></div>
    <nav class="hd__sections" aria-label="Editorias">
      <a href="/categoria/brasil/">Brasil</a>
      <a href="/categoria/mundo/" aria-current="page">Mundo</a>
    </nav>
  </header>`;

const FULL_DRAWER = `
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
      <div class="drawer__theme">${THEME_CHOICE}</div>
    </div>
  </div>`;

const loadPost = (page, { theme, bodyClass = 'post-template', url = 'https://cisma.test/post/' }) => {
    const newsletter = renderNewsletterBox();
    return mountSyntheticPage(page, {
        url,
        theme,
        bodyClass,
        headerHtml: FULL_HEADER,
        drawerHtml: FULL_DRAWER,
        withProgress: true,
        withDrawer: true,
        withReadingTools: true,
        withFooter: true,
        withAnnouncer: true,
        settle: true,
        articleHeaderHtml: `
          <a class="article-section" href="/categoria/mundo/">Mundo</a>
          <h1 class="article-title">Ensaio de acessibilidade</h1>
          <p class="byline">Por Maria Silva · 12 de dezembro de 2026 · 5 min de leitura</p>
          ${renderGhostTemplate('partials/post/provenance.hbs', {
        data: {
            tags: [{
                name: '#fonte-jacobin',
                visibility: 'internal',
                description: 'Jacobin | A Very Long Title About Global Political Economy | https://jacobin.com/2026/01/very-long-unbroken-segment-for-mobile-overflow-check | 2026-01-15 | Republished with permission.',
            }],
        },
    })}`,
        bodyHtml: `
          <p>Parágrafo com nota de rodapé[1][2] e <a href="/referencia/">link no texto</a> e <a href="https://example.org/abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz">https://example.org/abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz</a>.</p>
          <p>Código inline: <code>supercalifragilisticexpialidocious_long_identifier_token</code>.</p>
          <div class="kg-card kg-signup-card kg-style-accent"><p>Leia mais na <a href="/sobre/">página sobre</a>.</p></div>
          <div class="kg-card kg-header-card kg-style-accent"><p>Saiba mais no <a href="/arquivo/">arquivo</a>.</p></div>
          <table>
            <thead><tr><th scope="col">Item</th><th scope="col">Valor</th></tr></thead>
            <tbody><tr><td>A</td><td>1</td></tr><tr><td>B</td><td>2</td></tr></tbody>
          </table>
          <pre><code>const tema = 'cisma';</code></pre>
          <blockquote><p>Uma citação destacada com contraste legível.</p></blockquote>
          <p>[1]: Nota explicativa sobre o argumento apresentado.</p>
          <p>[2]: Segunda nota consecutiva.</p>`,
        articleFooterHtml: `
          <footer class="article-footer" data-article-url="https://cisma.test/post/">
            <nav class="article-tags" aria-label="Assuntos do texto">
              <ul><li><a href="/categoria/traducoes/">Traduções</a></li><li><a href="/categoria/palestina/">Palestina</a></li></ul>
            </nav>
            ${renderCiteBlock({ title: 'Ensaio de acessibilidade', authors: 'Maria Silva', date: '2026-12-12', url: 'https://cisma.test/post/' })}
          </footer>`,
        afterArticleHtml: `<section class="article-signup" aria-label="Inscrição por e-mail">${newsletter}</section>`,
        footerHtml: `
          ${newsletter}
          <div class="site-footer__main">
            <div class="site-footer__brand">
              <a class="footer-logo" href="/" aria-label="Cisma, página inicial" translate="no">${LOGO_HTML}</a>
            </div>
            <nav class="site-footer__nav" aria-label="Editorias (rodapé)">
              <h2 class="site-footer__heading">Editorias</h2>
              <a href="/categoria/brasil/">Brasil</a>
              <a href="/categoria/mundo/" aria-current="page">Mundo</a>
            </nav>
            <nav class="site-footer__nav" aria-label="Institucional (rodapé)">
              <h2 class="site-footer__heading">O Cisma</h2>
              <a href="/sobre/">Sobre</a>
              <a class="site-footer__rss" href="/rss/">RSS</a>
            </nav>
          </div>
          <p class="site-footer__legal">&copy; 2026 Cisma</p>`,
    });
};

for (const theme of ['light', 'dark']) {
    test.describe(`WCAG 2.2 AA synthetic (${theme})`, () => {
        test('post with table, footnotes, and newsletter box has zero violations', async ({ page, makeAxeBuilder }) => {
            await loadPost(page, { theme });
            await expect(page.locator('.article-provenance')).toBeVisible();
            expect((await makeAxeBuilder().analyze()).violations).toEqual([]);
        });

        test('article-provenance and prose URLs have zero horizontal overflow at 320px', async ({ page }) => {
            await loadPost(page, { theme });
            await page.setViewportSize({ width: 320, height: 640 });
            await waitForSettled(page);
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(overflow).toBeLessThanOrEqual(0);
        });

        test('accent Koenig card links inherit readable foreground color without overriding .kg-header-card-button', async ({ page }) => {
            await loadPost(page, { theme });
            await page.evaluate(() => {
                // Simulate Ghost cards.min.css button styling at (0, 1, 0) specificity.
                const style = document.createElement('style');
                style.textContent = '.kg-header-card-button { background: #fff; color: #15171a; }';
                document.head.append(style);
                const btn = document.createElement('a');
                btn.className = 'kg-header-card-button';
                btn.href = '/assinar/';
                btn.textContent = 'Assinar';
                document.querySelector('.kg-header-card.kg-style-accent').append(btn);
            });
            const result = await page.evaluate(() => {
                const cards = ['.kg-signup-card.kg-style-accent', '.kg-header-card.kg-style-accent'].map((sel) => {
                    const card = document.querySelector(sel);
                    const link = card.querySelector('a:not(.kg-header-card-button)');
                    const cardCs = getComputedStyle(card);
                    const linkCs = getComputedStyle(link);
                    return { sel, cardColor: cardCs.color, cardBg: cardCs.backgroundColor, linkColor: linkCs.color };
                });
                const btnCs = getComputedStyle(document.querySelector('.kg-header-card-button'));
                return { cards, btnColor: btnCs.color, btnBg: btnCs.backgroundColor };
            });
            for (const c of result.cards) {
                expect(c.linkColor, `${c.sel} (${theme})`).toBe(c.cardColor);
                expect(c.linkColor, `${c.sel} (${theme})`).not.toBe(c.cardBg);
            }
            expect(result.btnColor, `button keeps cards.min.css color (${theme})`).toBe('rgb(21, 23, 26)');
            expect(result.btnColor, `button stays readable on light bg (${theme})`).not.toBe(result.btnBg);
        });

        test('active navigation links and theme button expose non-color underlines (SC 1.4.1)', async ({ page }) => {
            await loadPost(page, { theme, url: 'https://cisma.test/categoria/mundo/' });
            await page.getByRole('button', { name: 'Ajustes de leitura' }).click();
            await waitForSettled(page);
            const decorations = await page.evaluate(() => ({
                headerActive: getComputedStyle(document.querySelector('.hd__sections a[aria-current="page"]')).textDecorationLine,
                drawerActive: getComputedStyle(document.querySelector('.drawer__nav a[aria-current="page"]')).textDecorationLine,
                footerActive: getComputedStyle(document.querySelector('.site-footer__nav a[aria-current="page"]')).textDecorationLine,
                themeActive: getComputedStyle(document.querySelector('.reading-tools__theme-btn[aria-pressed="true"]')).textDecorationLine,
            }));
            expect(decorations).toEqual({
                headerActive: 'underline',
                drawerActive: 'underline',
                footerActive: 'underline',
                themeActive: 'underline',
            });
        });

        test('forced-colors cues stay visible for progress bar, header borders, skip link, active choice, and submit button', async ({ page }) => {
            await loadPost(page, { theme });
            await page.emulateMedia({ forcedColors: 'active' });
            const cues = await page.evaluate(() => {
                const progress = getComputedStyle(document.querySelector('.reading-progress'));
                const sections = getComputedStyle(document.querySelector('.hd__sections'));
                const skip = getComputedStyle(document.querySelector('.skip-link'));
                const choice = getComputedStyle(document.querySelector('.choice[aria-pressed="true"]'));
                const submit = getComputedStyle(document.querySelector('.newsletter-form button'));
                return {
                    progressAdjust: progress.forcedColorAdjust,
                    sectionsBorderTop: parseFloat(sections.borderTopWidth),
                    sectionsBorderBottom: parseFloat(sections.borderBottomWidth),
                    skipBorderWidth: parseFloat(skip.borderTopWidth),
                    choiceAdjust: choice.forcedColorAdjust,
                    submitBorderWidth: parseFloat(submit.borderTopWidth),
                };
            });
            expect(cues.progressAdjust).toBe('none');
            expect(cues.sectionsBorderTop).toBeGreaterThanOrEqual(1);
            expect(cues.sectionsBorderBottom).toBeGreaterThanOrEqual(1);
            expect(cues.skipBorderWidth).toBeGreaterThanOrEqual(1);
            expect(cues.choiceAdjust).toBe('none');
            expect(cues.submitBorderWidth).toBeGreaterThanOrEqual(1);
        });

        test('dual visible newsletter boxes have zero violations and unique IDs', async ({ page, makeAxeBuilder }) => {
            await loadPost(page, { theme, bodyClass: 'tag-template' });
            await expect(page.locator('.newsletter-box')).toHaveCount(2);
            expect((await makeAxeBuilder().analyze()).violations).toEqual([]);
        });

        test('open Reading Panel has zero violations', async ({ page, makeAxeBuilder }) => {
            await loadPost(page, { theme });
            await page.getByRole('button', { name: 'Ajustes de leitura' }).click();
            await expect(page.getByRole('dialog', { name: 'Leitura' })).toBeVisible();
            await waitForSettled(page);
            expect((await makeAxeBuilder().analyze()).violations).toEqual([]);
        });

        test('open Drawer has zero violations', async ({ page, makeAxeBuilder }) => {
            await loadPost(page, { theme });
            await page.getByRole('button', { name: 'Menu', exact: true }).click();
            await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible();
            await waitForSettled(page);
            expect((await makeAxeBuilder().analyze()).violations).toEqual([]);
        });

        test('open footnote popover has zero violations', async ({ page, makeAxeBuilder }) => {
            await loadPost(page, { theme });
            await page.locator('sup.footnote-ref a').first().click();
            await expect(page.locator('[data-footnote-popover]')).toBeVisible();
            await waitForSettled(page);
            expect((await makeAxeBuilder().analyze()).violations).toEqual([]);
        });

        test('standalone error.hbs has zero violations', async ({ page, makeAxeBuilder }) => {
            const initialTheme = theme === 'dark' ? 'Dark' : 'Light';
            await mountSyntheticPage(page, {
                url: 'https://cisma.test/500/',
                routeHtml: renderErrorHtml({ initialTheme, statusCode: 500, siteUrl: 'http://localhost:2368' }),
                settle: true,
            });
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            expect((await makeAxeBuilder().analyze()).violations).toEqual([]);
        });
    });
}
