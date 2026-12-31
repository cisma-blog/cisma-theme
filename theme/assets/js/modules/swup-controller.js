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

/* --- URL & document helpers --- */
const CARD_JS_SELECTOR = '.kg-toggle-card, .kg-audio-card, .kg-video-card, .kg-gallery-card';
// Non-JS script types (e.g. application/ld+json) are data blocks and must not be re-executed on swap
const JS_MIME = /^(text\/javascript|module|application\/javascript)$/i;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const SCRIPT_ATTR_ALLOWLIST = ['type', 'async', 'defer', 'crossorigin', 'integrity', 'referrerpolicy', 'nomodule'];
const CARD_ATTR_ALLOWLIST = ['integrity', 'crossorigin', 'referrerpolicy'];
const REINIT_TIMEOUT_MS = 15000;

let reinitInFlight = false;
let reinitTimer = 0;
let navGeneration = 0;

/** Parse and validate a same-origin http/https URL, rejecting control chars and protocol-relative forms. */
function parseSameOriginHttpUrl(raw, base) {
    if (typeof raw !== 'string' || !raw || CONTROL_CHARS.test(raw)) return null;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.startsWith('\\\\')) return null;
    try {
        const baseUrl = new URL(base);
        if (baseUrl.protocol !== 'http:' && baseUrl.protocol !== 'https:') return null;
        const parsed = new URL(trimmed, baseUrl);
        if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.origin !== baseUrl.origin) return null;
        return parsed;
    } catch {
        return null;
    }
}

/** Decode a URL pathname up to two passes, failing closed on malformed escapes or control characters. */
function decodePathSafely(pathname) {
    let decoded = pathname;
    for (let i = 0; i < 2; i++) {
        let next;
        try {
            next = decodeURIComponent(decoded);
        } catch {
            return null;
        }
        if (CONTROL_CHARS.test(next)) return null;
        if (next === decoded) break;
        decoded = next;
    }
    return decoded;
}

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
    if (typeof url !== 'string' || CONTROL_CHARS.test(url)) return true;
    const trimmed = url.trim();
    if (!trimmed) return true;
    if (trimmed.includes('#')) return true;

    const rawOrigin = origin ?? (typeof window !== 'undefined' ? window.location?.origin : undefined);
    const hasOrigin = typeof rawOrigin === 'string' && rawOrigin !== '' && rawOrigin !== 'null';
    if (!hasOrigin && /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed)) return true;

    const baseOrigin = hasOrigin ? rawOrigin : 'https://relative.invalid';
    const parsed = parseSameOriginHttpUrl(trimmed, baseOrigin);
    if (!parsed) return true;

    const decodedPath = decodePathSafely(parsed.pathname);
    if (decodedPath === null) return true;

    return decodedPath.startsWith('//')
        || decodedPath.startsWith('/\\')
        || decodedPath.startsWith('\\\\')
        || /^\/(portal|ghost|members|\.ghost|\.well-known|unsubscribe|r|p)(\/|$)/i.test(decodedPath)
        || /\/rss\/?$/i.test(decodedPath)
        || /^\/content\/(files|images|media)\//i.test(decodedPath)
        || /\.(rss|xml|json|zip|pdf|svg|png|jpe?g|webp|gif|mp3|mp4|csv|docx?|epub)$/i.test(decodedPath);
}

/** Report a Swup soft navigation page view to first-party GoatCounter, stripping sensitive query params. */
export function trackPageView(win = window) {
    const gc = win?.goatcounter;
    if (typeof gc?.count !== 'function') return false;
    const loc = win.location;
    const pathname = typeof loc?.pathname === 'string' ? loc.pathname : '';
    let suffix = '';
    if (typeof loc?.search === 'string' && loc.search) {
        const page = new URLSearchParams(loc.search).get('page');
        if (page && /^\d+$/.test(page)) suffix = `?page=${page}`;
    }
    gc.count({ path: `${pathname}${suffix}` });
    return true;
}

/** Theme asset version (?v= on same-origin built/screen.css) from a parsed document. */
function assetVersion(doc) {
    for (const link of doc.querySelectorAll('link[rel="stylesheet"][href]')) {
        const u = parseSameOriginHttpUrl(link.getAttribute('href'), window.location.href);
        if (u && u.pathname.endsWith('/assets/built/screen.css')) {
            return u.searchParams.get('v');
        }
    }
    return null;
}

/* --- Script re-execution & card reinit --- */
// Recreate swapped-in same-origin external scripts only (strict script-src 'self'); await classic scripts in order
async function rerunScripts(container, generation) {
    const scripts = [...container.querySelectorAll('script')];
    for (const old of scripts) {
        if (generation !== navGeneration) return;
        if (!old.isConnected || old.namespaceURI !== 'http://www.w3.org/1999/xhtml') continue;
        const rawType = (old.getAttribute('type') || '').split(';')[0].trim();
        if (rawType && !JS_MIME.test(rawType)) continue; // JSON-LD etc.
        if (!old.hasAttribute('src')) continue; // do not re-execute inline scripts

        const u = parseSameOriginHttpUrl(old.getAttribute('src'), window.location.href);
        if (!u) continue;
        const decodedPath = decodePathSafely(u.pathname);
        if (decodedPath === null || /^\/content\/(files|images|media)\//i.test(decodedPath)) continue;

        const s = document.createElement('script');
        for (const attr of SCRIPT_ATTR_ALLOWLIST) {
            if (old.hasAttribute(attr)) s.setAttribute(attr, old.getAttribute(attr));
        }
        if (old.nonce) s.nonce = old.nonce;
        s.src = u.href;

        if (!old.hasAttribute('async')) {
            s.async = false;
            const done = new Promise((resolve) => {
                s.addEventListener('load', resolve, { once: true });
                s.addEventListener('error', resolve, { once: true });
            });
            old.replaceWith(s);
            await done;
            if (generation !== navGeneration) return;
        } else {
            old.replaceWith(s);
        }
    }
}

// Ghost's cards.min.js binds only on initial load; re-append a same-origin copy once per swap for interactive cards
function reinitGhostCards(container) {
    if (reinitInFlight || !container.querySelector(CARD_JS_SELECTOR)) return;
    const candidates = document.querySelectorAll('script[src*="/public/cards.min.js"]:not([data-cisma-reinit])');
    let src = null;
    let sourceEl = null;
    for (const current of candidates) {
        const u = parseSameOriginHttpUrl(current.getAttribute('src'), window.location.href);
        if (u && u.pathname === '/public/cards.min.js') {
            src = u.href;
            sourceEl = current;
            break;
        }
    }
    if (!src || !sourceEl) return;
    const s = document.createElement('script');
    for (const attr of CARD_ATTR_ALLOWLIST) {
        if (sourceEl.hasAttribute(attr)) s.setAttribute(attr, sourceEl.getAttribute(attr));
    }
    if (sourceEl.nonce) s.nonce = sourceEl.nonce;
    s.src = src;
    s.dataset.cismaReinit = '';
    reinitInFlight = true;
    const finish = () => {
        if (reinitTimer) {
            clearTimeout(reinitTimer);
            reinitTimer = 0;
        }
        reinitInFlight = false;
    };
    reinitTimer = setTimeout(finish, REINIT_TIMEOUT_MS);
    s.addEventListener('load', finish, { once: true });
    s.addEventListener('error', finish, { once: true });
    document.querySelectorAll('script[data-cisma-reinit]').forEach((el) => el.remove());
    document.body.appendChild(s);
}

/* --- Swup initialization --- */
export function initSwup({ onVisitStart, onContentReplace } = {}) {
    const loadedVersion = assetVersion(document);
    let announceRaf = 0;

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

    swup.hooks.on('visit:start', () => {
        navGeneration++;
        document.getElementById('swup')?.setAttribute('aria-busy', 'true');
        onVisitStart?.();
    });

    swup.hooks.on('visit:end', () => {
        document.getElementById('swup')?.removeAttribute('aria-busy');
    });

    // Theme updated on server since tab opened → perform full reload
    swup.hooks.on('page:load', (visit, { page, cache }) => {
        if (cache || !loadedVersion || !page?.html) return;
        const next = assetVersion(new DOMParser().parseFromString(page.html, 'text/html'));
        if (next && next !== loadedVersion) {
            if (typeof visit?.to?.url !== 'string') return;
            const rawHash = typeof visit.to.hash === 'string' ? visit.to.hash : '';
            const dest = parseSameOriginHttpUrl(visit.to.url + rawHash, window.location.origin);
            if (dest) {
                visit.abort();
                window.location.replace(dest.href);
            }
        }
    });

    swup.hooks.on('content:replace', (visit) => {
        navGeneration++;
        if (visit.scroll.reset) window.scrollTo(0, 0);
        const container = document.getElementById('swup');
        if (container) {
            container.removeAttribute('aria-busy');
            onContentReplace?.();
            rerunScripts(container, navGeneration).catch((err) => console.warn('[cisma] swup scripts:', err));
            reinitGhostCards(container);
            container.focus({ preventScroll: true });
            const announcer = document.getElementById('route-announcer');
            if (announcer) {
                const label = container.querySelector('h1')?.textContent?.trim() || document.title;
                announcer.textContent = '';
                if (announceRaf) cancelAnimationFrame(announceRaf);
                announceRaf = requestAnimationFrame(() => {
                    announceRaf = 0;
                    announcer.textContent = label;
                });
            }
        }
    });

    // Count soft navigations only; initial load is counted by /count.js itself
    swup.hooks.on('page:view', () => trackPageView(window));

    return swup;
}
