// Pure Ghost 6.84.0-compatible Handlebars 4.7.10 renderer for Layer 1 unit and Layer 2 component tests.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Handlebars from 'handlebars';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const LOCALES = {
    'pt-BR': JSON.parse(readFileSync(path.join(ROOT, 'theme/locales/pt-BR.json'), 'utf8')),
    en: JSON.parse(readFileSync(path.join(ROOT, 'theme/locales/en.json'), 'utf8')),
};

const SOCIAL_URLS = {
    mastodon: (u) => `https://${u}`,
    twitter: (u) => `https://x.com/${String(u).replace(/^@/, '')}`,
    facebook: (u) => `https://www.facebook.com/${String(u).replace(/^\//, '')}`,
};

const REAL_PARTIALS = [
    'site/logo',
    'site/mastodon-link',
    'site/website-link',
    'site/analytics',
    'site/nav-links',
    'site/newsletter-box',
    'site/reading-tools',
    'site/theme-choice',
    'site/theme-default',
    'site/header',
    'site/drawer',
    'site/footer',
    'icons/account',
    'icons/close',
    'icons/menu',
    'icons/moon',
    'icons/search',
    'icons/sun',
    'guard/safe-url',
    'home/band-guard',
    'home/band',
    'home/opening',
    'media/preload',
    'section/if-section',
    'section/label',
    'feed/card',
    'feed/post-feed',
    'feed/pagination',
    'post/byline',
    'post/if-translation',
    'post/body',
    'post/head-structured-data',
    'post/provenance',
    'post/provenance-link',
    'post/header',
    'post/end-mark',
];

const partialSourceCache = new Map();

function readPartial(name) {
    if (!partialSourceCache.has(name)) {
        partialSourceCache.set(name, readFileSync(path.join(ROOT, 'theme/partials', `${name}.hbs`), 'utf8'));
    }
    return partialSourceCache.get(name);
}

function translate(dict, key, params = {}) {
    let out = dict[key] ?? key;
    for (const [name, value] of Object.entries(params)) {
        out = out.replaceAll(`{${name}}`, String(value));
    }
    return out;
}

/**
 * Create a Handlebars 4.7.10 instance configured with real theme partials and Ghost-compatible helpers.
 */
export function createGhostHandlebars({ lang = 'pt-BR', site = {}, context = [], partials = {}, helpers = {} } = {}) {
    const hbs = Handlebars.create();
    const dict = LOCALES[lang] ?? LOCALES['pt-BR'];
    const blocks = new Map();

    // Stub generated or unrelated DB-backed partials while compiling real target partials.
    const defaultPartials = {
        'font-preload': '<link rel="preload" as="font" href="/font.woff2" />',
        'page/body': '',
        'post/author-avatar': '',
        'post/related': '',
        'post/related-collect': '',
        'post/related-fetch': '',
        'post/related-query': '',
        'post/related-render': '',
    };
    for (const name of REAL_PARTIALS) defaultPartials[name] = readPartial(name);
    for (const [name, html] of Object.entries({ ...defaultPartials, ...partials })) {
        hbs.registerPartial(name, html);
    }

    hbs.registerHelper('t', (key, options) => translate(dict, key, options?.hash ?? {}));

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
            else if (op === '<=') ok = left <= right;
            else if (op === '<') ok = left < right;
            else if (op === '>=') ok = left >= right;
            else if (op === '>') ok = left > right;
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

    hbs.registerHelper('excerpt', function excerptHelper(options) {
        const raw = String(this?.custom_excerpt ?? this?.excerpt ?? '').trim();
        const words = options?.hash?.words ? parseInt(options.hash.words, 10) : 0;
        if (!raw || !words) return raw;
        return raw.split(/\s+/).slice(0, words).join(' ');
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
    hbs.registerHelper('page_url', (n) => (Number(n) <= 1 ? '/' : `/page/${n}/`));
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
    hbs.registerHelper('tag', function tagHelper(options) {
        return this?.tag ? options.fn(this.tag) : '';
    });
    for (const [name, fn] of Object.entries(helpers)) hbs.registerHelper(name, fn);

    return { hbs, dict };
}

/**
 * Compile and render a real Ghost template or partial under theme/ using Handlebars 4.7.10.
 * When layout='default.hbs' is set, wraps the rendered body in theme/default.hbs.
 */
export function renderGhostTemplate(rel, {
    lang = 'pt-BR',
    site = {},
    custom = {},
    member = null,
    data = {},
    context = [],
    partials = {},
    helpers = {},
    layout = null,
} = {}) {
    const siteData = { title: 'Cisma', url: 'https://cisma.test', locale: lang, ...site };
    const { hbs } = createGhostHandlebars({ lang, site: siteData, context, partials, helpers });
    const tpl = hbs.compile(readFileSync(path.join(ROOT, 'theme', rel), 'utf8'));
    const frameData = { site: siteData, custom, ...(member ? { member } : {}) };
    const body = tpl(data, { data: frameData });
    if (!layout) return body;
    const layoutTpl = hbs.compile(readFileSync(path.join(ROOT, 'theme', layout), 'utf8'));
    return layoutTpl({ ...data, body }, { data: frameData });
}

/** Render a theme partial under theme/partials/ via real Handlebars 4.7.10. */
export function renderPartial(rel, {
    lang = 'pt-BR',
    site = {},
    custom = {},
    member = null,
    data = {},
    context = [],
    partials = {},
    helpers = {},
} = {}) {
    return renderGhostTemplate(path.posix.join('partials', rel), {
        lang,
        site,
        custom,
        member,
        data,
        context,
        partials,
        helpers,
    });
}

/** Render partials/site/newsletter-box.hbs using real Handlebars and locale strings. */
export function renderNewsletterBox({ lang = 'pt-BR', heading = null } = {}) {
    return renderPartial('site/newsletter-box.hbs', {
        lang,
        custom: heading ? { signup_heading: heading } : {},
    });
}

/** Render standalone theme/error.hbs via real Handlebars (theme-default, logo, and analytics partials). */
export function renderErrorHtml({
    initialTheme = null,
    statusCode = 500,
    siteTitle = 'Cisma',
    siteLogo = null,
    siteUrl = 'https://cisma.test',
    lang = 'pt-BR',
} = {}) {
    return renderGhostTemplate('error.hbs', {
        lang,
        site: {
            title: siteTitle,
            url: siteUrl,
            locale: lang,
            ...(siteLogo ? { logo: siteLogo } : {}),
        },
        custom: initialTheme ? { initial_theme: initialTheme } : {},
        data: { statusCode },
    });
}

/** Render an .article-cite block matching theme/partials/post/body.hbs using locale labels. */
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
