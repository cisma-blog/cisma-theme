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
export function shouldIgnoreVisit(url, { el, origin } = {}) {
    if (el?.closest?.('[data-no-swup]')) return true;
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.startsWith('\\\\')) return true;
    if (trimmed.includes('#')) return true;

    const rawOrigin = origin ?? (typeof window !== 'undefined' ? window.location?.origin : undefined);
    const hasOrigin = typeof rawOrigin === 'string' && rawOrigin !== '' && rawOrigin !== 'null';
    if (!hasOrigin && /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed)) return true;

    const baseOrigin = hasOrigin ? rawOrigin : 'https://relative.invalid';
    let parsed;
    try {
        parsed = new URL(trimmed, baseOrigin);
    } catch {
        return true;
    }
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.origin !== baseOrigin) return true;

    let decodedPath;
    try {
        decodedPath = decodeURIComponent(parsed.pathname);
    } catch {
        return true;
    }

    return decodedPath.startsWith('//')
        || decodedPath.startsWith('/\\')
        || decodedPath.startsWith('\\\\')
        || /^\/(portal|ghost)(\/|$)/i.test(decodedPath)
        || /\/rss\/?$/i.test(decodedPath)
        || /^\/content\/(files|images|media)\//i.test(decodedPath)
        || /\.(rss|xml|json|zip|pdf|svg|png|jpe?g|webp|gif|mp3|mp4|csv|docx?|epub)$/i.test(decodedPath);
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
        const hasSrc = old.hasAttribute('src');
        if (hasSrc) {
            const rawSrc = old.getAttribute('src')?.trim() || '';
            if (!rawSrc) continue;
            try {
                const u = new URL(rawSrc, window.location.href);
                if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.origin !== window.location.origin) continue;
            } catch {
                continue;
            }
        }
        const s = document.createElement('script');
        for (const { name, value } of old.attributes) s.setAttribute(name, value);
        if (hasSrc && !old.hasAttribute('async')) {
            s.async = false;
            const done = new Promise((resolve) => {
                s.addEventListener('load', resolve, { once: true });
                s.addEventListener('error', resolve, { once: true });
            });
            old.replaceWith(s);
            await done;
        } else if (hasSrc) {
            old.replaceWith(s);
        } else {
            s.textContent = old.textContent;
            old.replaceWith(s);
        }
    }
}

// Ghost's cards.min.js binds only on initial load; re-append a same-origin copy once per swap for interactive cards
function reinitGhostCards(container) {
    if (reinitInFlight || !container.querySelector(CARD_JS_SELECTOR)) return;
    const candidates = document.querySelectorAll('script[src*="/public/cards.min.js"]:not([data-cisma-reinit])');
    let src = null;
    for (const current of candidates) {
        const rawSrc = current.getAttribute('src')?.trim() || '';
        if (!rawSrc) continue;
        try {
            const u = new URL(rawSrc, window.location.href);
            if (u.origin === window.location.origin && u.pathname === '/public/cards.min.js') {
                src = u.href;
                break;
            }
        } catch {
            /* ignore malformed src */
        }
    }
    if (!src) return;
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
