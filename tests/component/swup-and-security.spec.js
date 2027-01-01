// Layer 2 synthetic component tests: Swup navigation hooks, script re-execution allowlists, and runtime security invariants.
import { test, expect } from './fixtures.js';
import { createHash } from 'node:crypto';
import { JS, mountSyntheticPage } from './render.js';

/* --- Analytics and Swup navigation --- */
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

    // Initial load must not call goatcounter.count (handled by /count.js itself).
    expect(await page.evaluate(() => window.__gcCalls)).toEqual([]);

    // Soft navigation with GoatCounter present.
    await page.click('#nav-next');
    await page.waitForURL('https://cisma.test/textos/');
    await expect(page.locator('#swup h1')).toHaveText('Todos os textos');
    await expect.poll(() => page.evaluate(() => window.__gcCalls)).toEqual([{ path: '/textos/' }]);

    // Soft navigation with GoatCounter absent must succeed cleanly without errors.
    await page.evaluate(() => { delete window.goatcounter; });
    await page.click('#nav-next');
    await page.waitForURL('https://cisma.test/post/');
    await expect(page.locator('#swup h1')).toHaveText('Artigo inicial');
});

/* --- Script rerun allowlist and timeout recovery --- */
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
            // Stall first reinit request (call #2 after initial <head> load) until recovery is verified.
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

    // First swap starts stalled reinit (#1).
    await page.click('#next');
    await expect(page.locator('#swup h1')).toHaveText('B');
    reinitCount = await page.evaluate(() => window.__reinitAppends);
    expect(reinitCount).toBe(1);

    // Second swap before 15s is blocked while reinitInFlight is true.
    await page.click('#next');
    await expect(page.locator('#swup h1')).toHaveText('C');
    expect(await page.evaluate(() => window.__reinitAppends)).toBe(1);

    // After 15s timeout recovery, next swap re-appends cards.min.js.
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

/* --- Prototype pollution and URL guards --- */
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
