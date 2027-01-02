// Deterministic visual regression suite across core templates, viewports, themes, and brand marks (24 baselines).
import { test, expect } from '@playwright/test';
import { buildVisualPages, buildFallbackBrandPage, mountVisualPage } from './fixtures.js';

const PAGES = buildVisualPages();
const FALLBACK_POST = buildFallbackBrandPage();

const DESKTOP = { width: 1280, height: 800 };
const MOBILE = { width: 390, height: 844 };

const DESKTOP_VIEWS = ['home', 'post', 'page', 'tag', 'author', 'archive', 'error-404', 'error'];
const MOBILE_VIEWS = ['home', 'post', 'tag', 'error-404'];

async function captureEndMark(page) {
    const endMark = page.locator('.article-content .end-mark');
    await endMark.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const box = await endMark.boundingBox();
    if (!box) throw new Error('Expected .end-mark bounding box');
    const vp = page.viewportSize();
    const padX = 24;
    const padY = 18;
    const x = Math.max(0, Math.floor(box.x - padX));
    const y = Math.max(0, Math.floor(box.y - padY));
    const width = Math.min(vp.width - x, Math.ceil(box.width + padX * 2));
    const height = Math.min(vp.height - y, Math.ceil(box.height + padY * 2));
    return page.screenshot({ clip: { x, y, width, height }, animations: 'disabled' });
}

async function captureBrandStrip(page, theme) {
    const headerBuf = await page.locator('#site-header .hd__logo').screenshot({ animations: 'disabled' });
    const endMarkBuf = await captureEndMark(page);
    const footerBuf = await page.locator('.site-footer .footer-logo').screenshot({ animations: 'disabled' });

    const bg = theme === 'dark' ? '#171311' : '#faf6f1';
    const rule = theme === 'dark' ? '#3b322c' : '#d9cfc2';

    const base64 = await page.evaluate(async ({ parts, bgColor, ruleColor }) => {
        const bitmaps = await Promise.all(parts.map(async (b64) => {
            const bin = atob(b64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            return createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        }));

        const pad = 16;
        const gap = 16;
        const width = Math.max(...bitmaps.map((b) => b.width)) + pad * 2;
        const height = bitmaps.reduce((sum, b) => sum + b.height, 0) + pad * 2 + gap * (bitmaps.length - 1);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, width, height);

        let y = pad;
        for (let i = 0; i < bitmaps.length; i++) {
            const bmp = bitmaps[i];
            ctx.drawImage(bmp, pad, y);
            y += bmp.height;
            if (i < bitmaps.length - 1) {
                ctx.fillStyle = ruleColor;
                ctx.fillRect(pad, y + Math.floor(gap / 2), width - pad * 2, 1);
                y += gap;
            }
            bmp.close();
        }
        return canvas.toDataURL('image/png').split(',')[1];
    }, {
        parts: [headerBuf.toString('base64'), endMarkBuf.toString('base64'), footerBuf.toString('base64')],
        bgColor: bg,
        ruleColor: rule,
    });

    return Buffer.from(base64, 'base64');
}

for (const view of DESKTOP_VIEWS) {
    for (const theme of ['light', 'dark']) {
        test(`desktop ${view} (${theme})`, async ({ page }) => {
            await mountVisualPage(page, { ...PAGES[view], theme, viewport: DESKTOP });
            await expect(page).toHaveScreenshot(`desktop-${view}-${theme}.png`, { fullPage: true });
        });
    }
}

for (const view of MOBILE_VIEWS) {
    test(`mobile ${view} (light)`, async ({ page }) => {
        await mountVisualPage(page, { ...PAGES[view], theme: 'light', viewport: MOBILE });
        await expect(page).toHaveScreenshot(`mobile-${view}-light.png`, { fullPage: true });
    });
}

for (const theme of ['light', 'dark']) {
    test(`brand close-up overlay (${theme})`, async ({ page }) => {
        await mountVisualPage(page, { ...PAGES.post, theme, viewport: DESKTOP });
        const strip = await captureBrandStrip(page, theme);
        expect(strip).toMatchSnapshot(`brand-post-${theme}.png`, { maxDiffPixelRatio: 0 });
    });
}

for (const theme of ['light', 'dark']) {
    test(`brand close-up fallback (${theme})`, async ({ page }) => {
        await mountVisualPage(page, { ...FALLBACK_POST, theme, viewport: DESKTOP });
        const strip = await captureBrandStrip(page, theme);
        // U+2217 (∗) falls outside the self-hosted Latin subset and uses the host OS serif fallback (~49 px delta across Linux distros)
        expect(strip).toMatchSnapshot(`brand-fallback-${theme}.png`, { maxDiffPixels: 64 });
    });
}
