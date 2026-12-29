/**
 * Swup soft navigation controller.
 *
 * - SwupHeadPlugin: syncs <head> (title, meta, canonical, JSON-LD, stylesheets)
 * - SwupBodyClassPlugin: keeps {{body_class}} synced (post-template, tag-template, etc.)
 * - htmlAttributesPlugin: syncs allowlisted <html> server attributes (data-header) without
 *   touching client-owned state (data-theme, style, class)
 * - Deploy bust: if incoming built/screen.css ?v= differs from loaded version, aborts Swup and reloads.
 */
import Swup from 'swup';
import SwupHeadPlugin from '@swup/head-plugin';
import SwupBodyClassPlugin from '@swup/body-class-plugin';

const CARD_JS_SELECTOR = '.kg-toggle-card, .kg-audio-card, .kg-video-card, .kg-gallery-card';
// Non-JS script types (e.g. application/ld+json) are data blocks and must not be re-executed on swap
const JS_MIME = /^(text\/javascript|module|application\/javascript)$/i;

let reinitInFlight = false;

/** Sync allowlisted attributes from incomingDoc's <html> onto targetDoc's <html>. */
export function syncHtmlAttributes(targetDoc, incomingDoc, attrs = ['data-header']) {
    const target = targetDoc?.documentElement;
    const incoming = incomingDoc?.documentElement;
    if (!target || !incoming) return;
    for (const name of attrs) {
        if (incoming.hasAttribute(name)) target.setAttribute(name, incoming.getAttribute(name));
        else target.removeAttribute(name);
    }
}

function htmlAttributesPlugin(attrs = ['data-header']) {
    let unregister = null;
    return {
        name: 'HtmlAttributesPlugin',
        isSwupPlugin: true,
        mount() {
            unregister = this.swup.hooks.on('content:replace', (visit) => {
                if (visit.to.document) syncHtmlAttributes(document, visit.to.document, attrs);
            });
        },
        unmount() {
            unregister?.();
            unregister = null;
        },
    };
}

/** Extract the ?v= cache-busting query param from a stylesheet href, or null if absent/invalid. */
export function extractAssetVersion(href, baseUrl = 'https://localhost/') {
    if (typeof href !== 'string' || !href) return null;
    try {
        return new URL(href, baseUrl).searchParams.get('v');
    } catch {
        return null;
    }
}

/** Return true when Swup should bypass soft navigation for opt-outs, Ghost/Portal routes, RSS, media, or downloads. */
export function shouldIgnoreVisit(url, { el } = {}) {
    if (el?.closest?.('[data-no-swup]')) return true;
    if (typeof url !== 'string') return false;
    return url.startsWith('//')
        || url.includes('#')
        || /^\/(portal|ghost)(\/|$)/i.test(url)
        || /\/rss\/?(\?|$)/i.test(url)
        || /^\/content\/(files|images|media)\//i.test(url)
        || /\.(rss|xml|json|zip|pdf|svg|png|jpe?g|webp|gif|mp3|mp4|csv|docx?|epub)(\?|#|$)/i.test(url);
}

/** Report a Swup soft navigation page view to first-party GoatCounter when present. */
export function trackPageView(win = window) {
    const gc = win?.goatcounter;
    if (typeof gc?.count !== 'function') return false;
    const loc = win.location;
    gc.count({ path: `${loc?.pathname ?? ''}${loc?.search ?? ''}` });
    return true;
}

/** Theme asset version (?v= on built/screen.css) from a parsed document. */
function assetVersion(doc) {
    const link = doc.querySelector('link[rel="stylesheet"][href*="/built/screen.css"]');
    return link ? extractAssetVersion(link.getAttribute('href'), window.location.href) : null;
}

// Recreate swapped-in scripts because DOM insertion skips execution; await classic external scripts in order
async function rerunScripts(container) {
    const scripts = [...container.querySelectorAll('script')];
    for (const old of scripts) {
        if (!old.isConnected) continue;
        const rawType = (old.getAttribute('type') || '').split(';')[0].trim();
        if (rawType && !JS_MIME.test(rawType)) continue; // JSON-LD etc.
        const s = document.createElement('script');
        for (const { name, value } of old.attributes) s.setAttribute(name, value);
        if (old.src && !old.hasAttribute('async')) {
            s.async = false;
            const done = new Promise((resolve) => {
                s.addEventListener('load', resolve, { once: true });
                s.addEventListener('error', resolve, { once: true });
            });
            old.replaceWith(s);
            await done;
        } else {
            s.textContent = old.textContent;
            old.replaceWith(s);
        }
    }
}

// Ghost's cards.min.js binds only on initial load; re-append a same-origin copy once per swap for interactive cards
function reinitGhostCards(container) {
    if (reinitInFlight || !container.querySelector(CARD_JS_SELECTOR)) return;
    const current = document.querySelector('script[src*="/public/cards.min.js"]:not([data-cisma-reinit])');
    if (!current) return;
    let src;
    try {
        const u = new URL(current.src, window.location.origin);
        if (u.origin !== window.location.origin) return;
        src = u.href;
    } catch {
        return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.dataset.cismaReinit = '';
    reinitInFlight = true;
    const finish = () => { reinitInFlight = false; };
    s.addEventListener('load', finish, { once: true });
    s.addEventListener('error', finish, { once: true });
    document.querySelectorAll('script[data-cisma-reinit]').forEach((el) => el.remove());
    document.body.appendChild(s);
}

export function initSwup({ onVisitStart, onContentReplace } = {}) {
    const loadedVersion = assetVersion(document);

    const swup = new Swup({
        containers: ['#swup'],
        animationSelector: '[class*="transition-"]',
        // Bypass Swup for opt-outs, protocol-relative/hash URLs, Ghost/Portal routes, RSS, media, and file downloads
        ignoreVisit: shouldIgnoreVisit,
        plugins: [
            new SwupHeadPlugin({
                persistTags: 'link[rel=stylesheet], script[src], style[data-cisma-persist], meta[name="theme-color"]',
                awaitAssets: true,
            }),
            new SwupBodyClassPlugin(),
            htmlAttributesPlugin(['data-header']),
        ],
    });

    swup.hooks.on('visit:start', () => onVisitStart?.());

    // Theme updated on server since tab opened → perform full reload
    swup.hooks.on('page:load', (visit, { page, cache }) => {
        if (cache || !loadedVersion || !page?.html) return;
        const next = assetVersion(new DOMParser().parseFromString(page.html, 'text/html'));
        if (next && next !== loadedVersion) {
            try {
                const dest = new URL(visit.to.url + (visit.to.hash || ''), window.location.origin);
                if (dest.origin === window.location.origin) {
                    visit.abort();
                    window.location.replace(dest.href);
                }
            } catch { /* ignore malformed destination */ }
        }
    });

    swup.hooks.on('content:replace', (visit) => {
        if (visit.scroll.reset) window.scrollTo(0, 0);
        const container = document.getElementById('swup');
        if (container) {
            onContentReplace?.();
            rerunScripts(container);
            reinitGhostCards(container);
            container.focus({ preventScroll: true });
            const announcer = document.getElementById('route-announcer');
            if (announcer) {
                const label = container.querySelector('h1')?.textContent?.trim() || document.title;
                announcer.textContent = '';
                requestAnimationFrame(() => { announcer.textContent = label; });
            }
        }
    });

    // Count soft navigations only; initial load is counted by /count.js itself
    swup.hooks.on('page:view', () => trackPageView(window));

    return swup;
}
