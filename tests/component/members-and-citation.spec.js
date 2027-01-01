// Layer 2 synthetic component tests: Ghost members signup proxy, security allowlists, and ABNT citation controls.
import { test, expect } from './fixtures.js';
import {
    JS,
    renderNewsletterBox,
    renderCiteBlock,
    mountSyntheticPage,
    loadSyntheticArticlePage,
} from './render.js';

/* --- Members forms and signup proxy --- */
test('members-forms blocks native submission, announces offline error with aria-invalid, and clears on input', async ({ page }) => {
    await loadSyntheticArticlePage(page, { bodyHtml: '<p>Conteúdo.</p>' });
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

test('members-forms restores footer proxyErr.textContent after a relayed error', async ({ page }) => {
    const boxHtml = renderNewsletterBox();
    await mountSyntheticPage(page, {
        viewport: { width: 1280, height: 800 },
        withFooter: true,
        mainHtml: '',
        footerHtml: boxHtml,
    });

    await page.evaluate(async (signupHtml) => {
        const swup = document.getElementById('swup');
        const section = document.createElement('section');
        section.className = 'article-signup';
        section.innerHTML = signupHtml;
        swup.append(section);
        await new Promise((r) => queueMicrotask(r));

        const proxy = document.querySelector('.site-footer form[data-members-form]');
        const source = document.querySelector('.article-signup form[data-members-form]');
        const proxyErr = proxy.querySelector('[data-members-error]');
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
    }, boxHtml);

    await expect.poll(() => page.evaluate(() => {
        const proxy = document.querySelector('.site-footer form[data-members-form]');
        const source = document.querySelector('.article-signup form[data-members-form]');
        return {
            proxyErrorText: proxy.querySelector('[data-members-error]').textContent,
            proxyHasErrorClass: proxy.classList.contains('error'),
            sourceErrorText: source.querySelector('[data-members-error]').textContent,
            sourceHasErrorClass: source.classList.contains('error'),
            hasRelayedAttr: source.hasAttribute('data-relayed'),
        };
    })).toEqual({
        proxyErrorText: 'Original footer error',
        proxyHasErrorClass: true,
        sourceErrorText: 'Relayed error from Portal',
        sourceHasErrorClass: true,
        hasRelayedAttr: false,
    });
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

/* --- ABNT citation control --- */
test('citation button copies ABNT string, updates mounted live region, and is idempotent across Swup re-init', async ({ page }) => {
    await loadSyntheticArticlePage(page, {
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

    // Re-execute main.js bundle to simulate Swup content:replace re-running initPage().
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
    await loadSyntheticArticlePage(page, {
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

test('citation button clears and re-sets status text via rAF on double-click', async ({ page }) => {
    await loadSyntheticArticlePage(page, {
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
