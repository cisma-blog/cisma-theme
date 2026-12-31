// Shared synthetic renderer and asset fulfillment helpers for Layer 2 component tests.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Handlebars from 'handlebars';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const CSS = path.join(ROOT, 'theme/assets/built/screen.css');
export const JS = path.join(ROOT, 'theme/assets/built/main.js');
export const PREFS = path.join(ROOT, 'theme/assets/built/prefs.js');
export const MODULES_DIR = path.join(ROOT, 'theme/assets/js/modules');
export const ERROR_HBS = path.join(ROOT, 'theme/error.hbs');

const LOCALES = {
    'pt-BR': JSON.parse(readFileSync(path.join(ROOT, 'theme/locales/pt-BR.json'), 'utf8')),
    en: JSON.parse(readFileSync(path.join(ROOT, 'theme/locales/en.json'), 'utf8')),
};

const stripComments = (src) => src.replace(/\{\{!--[\s\S]*?--\}\}/g, '');

function translate(dict, key, params = {}) {
    let out = dict[key] ?? key;
    for (const [name, value] of Object.entries(params)) {
        out = out.replaceAll(`{${name}}`, String(value));
    }
    return out;
}

function parseHashArgs(raw, dict, vars) {
    const args = {};
    for (const match of raw.matchAll(/(\w+)=(?:\(t\s+"([^"]+)"\)|"([^"]*)"|([@\w.]+))/g)) {
        const [, name, tKey, literal, ref] = match;
        if (tKey !== undefined) args[name] = translate(dict, tKey);
        else if (literal !== undefined) args[name] = literal;
        else args[name] = vars[ref] ?? '';
    }
    return args;
}

function evalIfBlocks(src, vars) {
    let out = '';
    let i = 0;
    while (i < src.length) {
        const openMatch = src.slice(i).match(/\{\{#if\s+([@\w.]+)\}\}/);
        if (!openMatch) return out + src.slice(i);
        const start = i + openMatch.index;
        out += src.slice(i, start);
        const key = openMatch[1];
        const bodyStart = start + openMatch[0].length;
        let depth = 1;
        let cursor = bodyStart;
        let elseIndex = -1;
        let closeIndex = -1;
        while (depth > 0 && cursor < src.length) {
            const nextOpen = src.indexOf('{{#if ', cursor);
            const nextElse = src.indexOf('{{else}}', cursor);
            const nextClose = src.indexOf('{{/if}}', cursor);
            if (nextClose === -1) break;
            const candidates = [
                nextOpen !== -1 ? { type: 'open', idx: nextOpen } : null,
                depth === 1 && elseIndex === -1 && nextElse !== -1 ? { type: 'else', idx: nextElse } : null,
                { type: 'close', idx: nextClose },
            ].filter(Boolean).sort((a, b) => a.idx - b.idx);
            const hit = candidates[0];
            if (hit.type === 'open') {
                depth++;
                cursor = hit.idx + 6;
            } else if (hit.type === 'else') {
                elseIndex = hit.idx;
                cursor = hit.idx + 8;
            } else {
                depth--;
                if (depth === 0) closeIndex = hit.idx;
                cursor = hit.idx + 7;
            }
        }
        if (closeIndex === -1) return out + src.slice(start);
        const truthy = elseIndex !== -1 ? src.slice(bodyStart, elseIndex) : src.slice(bodyStart, closeIndex);
        const falsy = elseIndex !== -1 ? src.slice(elseIndex + 8, closeIndex) : '';
        out += evalIfBlocks(vars[key] ? truthy : falsy, vars);
        i = closeIndex + 7;
    }
    return out;
}

function evalTemplate(src, dict, vars, inlines) {
    let out = stripComments(src);
    out = out.replace(/\{\{#\*inline\s+"([^"]+)"\}\}([\s\S]*?)\{\{\/inline\}\}\s*/g, (_, name, body) => {
        inlines[name] = body;
        return '';
    });
    out = out.replace(/\{\{>\s*(?:"([^"]+)"|([\w-]+))([^}]*)\}\}/g, (_, fileRef, inlineRef, rawArgs) => {
        const args = parseHashArgs(rawArgs, dict, vars);
        if (fileRef) return renderPartial(`${fileRef}.hbs`, { dict, vars: { ...vars, ...args } });
        return evalTemplate(inlines[inlineRef] ?? '', dict, { ...vars, ...args }, inlines);
    });
    out = evalIfBlocks(out, vars);
    out = out.replace(/\{\{t\s+"([^"]+)"([^}]*)\}\}/g, (_, key, rawParams) => {
        return translate(dict, key, parseHashArgs(rawParams, dict, vars));
    });
    out = out.replace(/\{\{([@\w.]+)\}\}/g, (_, key) => (key in vars ? String(vars[key]) : ''));
    return out;
}

/** Render a theme partial from theme/partials/ with inline partials, simple #if, and locale lookup. */
export function renderPartial(rel, { lang = 'pt-BR', vars = {}, dict = LOCALES[lang] ?? LOCALES['pt-BR'] } = {}) {
    const src = readFileSync(path.join(ROOT, 'theme/partials', rel), 'utf8');
    return evalTemplate(src, dict, vars, {});
}

/** Render partials/site/newsletter-box.hbs using locale strings (optional Admin heading override). */
export function renderNewsletterBox({ lang = 'pt-BR', heading = null } = {}) {
    return renderPartial('site/newsletter-box.hbs', {
        lang,
        vars: heading ? { '@custom.signup_heading': heading } : {},
    });
}

/** Render standalone theme/error.hbs through the real site/theme-default.hbs mapping. */
export function renderErrorHtml({
    initialTheme = null,
    statusCode = 500,
    siteTitle = 'Cisma',
    siteLogo = null,
    siteUrl = 'https://cisma.test',
    lang = 'pt-BR',
} = {}) {
    const dict = LOCALES[lang] ?? LOCALES['pt-BR'];
    const resolvedTheme = initialTheme === 'Dark' ? 'dark' : initialTheme === 'System' ? 'system' : 'light';
    const rawThemeDefault = stripComments(readFileSync(path.join(ROOT, 'theme/partials/site/theme-default.hbs'), 'utf8')).trim();
    const isLoopback = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?:$|[:/])|^https?:\/\/\[::1\]/.test(siteUrl);
    const analyticsTag = isLoopback ? '' : `<script data-goatcounter="${siteUrl}/count" async src="/count.js"></script>`;
    const logoVars = { '@site.title': siteTitle, ...(siteLogo ? { '@site.logo': siteLogo } : {}) };
    const html = stripComments(readFileSync(ERROR_HBS, 'utf8'))
        .replace(/\{\{>\s*"site\/analytics"\}\}/g, analyticsTag)
        .replace(/\{\{>\s*"site\/theme-default"\}\}/g, rawThemeDefault)
        .replace(/\{\{~?#if @custom\.initial_theme\}\}[\s\S]*?\{\{\/if~?\}\}/g, resolvedTheme)
        .replace(/\{\{>\s*"site\/logo"\}\}/g, renderPartial('site/logo.hbs', { lang, vars: logoVars }))
        .replace(/\{\{asset\s+"([^"]+)"\}\}/g, (_, rel) => `/assets/${rel}`)
        .replace(/\{\{t\s+"([^"]+)"([^}]*)\}\}/g, (_, key, rawParams) => {
            const params = parseHashArgs(rawParams, dict, { '@site.title': siteTitle });
            return translate(dict, key, params);
        })
        .replace(/\{\{@site\.locale\}\}/g, lang)
        .replace(/\{\{@site\.title\}\}/g, siteTitle)
        .replace(/\{\{@site\.url\}\}/g, siteUrl)
        .replace(/\{\{statusCode\}\}/g, String(statusCode));
    return html;
}

/** Render an .article-cite block matching theme/post.hbs using locale labels. */
export function renderCiteBlock({
    title = 'Artigo',
    authors = 'Maria Silva',
    date = '2026-05-03',
    url = 'https://cisma.test/artigo/',
    site = 'Cisma',
    lang = 'pt-BR',
} = {}) {
    const dict = LOCALES[lang] ?? LOCALES['pt-BR'];
    return `<div class="article-cite"
        data-cite-title="${title}"
        data-cite-authors="${authors}"
        data-cite-date="${date}"
        data-cite-url="${url}"
        data-cite-site="${site}"
        data-cite-copied="${dict.Copied}"
        data-cite-error="${dict['Copy failed']}">
        <button class="article-cite__btn" type="button" data-cite-copy>${dict['Cite this article']}</button>
        <span class="article-cite__status" role="status"></span>
    </div>`;
}

/** Fulfill built theme assets, fonts, optional ES modules, and fallback HTML on https://cisma.test/**. */
export function fulfillBuiltAssets(route, { html = '', modules = false } = {}) {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/assets/built/prefs.js') {
        return route.fulfill({ contentType: 'application/javascript', body: readFileSync(PREFS) });
    }
    if (pathname === '/assets/built/main.js') {
        return route.fulfill({ contentType: 'application/javascript', body: readFileSync(JS) });
    }
    if (pathname === '/assets/built/screen.css') {
        return route.fulfill({ contentType: 'text/css', body: readFileSync(CSS) });
    }
    if (pathname.startsWith('/assets/built/fonts/')) {
        return route.fulfill({ contentType: 'font/woff2', body: readFileSync(path.join(ROOT, 'theme', pathname.slice(1))) });
    }
    if (modules && pathname.startsWith('/modules/')) {
        return route.fulfill({ contentType: 'application/javascript', body: readFileSync(path.join(MODULES_DIR, path.basename(pathname))) });
    }
    return route.fulfill({ contentType: 'text/html', body: html });
}

/** Wait until web fonts and active CSS animations have settled. */
export function waitForSettled(page) {
    return page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.allSettled(document.getAnimations({ subtree: true }).map((a) => a.finished));
    });
}

/** Build and mount a synthetic page with built theme assets on https://cisma.test. */
export async function mountSyntheticPage(page, {
    url = 'https://cisma.test/post/',
    lang = 'pt-BR',
    theme = 'light',
    headerMode = 'reading',
    bodyClass = 'post-template',
    title = 'Artigo de teste — Cisma',
    htmlAttrs = '',
    viewport = null,
    headerHtml = null,
    drawerHtml = null,
    articleAttrs = '',
    articleHeaderHtml = '<h1 class="article-title">Título de Teste</h1><p class="byline">Por Autor</p>',
    bodyHtml = '',
    articleFooterHtml = '',
    afterArticleHtml = '',
    mainHtml = null,
    footerHtml = '',
    withProgress = false,
    withDrawer = false,
    withReadingTools = false,
    withFooter = false,
    withAnnouncer = false,
    withPrefs = true,
    withMainJs = true,
    beforeMainJs = null,
    modules = false,
    settle = false,
    routeHtml = null,
} = {}) {
    if (viewport) await page.setViewportSize(viewport);

    const header = headerHtml ?? `<header class="hd" id="site-header"><div class="hd__row">${
        withDrawer ? '<div class="hd__side"><button class="icon-btn" id="menu-toggle" type="button" aria-label="Menu" aria-expanded="false" aria-controls="drawer">☰</button></div>' : ''
    }</div><nav class="hd__sections"></nav></header>`;
    const drawer = withDrawer
        ? (drawerHtml ?? '<div class="drawer" id="drawer" role="dialog" aria-modal="true" hidden><div class="drawer__scrim" data-drawer-close></div><div class="drawer__panel"><button class="drawer__close" type="button" data-drawer-close>✕</button></div></div>')
        : '';
    const mainInner = mainHtml ?? `
    <article class="article"${articleAttrs}>
      ${articleHeaderHtml ? `<header class="article-header">${articleHeaderHtml}</header>` : ''}
      <div class="article-content gh-content">${bodyHtml}</div>
      ${articleFooterHtml}
    </article>
    ${afterArticleHtml}`;

    const html = routeHtml ?? `<!DOCTYPE html>
<html lang="${lang}" data-header="${headerMode}" data-theme-default="${theme}"${withPrefs ? '' : ` data-theme="${theme}"`}${htmlAttrs ? ` ${htmlAttrs}` : ''}>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#faf6f1" />
  <title>${title}</title>
</head>
<body class="${bodyClass}">
<div class="site-wrapper">
  ${withProgress ? '<div class="reading-progress" id="reading-progress" aria-hidden="true"></div>' : ''}
  ${header}
  ${drawer}
  <main class="main-content" id="swup" tabindex="-1">${mainInner}</main>
  ${withFooter ? `<footer class="site-footer">${footerHtml}</footer>` : ''}
  ${withReadingTools ? renderPartial('site/reading-tools.hbs', { lang }) : ''}
  ${withAnnouncer ? '<div class="visually-hidden" id="route-announcer" aria-live="polite" aria-atomic="true"></div>' : ''}
</div>
</body></html>`;

    await page.route('https://cisma.test/**', (route) => fulfillBuiltAssets(route, { html, modules }));
    await page.goto(url);
    if (!routeHtml) {
        if (withPrefs) await page.addScriptTag({ path: PREFS });
        await page.addStyleTag({ path: CSS });
        if (beforeMainJs) await beforeMainJs(page);
        if (withMainJs) await page.addScriptTag({ path: JS });
    }
    if (settle) await waitForSettled(page);
}

const SOCIAL_URLS = {
    mastodon: (u) => `https://${u}`,
    twitter: (u) => `https://x.com/${String(u).replace(/^@/, '')}`,
    facebook: (u) => `https://www.facebook.com/${String(u).replace(/^\//, '')}`,
};

function createGhostHandlebars({ lang = 'pt-BR', site = {}, context = [], partials = {}, helpers = {} } = {}) {
    const hbs = Handlebars.create();
    const dict = LOCALES[lang] ?? LOCALES['pt-BR'];
    const blocks = new Map();

    // Stub unrelated layout partials while compiling the target template's real partials
    const stubPartials = {
        'site/logo': '<span class="logo logo--wordmark" aria-hidden="true">{{@site.title}}</span>',
        'site/mastodon-link': readFileSync(path.join(ROOT, 'theme/partials/site/mastodon-link.hbs'), 'utf8'),
        'site/website-link': readFileSync(path.join(ROOT, 'theme/partials/site/website-link.hbs'), 'utf8'),
        'site/analytics': readFileSync(path.join(ROOT, 'theme/partials/site/analytics.hbs'), 'utf8'),
        'guard/safe-url': readFileSync(path.join(ROOT, 'theme/partials/guard/safe-url.hbs'), 'utf8'),
        'home/band-guard': readFileSync(path.join(ROOT, 'theme/partials/home/band-guard.hbs'), 'utf8'),
        'site/newsletter-box': '',
        'site/nav-links': '',
        'site/theme-choice': '',
        'site/theme-default': 'light',
        'site/header': '',
        'site/footer': '',
        'site/reading-tools': '',
        'icons/close': '',
        'font-preload': '<link rel="preload" as="font" href="/font.woff2" />',
        'media/preload': readFileSync(path.join(ROOT, 'theme/partials/media/preload.hbs'), 'utf8'),
        'section/if-section': '',
        'section/label': '',
        'page/body': '',
        'post/byline': readFileSync(path.join(ROOT, 'theme/partials/post/byline.hbs'), 'utf8'),
        'post/if-translation': readFileSync(path.join(ROOT, 'theme/partials/post/if-translation.hbs'), 'utf8'),
        'post/body': readFileSync(path.join(ROOT, 'theme/partials/post/body.hbs'), 'utf8'),
        'post/head-structured-data': readFileSync(path.join(ROOT, 'theme/partials/post/head-structured-data.hbs'), 'utf8'),
        'post/provenance': readFileSync(path.join(ROOT, 'theme/partials/post/provenance.hbs'), 'utf8'),
        'post/provenance-link': readFileSync(path.join(ROOT, 'theme/partials/post/provenance-link.hbs'), 'utf8'),
        'post/header': readFileSync(path.join(ROOT, 'theme/partials/post/header.hbs'), 'utf8'),
        'post/author-avatar': '',
        'post/end-mark': '<span class="end-mark__glyph" aria-hidden="true">∗</span>',
        'post/related': '',
        'feed/post-feed': '',
        'feed/pagination': '',
        ...partials,
    };
    for (const [name, html] of Object.entries(stubPartials)) hbs.registerPartial(name, html);

    hbs.registerHelper('t', (key, options) => {
        const hash = options?.hash ?? {};
        return translate(dict, key, hash);
    });

    hbs.registerHelper('match', function match(...attrs) {
        const options = attrs.pop();
        const vals = attrs.map((a) => (a instanceof hbs.SafeString ? a.string : a));
        let ok = false;
        if (vals.length === 1) ok = Boolean(vals[0]);
        else if (vals.length === 2) ok = vals[0] === vals[1];
        else if (vals.length === 3) {
            const [left, op, right] = vals;
            if (op === '!=') ok = left !== right;
            else if (op === '~') ok = typeof left === 'string' && typeof right === 'string' && left.includes(right);
            else if (op === '~^') ok = typeof left === 'string' && typeof right === 'string' && left.startsWith(right);
            else if (op === '~$') ok = typeof left === 'string' && typeof right === 'string' && left.endsWith(right);
            else ok = left === right;
        }
        if (typeof options.fn === 'function') return ok ? options.fn(this) : options.inverse(this);
        return new hbs.SafeString(String(ok));
    });

    hbs.registerHelper('social_url', function socialUrl(options) {
        const platform = options?.hash?.type;
        if (!platform || typeof SOCIAL_URLS[platform] !== 'function') return '';
        const siteData = options?.data?.site ?? site;
        const val = (this && this[platform]) || siteData[platform];
        return val ? SOCIAL_URLS[platform](val) : '';
    });

    hbs.registerHelper('tags', function tagsHelper(options) {
        const list = Array.isArray(this?.tags) ? this.tags : [];
        const visibility = options?.hash?.visibility ?? 'public';
        const from = (options?.hash?.from ? parseInt(options.hash.from, 10) : 1) - 1;
        const filtered = list
            .filter((tag) => visibility === 'all' || (tag.visibility ?? 'public') === visibility)
            .slice(from)
            .map((tag) => tag.name);
        return new hbs.SafeString(filtered.join(', '));
    });

    hbs.registerHelper('foreach', function foreach(items, options) {
        if (!Array.isArray(items) || items.length === 0) return options.inverse?.(this) ?? '';
        const visibility = options?.hash?.visibility ?? 'public';
        const from = (options?.hash?.from ? parseInt(options.hash.from, 10) : 1) - 1;
        const to = options?.hash?.to ? parseInt(options.hash.to, 10) : undefined;
        const limit = options?.hash?.limit ? parseInt(options.hash.limit, 10) : undefined;
        let list = items
            .filter((item) => visibility === 'all' || (item.visibility ?? 'public') === visibility)
            .slice(from, to);
        if (limit !== undefined && !Number.isNaN(limit)) list = list.slice(0, limit);
        if (!list.length) return options.inverse?.(this) ?? '';
        return list.map((item, idx) => {
            const data = hbs.createFrame(options.data);
            data.first = idx === 0;
            data.last = idx === list.length - 1;
            data.index = idx;
            return options.fn(item, { data });
        }).join('');
    });

    hbs.registerHelper('concat', (...args) => {
        const options = args.pop();
        return new hbs.SafeString(args.flat().join(options?.hash?.separator ?? ''));
    });

    hbs.registerHelper('contrast_text_color', (value) => {
        if (typeof value !== 'string') return '';
        const hex = value.trim().replace(/^#/, '');
        const full = /^[0-9a-f]{3}$/i.test(hex)
            ? hex.split('').map((c) => c + c).join('')
            : (/^[0-9a-f]{6}$/i.test(hex) ? hex : null);
        if (!full) return '';
        const r = parseInt(full.slice(0, 2), 16);
        const g = parseInt(full.slice(2, 4), 16);
        const b = parseInt(full.slice(4, 6), 16);
        const yiq = (r * 299 + g * 587 + b * 114) / 1000;
        return yiq >= 128 ? '#15171A' : '#FFFFFF';
    });

    hbs.registerHelper('authors', function authorsHelper() {
        const list = Array.isArray(this?.authors) ? this.authors : [];
        const html = list.map((a) => `<a href="${hbs.escapeExpression(a.url ?? '#')}">${hbs.escapeExpression(a.name ?? '')}</a>`).join(', ');
        return new hbs.SafeString(html);
    });

    hbs.registerHelper('reading_time', function readingTimeHelper(options) {
        const mins = Number(this?.reading_time ?? 3);
        const tpl = mins === 1 ? (options?.hash?.minute ?? '1 min read') : (options?.hash?.minutes ?? '% min read');
        return String(tpl).replace('%', String(mins));
    });

    hbs.registerHelper('contentFor', function contentFor(name, options) {
        blocks.set(name, (blocks.get(name) ?? '') + options.fn(this));
        return '';
    });

    hbs.registerHelper('block', function block(name, options) {
        const val = blocks.get(name);
        return val ?? (options.fn ? options.fn(this) : '');
    });

    hbs.registerHelper('is', function isHelper(name, options) {
        return context.includes(name) ? options.fn(this) : options.inverse(this);
    });

    hbs.registerHelper('plural', (n, options) => {
        if (n === 0) return options.hash.empty;
        const tpl = n === 1 ? options.hash.singular : options.hash.plural;
        return String(tpl).replace('%', String(n));
    });

    hbs.registerHelper('json', (value) => {
        if (value === undefined) return '';
        // Match Ghost 6.84.0 json.js: do NOT unwrap SafeString so accidental {{json (url ...)}} fails loudly.
        const serialized = JSON.stringify(value)
            .replace(/</g, '\\u003c')
            .replace(/>/g, '\\u003e')
            .replace(/&/g, '\\u0026')
            .replace(/\u2028/g, '\\u2028')
            .replace(/\u2029/g, '\\u2029');
        return new hbs.SafeString(serialized);
    });

    hbs.registerHelper('split', function split(str, options) {
        if (str == null) return '';
        const raw = str instanceof hbs.SafeString ? str.string : String(str);
        const separator = options?.hash?.separator !== undefined ? String(options.hash.separator) : ',';
        // Match Ghost 6.84.0 split.js: filter empty segments without trimming whitespace.
        const items = raw.split(separator).filter((item) => item !== '');
        if (typeof options?.fn === 'function') {
            const data = options.data ? hbs.createFrame(options.data) : undefined;
            return options.fn(items, { data, blockParams: [items] });
        }
        return items;
    });

    hbs.registerHelper('date', function dateHelper(dateOrOptions, maybeOptions) {
        const hasDateArg = maybeOptions !== undefined;
        const options = hasDateArg ? maybeOptions : dateOrOptions;
        const rawDate = hasDateArg ? dateOrOptions : (this?.published_at ?? this?.date ?? '2026-05-03T12:00:00Z');
        const fmt = options?.hash?.format;
        const d = rawDate ? new Date(rawDate) : new Date('2026-05-03T12:00:00Z');
        const valid = !Number.isNaN(d.getTime());
        const yyyy = valid ? String(d.getUTCFullYear()).padStart(4, '0') : '2026';
        const mm = valid ? String(d.getUTCMonth() + 1).padStart(2, '0') : '05';
        const dd = valid ? String(d.getUTCDate()).padStart(2, '0') : '03';
        const hh = valid ? String(d.getUTCHours()).padStart(2, '0') : '12';
        const mi = valid ? String(d.getUTCMinutes()).padStart(2, '0') : '00';
        const ss = valid ? String(d.getUTCSeconds()).padStart(2, '0') : '00';
        let out = `${yyyy}-${mm}-${dd}`;
        if (fmt === 'YYYY') out = yyyy;
        else if (fmt === 'YYYY/MM/DD') out = `${yyyy}/${mm}/${dd}`;
        else if (fmt === 'YYYY-MM-DDTHH:mm:ssZ') out = `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}Z`;
        return new hbs.SafeString(out);
    });
    hbs.registerHelper('url', function urlHelper() {
        return new hbs.SafeString(this?.url ?? 'https://cisma.test/post/');
    });
    hbs.registerHelper('asset', (rel) => `/assets/${rel}`);
    hbs.registerHelper('img_url', (src) => src);
    hbs.registerHelper('meta_title', () => site.title ?? 'Cisma');
    hbs.registerHelper('body_class', () => context.map((c) => `${c}-template`).join(' '));
    hbs.registerHelper('post_class', () => 'post');
    hbs.registerHelper('ghost_head', (options) => {
        const exclude = String(options?.hash?.exclude ?? '')
            .split(',')
            .map((s) => s.trim());
        if (exclude.includes('schema')) return '';
        return new hbs.SafeString('<!-- ghost_head:schema -->');
    });
    hbs.registerHelper('ghost_foot', () => '');
    hbs.registerHelper('author', function authorHelper(options) {
        return this?.author ? options.fn(this.author) : '';
    });
    hbs.registerHelper('post', function postHelper(options) {
        return this?.post ? options.fn(this.post) : '';
    });
    for (const [name, fn] of Object.entries(helpers)) hbs.registerHelper(name, fn);

    return { hbs };
}

/**
 * Compile and render a real Ghost template or partial under theme/ using Handlebars 4.7.10
 * and Ghost 6.84.0-compatible helpers (match, social_url, tags, foreach, contentFor, block).
 * When layout='default.hbs' is set, wraps the rendered body in theme/default.hbs.
 */
export function renderGhostTemplate(rel, {
    lang = 'pt-BR',
    site = {},
    custom = {},
    data = {},
    context = [],
    partials = {},
    helpers = {},
    layout = null,
} = {}) {
    const siteData = { title: 'Cisma', url: 'https://cisma.test', locale: lang, ...site };
    const { hbs } = createGhostHandlebars({ lang, site: siteData, context, partials, helpers });
    const tpl = hbs.compile(readFileSync(path.join(ROOT, 'theme', rel), 'utf8'));
    const body = tpl(data, { data: { site: siteData, custom } });
    if (!layout) return body;
    const layoutTpl = hbs.compile(readFileSync(path.join(ROOT, 'theme', layout), 'utf8'));
    return layoutTpl({ ...data, body }, { data: { site: siteData, custom } });
}
