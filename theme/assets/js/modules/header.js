/**
 * Unified Header: scroll progress --p (0 = Masthead, 1 = Compact Bar), Masthead date,
 * and active Section / current page link marking.
 *
 * Header mode (html[data-header]) is owned authoritatively by SSR + Swup htmlAttributesPlugin.
 * Active section URL is read from the direct child #swup > [data-section-url].
 */

const NAV_LINKS = '.hd__sections a, .drawer__nav a, .site-footer__nav a';
let cachedLang = null;
let dateFormat = null;

// Cache formatter by html[lang] so refreshes reuse it while staying reactive to language changes
function getDateFormat() {
    const lang = document.documentElement.lang || 'pt-BR';
    if (!dateFormat || lang !== cachedLang) {
        cachedLang = lang;
        dateFormat = new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    }
    return dateFormat;
}

let started = false;
let row = null;
let sections = null;
let meta = null;
let travel = 0;
let queued = false;

/* --- Progress --- */
// Derive travel from live DOM geometry so responsive --mast-h/--bar-h changes stay exact
function measure() {
    if (document.documentElement.dataset.header !== 'masthead') {
        travel = 0;
        return;
    }
    travel = sections.offsetTop - row.offsetHeight;
}

function progress() {
    if (document.documentElement.dataset.header !== 'masthead' || travel <= 0) return 1;
    return Math.min(1, Math.max(0, window.scrollY / travel));
}

function update() {
    queued = false;
    if (document.documentElement.dataset.header !== 'masthead') {
        document.documentElement.style.removeProperty('--p');
        if (meta) meta.setAttribute('aria-hidden', 'true');
        return;
    }
    const p = progress();
    document.documentElement.style.setProperty('--p', p.toFixed(4));
    // Hide faded masthead meta from assistive tech once opacity hits 0
    if (meta) {
        if (p >= 0.4) meta.setAttribute('aria-hidden', 'true');
        else meta.removeAttribute('aria-hidden');
    }
}

function schedule() {
    if (queued || document.documentElement.dataset.header !== 'masthead') return;
    queued = true;
    requestAnimationFrame(update);
}

function onResize() {
    measure();
    schedule();
}

/* --- Active section & current link --- */
// Reject non-http/https, cross-origin, and hash URLs so external/Portal links are never marked current
function sameOriginPath(href, baseUrl) {
    if (typeof href !== 'string' || !href) return null;
    try {
        const base = new URL(baseUrl);
        if (base.protocol !== 'http:' && base.protocol !== 'https:') return null;
        const u = new URL(href, base);
        if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.origin !== base.origin || u.hash) return null;
        return u.pathname.replace(/\/?$/, '/');
    } catch {
        return null;
    }
}

/** Sync aria-current="page" and .is-section across Header, Drawer, and Footer navigation links. */
export function markActiveLinks(doc = document, currentUrl = window.location.href) {
    const here = sameOriginPath(currentUrl, currentUrl);
    const rawSectionUrl = doc.querySelector('#swup > [data-section-url]')?.getAttribute('data-section-url');
    const sectionPath = sameOriginPath(rawSectionUrl, currentUrl);
    const sectionNav = doc.querySelector('#site-header .hd__sections');
    let activeSectionLink = null;

    doc.querySelectorAll(NAV_LINKS).forEach((link) => {
        const path = sameOriginPath(link.getAttribute('href'), currentUrl);
        const isCurrent = Boolean(path && path === here);
        const isSection = Boolean(path && sectionPath && path === sectionPath);
        if (isCurrent) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
        link.classList.toggle('is-section', isSection);
        if ((isCurrent || isSection) && sectionNav?.contains(link)) activeSectionLink = link;
    });

    if (activeSectionLink && sectionNav && sectionNav.scrollWidth > sectionNav.clientWidth) {
        activeSectionLink.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
}

/* --- Date: written client-side because pages are cached --- */
function writeDate() {
    if (document.documentElement.dataset.header !== 'masthead') return;
    const el = document.querySelector('.hd__date');
    if (!el) return;
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    el.dateTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    el.textContent = getDateFormat().format(now);
}

/** Per-page update: Masthead date, scroll travel, --p, and active navigation links. */
export function refreshHeader() {
    if (!started) return;
    writeDate();
    measure();
    update();
    markActiveLinks();
}

export function initHeader() {
    if (started) return;
    row = document.querySelector('#site-header .hd__row');
    sections = document.querySelector('#site-header .hd__sections');
    meta = document.querySelector('#site-header .hd__meta');
    if (!row || !sections) return;
    started = true;
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) writeDate(); });
}
