// Layer 2 synthetic component tests: Koenig dark mode contrast, members-forms PII guard,
// reading progress bar, Drawer scroll-lock, and 320px Reading Panel containment.
import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CSS = path.join(ROOT, 'theme/assets/built/screen.css');
const JS = path.join(ROOT, 'theme/assets/built/main.js');
const PREFS = path.join(ROOT, 'theme/assets/built/prefs.js');

async function loadSyntheticPage(page, { theme = 'light', bodyHtml = '', viewport = { width: 1280, height: 800 } } = {}) {
    await page.setViewportSize(viewport);
    const html = `<!DOCTYPE html>
<html lang="pt-BR" data-header="reading" data-theme-default="${theme}">
<head><meta charset="utf-8" /></head>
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
    </article>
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
  <footer class="site-footer"></footer>
  <div class="reading-tools">
    <button class="reading-tools__toggle" id="reading-toggle" type="button" aria-expanded="false" aria-controls="reading-panel">Aa</button>
    <div class="reading-tools__panel" id="reading-panel" role="dialog" aria-labelledby="reading-title" hidden>
      <p class="reading-tools__title" id="reading-title">Leitura</p>
      <button type="button" data-step="scale" data-dir="1">+</button>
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
