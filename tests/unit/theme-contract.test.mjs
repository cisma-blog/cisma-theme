// Layer 1 static contract tests: Ghost manifest schema, <head> asset order, CSS token hygiene.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const themeDir = path.join(root, 'theme');

test('theme/package.json satisfies Ghost 6 custom setting and image size contracts', () => {
    const pkg = JSON.parse(readFileSync(path.join(themeDir, 'package.json'), 'utf8'));
    assert.equal(pkg.type, 'module');
    assert.equal(pkg.engines.ghost, '>=6.57.1');
    assert.deepEqual(pkg.config.image_sizes.icon, { width: 180, height: 180 });
    assert.equal('xxs' in pkg.config.image_sizes, false, 'unused image_sizes.xxs must be removed');
    assert.equal('xs' in pkg.config.image_sizes, false, 'unused image_sizes.xs must be removed');
    const keys = Object.keys(pkg.config.custom);
    assert.deepEqual(keys.sort(), [
        'band_1',
        'band_1_layout',
        'band_2',
        'band_2_layout',
        'band_3',
        'band_3_layout',
        'band_4',
        'band_4_layout',
        'band_5',
        'band_5_layout',
        'dark_end_mark',
        'dark_logo',
        'end_mark',
        'feed_layout',
        'lead_post',
        'opening_image_fit',
    ]);
    assert.equal(keys.length, 16);
    for (const retired of ['initial_theme', 'author_photos', 'signup_heading', 'opening_layout', 'reading_progress', 'drop_cap']) {
        assert.equal(retired in pkg.config.custom, false, `retired setting ${retired} must be removed`);
    }
    for (let i = 1; i <= 5; i++) {
        assert.equal(pkg.config.custom[`band_${i}`].default, '', `band_${i} default must be empty`);
    }
    assert.equal(pkg.description.includes('cisma.blog'), false, 'description must not reference cisma.blog');
    assert.equal('demo' in pkg, false, 'demo URL must be removed');
    assert.equal(pkg.author.name, 'Cisma Theme Contributors');
    assert.equal(pkg.author.email, 'noreply@example.com');
    assert.equal(pkg.author.email.includes('cisma.blog'), false, 'author.email must not reference cisma.blog');
    assert.equal(pkg.config.custom.dark_logo.type, 'image');
    assert.equal(pkg.config.custom.end_mark.type, 'image');
    assert.equal(pkg.config.custom.dark_end_mark.type, 'image');
    for (const [key, setting] of Object.entries(pkg.config.custom)) {
        assert.match(key, /^[a-z0-9_]+$/);
        if (setting.description) assert.ok(setting.description.length <= 100, `${key} description > 100 chars`);
        if (setting.type === 'select') assert.ok(setting.options.includes(setting.default), `${key} default not in options`);
    }
});

test('default.hbs preserves critical head ordering (prefs.js → font-preload → head_meta → preload → main.js → ghost_head → screen.css → head_extra → </head>)', () => {
    const hbs = readFileSync(path.join(themeDir, 'default.hbs'), 'utf8');
    const iPrefs = hbs.indexOf('built/prefs.js');
    const iFontPreload = hbs.indexOf('{{> "font-preload"}}');
    const iHeadMeta = hbs.indexOf('{{{block "head_meta"}}}');
    const iPreload = hbs.indexOf('{{{block "preload"}}}');
    const iMain = hbs.indexOf('built/main.js');
    const iGhostHeadExclude = hbs.indexOf('{{ghost_head exclude="schema"}}');
    const iGhostHead = hbs.indexOf('{{ghost_head}}');
    const iCss = hbs.indexOf('built/screen.css');
    const iHeadExtra = hbs.indexOf('{{{block "head_extra"}}}');
    const iHeadClose = hbs.indexOf('</head>');
    assert.ok(
        iPrefs > 0
            && iPrefs < iFontPreload
            && iFontPreload < iHeadMeta
            && iHeadMeta < iPreload
            && iPreload < iMain
            && iMain < iGhostHeadExclude
            && iMain < iGhostHead
            && iGhostHeadExclude < iCss
            && iGhostHead < iCss
            && iCss < iHeadExtra
            && iHeadExtra < iHeadClose,
        `unexpected head order: prefs=${iPrefs} fontPreload=${iFontPreload} headMeta=${iHeadMeta} preload=${iPreload} main=${iMain} ghostHeadExclude=${iGhostHeadExclude} ghostHead=${iGhostHead} css=${iCss} headExtra=${iHeadExtra} headClose=${iHeadClose}`,
    );
});

test('CSS outside base/variables.css has zero raw hex/rgb colors, zero --raw-* refs, and zero !important', () => {
    const cssDir = path.join(themeDir, 'assets/css');
    const violations = [];
    for (const folder of ['base', 'components', 'layouts']) {
        for (const file of readdirSync(path.join(cssDir, folder)).filter((f) => f.endsWith('.css')).sort()) {
            const rel = `${folder}/${file}`;
            const raw = readFileSync(path.join(cssDir, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
            if (/!important/i.test(raw)) violations.push(`${rel}: !important`);
            if (rel === 'base/variables.css') continue;
            if (/--raw-/.test(raw)) violations.push(`${rel}: --raw-* reference`);
            if (/#[0-9a-f]{3,8}\b|rgba?\(/i.test(raw)) violations.push(`${rel}: raw color`);
        }
    }
    assert.deepEqual(violations, []);
});

test('all {{t "..."}} keys across theme templates exist in pt-BR, pt, and en locales with identical key sets', () => {
    const localesDir = path.join(themeDir, 'locales');
    const ptBR = JSON.parse(readFileSync(path.join(localesDir, 'pt-BR.json'), 'utf8'));
    const pt = JSON.parse(readFileSync(path.join(localesDir, 'pt.json'), 'utf8'));
    const en = JSON.parse(readFileSync(path.join(localesDir, 'en.json'), 'utf8'));
    for (const [name, dict] of [['pt-BR', ptBR], ['pt', pt], ['en', en]]) {
        for (const [k, v] of Object.entries(dict)) {
            assert.equal(/cisma/i.test(k) || /cisma/i.test(v), false, `${name}.json must not contain brand name Cisma: ${k} => ${v}`);
        }
    }
    const keysPtBR = Object.keys(ptBR).sort();
    assert.deepEqual(Object.keys(pt).sort(), keysPtBR);
    assert.deepEqual(Object.keys(en).sort(), keysPtBR);

    const used = new Set();
    const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (entry.name !== 'assets' && entry.name !== 'locales') walk(full);
            } else if (entry.name.endsWith('.hbs')) {
                const src = readFileSync(full, 'utf8');
                for (const m of src.matchAll(/(?:\{\{|\()t\s+"([^"]+)"/g)) used.add(m[1]);
            }
        }
    };
    walk(themeDir);

    const missing = [...used].filter((k) => !(k in ptBR)).sort();
    const unused = keysPtBR.filter((k) => !used.has(k));
    assert.deepEqual(missing, [], `missing locale keys: ${missing.join(', ')}`);
    assert.deepEqual(unused, [], `unused locale keys: ${unused.join(', ')}`);
});

test('date format locale key exists in all 3 locales with English override', () => {
    const localesDir = path.join(themeDir, 'locales');
    const ptBR = JSON.parse(readFileSync(path.join(localesDir, 'pt-BR.json'), 'utf8'));
    const pt = JSON.parse(readFileSync(path.join(localesDir, 'pt.json'), 'utf8'));
    const en = JSON.parse(readFileSync(path.join(localesDir, 'en.json'), 'utf8'));
    const key = 'D [de] MMMM [de] YYYY';
    assert.equal(ptBR[key], 'D [de] MMMM [de] YYYY');
    assert.equal(pt[key], 'D [de] MMMM [de] YYYY');
    assert.equal(en[key], 'MMMM D, YYYY');
});

test('template DRY and Ghost runtime safety contracts hold', () => {
    const ifSection = readFileSync(path.join(themeDir, 'partials/section/if-section.hbs'), 'utf8');
    const ifSectionBody = ifSection.replace(/\{\{!--[\s\S]*?--\}\}/g, '');
    assert.equal(/[\r\n]/.test(ifSectionBody), false, 'partials/section/if-section.hbs body must stay strictly newline-free');
    assert.equal(/[\r\n]$/.test(ifSection), false, 'partials/section/if-section.hbs must not end with a newline');
    assert.equal(/brasil|mundo|esquerda|teoria-e-historia|cultura/i.test(ifSection), false, 'partials/section/if-section.hbs must not hardcode section slugs');
    for (let i = 1; i <= 5; i++) {
        assert.ok(ifSectionBody.includes(`@custom.band_${i}`), `partials/section/if-section.hbs must reference @custom.band_${i}`);
    }

    const walkHbs = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (entry.name !== 'assets' && entry.name !== 'locales') walkHbs(full);
            } else if (entry.name.endsWith('.hbs')) {
                const src = readFileSync(full, 'utf8');
                assert.equal(/cisma\.blog/i.test(src), false, `${path.relative(themeDir, full)} must not reference cisma.blog`);
            }
        }
    };
    walkHbs(themeDir);

    const ifTranslation = readFileSync(path.join(themeDir, 'partials/post/if-translation.hbs'), 'utf8');
    const ifTranslationBody = ifTranslation.replace(/\{\{!--[\s\S]*?--\}\}/g, '');
    assert.equal(/[\r\n]/.test(ifTranslationBody), false, 'partials/post/if-translation.hbs body must stay strictly newline-free');
    assert.equal(/[\r\n]$/.test(ifTranslation), false, 'partials/post/if-translation.hbs must not end with a newline');

    const safeUrl = readFileSync(path.join(themeDir, 'partials/guard/safe-url.hbs'), 'utf8');
    const safeUrlOutsideMatchLiterals = safeUrl
        .replace(/\{\{!--[\s\S]*?--\}\}/g, '')
        .replace(/"\n"/g, '""')
        .replace(/"\r"/g, '""');
    assert.equal(/[\r\n]/.test(safeUrlOutsideMatchLiterals), false, 'partials/guard/safe-url.hbs must stay newline-free outside LF/CR match literals');
    assert.equal(/[\r\n]$/.test(safeUrl), false, 'partials/guard/safe-url.hbs must not end with a newline');
    assert.match(safeUrl, /"~"\s+"\x0b"/, 'safe-url.hbs must reject vertical tab (\\x0b)');
    assert.match(safeUrl, /"~"\s+"\x0c"/, 'safe-url.hbs must reject form feed (\\x0c)');

    const card = readFileSync(path.join(themeDir, 'partials/feed/card.hbs'), 'utf8');
    assert.equal(card.includes('data-primary-tag'), false, 'unused data-primary-tag must not be emitted on cards');

    const postBody = readFileSync(path.join(themeDir, 'partials/post/body.hbs'), 'utf8');
    assert.equal(postBody.includes('data-cite-translator'), false, 'duplicate data-cite-translator must not be emitted on posts');
    for (const rel of ['post.hbs', 'custom-masthead.hbs']) {
        const src = readFileSync(path.join(themeDir, rel), 'utf8');
        assert.ok(src.includes('{{> "post/body"}}'), `${rel} must delegate post rendering to post/body`);
    }

    const byline = readFileSync(path.join(themeDir, 'partials/post/byline.hbs'), 'utf8');
    assert.equal(byline.includes('byline--compact'), false, 'dead .byline--compact must be removed');
    assert.ok(byline.includes('post/if-translation'), 'byline.hbs must use post/if-translation');

    const themeChoice = readFileSync(path.join(themeDir, 'partials/site/theme-choice.hbs'), 'utf8');
    assert.equal(themeChoice.includes('choice__icon'), false, 'dead .choice__icon must be removed');
    assert.ok(themeChoice.includes('id="drawer-theme-label"'), 'theme-choice.hbs must define id="drawer-theme-label"');
    assert.ok(themeChoice.includes('aria-labelledby="drawer-theme-label"'), 'theme-choice.hbs must use aria-labelledby="drawer-theme-label"');

    const defaultHbs = readFileSync(path.join(themeDir, 'default.hbs'), 'utf8');
    const errorHbs = readFileSync(path.join(themeDir, 'error.hbs'), 'utf8');
    assert.ok(defaultHbs.includes('{{> "site/analytics"}}'), 'default.hbs must delegate GoatCounter to site/analytics');
    assert.ok(errorHbs.includes('{{> "site/analytics"}}'), 'error.hbs must delegate GoatCounter to site/analytics');
    assert.ok(defaultHbs.includes('contrast_text_color @site.accent_color'), 'default.hbs must emit --color-btn-text via contrast_text_color');
    assert.ok(defaultHbs.includes('post/if-translation'), 'default.hbs must use post/if-translation');
    assert.equal(defaultHbs.includes('data-theme-default'), false, 'default.hbs must not emit data-theme-default');
    assert.equal(errorHbs.includes('data-theme-default'), false, 'error.hbs must not emit data-theme-default');
    assert.equal(defaultHbs.includes('reading_progress'), false, 'default.hbs must render reading-progress unconditionally');
    assert.equal(postBody.includes('drop_cap'), false, 'post/body.hbs must apply has-dropcap unconditionally');
    assert.ok(postBody.includes('article-content gh-content has-dropcap'));

    const homeCss = readFileSync(path.join(themeDir, 'assets/css/layouts/home.css'), 'utf8');
    assert.equal(homeCss.includes('home-top--classic'), false, 'home.css must remove retired .home-top--classic rules');

    const newsletterBox = readFileSync(path.join(themeDir, 'partials/site/newsletter-box.hbs'), 'utf8');
    assert.equal(newsletterBox.includes('signup_heading'), false, 'newsletter-box.hbs must remove signup_heading branch');
    assert.ok(newsletterBox.includes('{{t "Subscribe by email"}}'), 'newsletter-box.hbs must use generic {{t "Subscribe by email"}}');

    const footerHbs = readFileSync(path.join(themeDir, 'partials/site/footer.hbs'), 'utf8');
    assert.ok(footerHbs.includes('{{t "About"}}'), 'footer.hbs must use generic {{t "About"}}');

    const authorAvatar = readFileSync(path.join(themeDir, 'partials/post/author-avatar.hbs'), 'utf8');
    assert.equal(authorAvatar.includes('author_photos'), false, 'author-avatar.hbs must remove author_photos guard');

    const pageHbs = readFileSync(path.join(themeDir, 'page.hbs'), 'utf8');
    assert.equal(pageHbs.includes('sobre'), false, 'page.hbs must remove hardcoded slug="sobre" override');

    const opening = readFileSync(path.join(themeDir, 'partials/home/opening.hbs'), 'utf8');
    assert.equal(opening.includes('opening_layout'), false, 'opening.hbs must remove opening_layout branch');
    assert.match(opening, /\{\{#\*inline "lead"\}\}/, 'opening.hbs must collapse repeated lead card calls via inline "lead"');
    for (let i = 1; i <= 5; i++) {
        assert.ok(opening.includes(`band_index="${i}"`), `opening.hbs must pass band_index="${i}" to home/band`);
    }

    const relatedFetch = readFileSync(path.join(themeDir, 'partials/post/related-fetch.hbs'), 'utf8');
    assert.equal(/\{\{#\*inline/.test(relatedFetch), false, 'related-fetch.hbs must be a registered partial, not inline');

    const relatedQuery = readFileSync(path.join(themeDir, 'partials/post/related-query.hbs'), 'utf8');
    assert.equal(/\{\{#get\s+"posts"/.test(relatedQuery), false, 'related-query.hbs must delegate {{#get "posts"}} to post/related-fetch');
});

test('prefs-core.js theme-color hexes match variables.css tokens and default.hbs/error.hbs meta tags', () => {
    const varsCss = readFileSync(path.join(themeDir, 'assets/css/base/variables.css'), 'utf8');
    const rawNight = varsCss.match(/--raw-night:\s*(#[0-9a-f]{6})\b/i)?.[1]?.toLowerCase();
    const rawPaper = varsCss.match(/--raw-paper:\s*(#[0-9a-f]{6})\b/i)?.[1]?.toLowerCase();
    assert.ok(rawNight, 'missing --raw-night in base/variables.css');
    assert.ok(rawPaper, 'missing --raw-paper in base/variables.css');

    const prefsCore = readFileSync(path.join(themeDir, 'assets/js/modules/prefs-core.js'), 'utf8');
    const match = prefsCore.match(/theme === 'dark'\s*\?\s*'(#[0-9a-f]{6})'\s*:\s*'(#[0-9a-f]{6})'/i);
    assert.ok(match, 'missing theme-color ternary in prefs-core.js');
    assert.equal(match[1].toLowerCase(), rawNight, 'prefs-core.js dark theme-color must match --raw-night');
    assert.equal(match[2].toLowerCase(), rawPaper, 'prefs-core.js light theme-color must match --raw-paper');

    for (const tpl of ['default.hbs', 'error.hbs']) {
        const src = readFileSync(path.join(themeDir, tpl), 'utf8');
        const meta = src.match(/<meta\s+name="theme-color"\s+content="(#[0-9a-f]{6})"\s*\/?>/i)?.[1]?.toLowerCase();
        assert.equal(meta, rawPaper, `${tpl} theme-color meta must match --raw-paper`);
    }
});

test('Fediverse Phase 1 discovery seams stay SSR-only, guarded, and preserve head ordering', () => {
    const defaultHbs = readFileSync(path.join(themeDir, 'default.hbs'), 'utf8');
    const iFontPreload = defaultHbs.indexOf('{{> "font-preload"}}');
    const iHeadMeta = defaultHbs.indexOf('{{{block "head_meta"}}}');
    const iPreload = defaultHbs.indexOf('{{{block "preload"}}}');
    assert.ok(
        iFontPreload > 0 && iFontPreload < iHeadMeta && iHeadMeta < iPreload,
        `head_meta slot must sit between font-preload and preload block: font=${iFontPreload} headMeta=${iHeadMeta} preload=${iPreload}`,
    );

    for (const [rel, expectedCall] of [
        ['partials/site/footer.hbs', '{{> "site/mastodon-link" value=@site.mastodon class="site-footer__mastodon"}}'],
        ['partials/site/drawer.hbs', '{{> "site/mastodon-link" value=@site.mastodon class="drawer__mastodon"}}'],
        ['author.hbs', '{{> "site/mastodon-link" value=mastodon}}'],
        ['author.hbs', '{{> "site/website-link" value=website}}'],
    ]) {
        const src = readFileSync(path.join(themeDir, rel), 'utf8');
        assert.ok(src.includes(expectedCall), `${rel} must delegate to ${expectedCall}`);
    }

    const safeUrlPartial = readFileSync(path.join(themeDir, 'partials/guard/safe-url.hbs'), 'utf8');
    assert.match(safeUrlPartial, /"~"\s+" "/, 'safe-url.hbs must reject spaces');
    assert.match(safeUrlPartial, /"~"\s+"\t"/, 'safe-url.hbs must reject literal tabs');
    assert.match(safeUrlPartial, /"~"\s+"\n"/, 'safe-url.hbs must reject literal newlines');
    assert.match(safeUrlPartial, /"~"\s+"\r"/, 'safe-url.hbs must reject literal carriage returns');
    assert.match(safeUrlPartial, /"~"\s+"\x0b"/, 'safe-url.hbs must reject vertical tab');
    assert.match(safeUrlPartial, /"~"\s+"\x0c"/, 'safe-url.hbs must reject form feed');
    assert.match(safeUrlPartial, /"="\s+"https:\/\/"/, 'safe-url.hbs must reject bare https://');
    assert.match(safeUrlPartial, /"="\s+"http:\/\/"/, 'safe-url.hbs must reject bare http://');
    assert.match(safeUrlPartial, /"~\^"\s+"https:\/\/\/"/, 'safe-url.hbs must reject triple-slash https:///');
    assert.match(safeUrlPartial, /"~\^"\s+"http:\/\/\/"/, 'safe-url.hbs must reject triple-slash http:///');
    assert.match(safeUrlPartial, /"~\^"\s+"https:\/\/"/, 'safe-url.hbs must require https://');

    const mastodonPartial = readFileSync(path.join(themeDir, 'partials/site/mastodon-link.hbs'), 'utf8');
    assert.match(mastodonPartial, /guard\/safe-url/, 'mastodon-link.hbs must delegate URL validation to guard/safe-url');
    assert.match(mastodonPartial, /social_url\s+type="mastodon"/, 'mastodon-link.hbs must use {{social_url type="mastodon"}}');
    assert.match(mastodonPartial, /rel="me noopener"/, 'mastodon-link.hbs must mark Mastodon links rel="me noopener"');
    assert.match(mastodonPartial, /"~\^"\s+"\/"/, 'mastodon-link.hbs must reject leading slash (// and /\\)');
    assert.match(mastodonPartial, /"~"\s+"\/\/"/, 'mastodon-link.hbs must reject embedded //');
    assert.match(mastodonPartial, /\{\{t "Mastodon"\}\}/, 'mastodon-link.hbs must use {{t "Mastodon"}}');

    const websitePartial = readFileSync(path.join(themeDir, 'partials/site/website-link.hbs'), 'utf8');
    assert.match(websitePartial, /guard\/safe-url/, 'website-link.hbs must delegate URL validation to guard/safe-url');
    assert.match(websitePartial, /allow_http=true/, 'website-link.hbs must allow http:// via allow_http=true');
    assert.match(websitePartial, /rel="noopener noreferrer"/, 'website-link.hbs must mark links rel="noopener noreferrer"');

    const bandGuardPartial = readFileSync(path.join(themeDir, 'partials/home/band-guard.hbs'), 'utf8');
    for (const [rel, src] of [
        ['partials/guard/safe-url.hbs', safeUrlPartial],
        ['partials/home/band-guard.hbs', bandGuardPartial],
    ]) {
        const bsIdx = src.indexOf("'\\'");
        assert.ok(bsIdx !== -1, `${rel} must contain single-quoted '\\' backslash guard`);
        assert.equal(src.slice(bsIdx + 3).includes("'"), false, `${rel} must have zero apostrophes/single quotes after '\\'`);
    }

    const bandPartial = readFileSync(path.join(themeDir, 'partials/home/band.hbs'), 'utf8');
    const getIdx = bandPartial.indexOf('{{#get "posts"');
    assert.ok(getIdx > 0, 'band.hbs must contain {{#get "posts"}}');
    const beforeGet = bandPartial.slice(0, getIdx);
    for (const token of [`'"'`, `"'"`, `","`, `"["`, `"]"`, `"+"`, `":"`, `" "`, `"("`, `")"`, `"~"`, `"\t"`, `"\n"`, `"\r"`, '"~^" "-"', 'home/band-guard']) {
        assert.ok(beforeGet.includes(token), `band.hbs must guard slug against ${JSON.stringify(token)} before {{#get}}`);
    }

    const overlayJs = readFileSync(path.join(themeDir, 'assets/js/modules/overlay.js'), 'utf8');
    assert.match(overlayJs, /\bnew Map\(\)/, 'overlay.js must use new Map() for its registry');

    const postBodyHbs = readFileSync(path.join(themeDir, 'partials/post/body.hbs'), 'utf8');
    assert.match(postBodyHbs, /\{\{#contentFor "head_meta"\}\}[\s\S]*<meta name="fediverse:creator" content="\{\{description\}\}" \/>[\s\S]*\{\{\/contentFor\}\}/);
    assert.match(postBodyHbs, /#fediverse-/);

    const jsDir = path.join(themeDir, 'assets/js');
    const checkNoFediverseJs = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) checkNoFediverseJs(full);
            else if (entry.name.endsWith('.js')) {
                const src = readFileSync(full, 'utf8');
                assert.equal(/fediverse|mastodon/i.test(src), false, `${entry.name} must stay free of Fediverse client JS`);
            }
        }
    };
    checkNoFediverseJs(jsDir);
});

test('brand extension points use native Ghost Light/Dark settings and clone end-mark without innerHTML', () => {
    const logoHbs = readFileSync(path.join(themeDir, 'partials/site/logo.hbs'), 'utf8').replace(/\{\{!--[\s\S]*?--\}\}/g, '');
    assert.match(logoHbs, /@site\.logo/);
    assert.match(logoHbs, /@custom\.dark_logo/);
    assert.match(logoHbs, /logo--light/);
    assert.match(logoHbs, /logo--dark/);
    assert.match(logoHbs, /<img\b[^>]*class="logo logo--img/);
    assert.match(logoHbs, /<span\b[^>]*class="logo logo--wordmark[^>]*>\{\{@site\.title\}\}<\/span>/);
    assert.equal(/<svg\b/i.test(logoHbs), false, 'default logo.hbs must not hardcode an inline SVG');

    const endMarkHbs = readFileSync(path.join(themeDir, 'partials/post/end-mark.hbs'), 'utf8').replace(/\{\{!--[\s\S]*?--\}\}/g, '');
    assert.match(endMarkHbs, /@custom\.end_mark/);
    assert.match(endMarkHbs, /@custom\.dark_end_mark/);
    assert.match(endMarkHbs, /end-mark__img--light/);
    assert.match(endMarkHbs, /end-mark__img--dark/);
    assert.match(endMarkHbs, /<span class="end-mark__glyph[^>]*aria-hidden="true">∗<\/span>/);
    assert.equal(/<svg\b/i.test(endMarkHbs), false, 'default end-mark.hbs must not hardcode an inline SVG');

    const postCss = readFileSync(path.join(themeDir, 'assets/css/layouts/post.css'), 'utf8');
    assert.match(postCss, /\.end-mark svg\s*\{\s*fill:\s*var\(--color-accent\);\s*\}/, 'keep .end-mark svg fill rule for infra transition');

    const postBody = readFileSync(path.join(themeDir, 'partials/post/body.hbs'), 'utf8');
    assert.match(postBody, /<template id="cisma-end-mark">\{\{>\s*"post\/end-mark"\}\}<\/template>/, 'post/body.hbs must emit #cisma-end-mark template');
    for (const rel of ['post.hbs', 'custom-masthead.hbs']) {
        const src = readFileSync(path.join(themeDir, rel), 'utf8');
        assert.ok(src.includes('{{> "post/body"}}'), `${rel} must delegate to post/body`);
    }

    const postParser = readFileSync(path.join(themeDir, 'assets/js/modules/post-parser.js'), 'utf8');
    assert.equal(/\binnerHTML\b/.test(postParser), false, 'post-parser.js must not use innerHTML');
    assert.equal(/\bEND_MARK_SVG\b/.test(postParser), false, 'post-parser.js must not embed END_MARK_SVG');
});

test('CI and release workflows enforce timeouts, PR concurrency, short retention, audit, provenance, and strict checksums', () => {
    const npmrc = readFileSync(path.join(root, '.npmrc'), 'utf8');
    assert.match(npmrc, /^ignore-scripts=true$/m);

    const ci = readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
    assert.match(ci, /^\s+timeout-minutes:\s*15\b/m);
    assert.match(ci, /^\s+concurrency:\s*\n\s+group:\s*ci-\$\{\{\s*github\.workflow\s*\}\}-\$\{\{\s*github\.event\.pull_request\.number\s*\|\|\s*github\.ref\s*\}\}\s*\n\s+cancel-in-progress:\s*\$\{\{\s*github\.event_name\s*==\s*'pull_request'\s*\}\}/m);
    assert.match(ci, /npm audit --omit=dev --audit-level=high/);
    const retentions = [...ci.matchAll(/retention-days:\s*(\d+)/g)].map((m) => Number(m[1]));
    assert.deepEqual(retentions, [7]);

    const release = readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8');
    const timeouts = [...release.matchAll(/^\s+timeout-minutes:\s*(\d+)\b/gm)].map((m) => Number(m[1]));
    assert.deepEqual(timeouts, [10]);
    assert.match(release, /^permissions:\n  contents: read\n/m, 'top-level release.yml permissions must stay read-only');
    assert.match(release, /id-token:\s*write/, 'release job must grant id-token: write');
    assert.match(release, /attestations:\s*write/, 'release job must grant attestations: write');
    assert.match(
        release,
        /uses:\s*actions\/attest@1e69f48acb82d1966a394da916b4c1698aa569d6\s*#\s*v4\.2\.2\s*\n\s+with:\s*\n\s+subject-path:\s*dist\/cisma\.zip/,
    );
    assert.match(release, /printf '%s  dist\/cisma\.zip\\n' "\$EXPECTED_SHA" \| sha256sum --strict -c -/);
    assert.match(release, /echo "version=\$\{repo_ver\}" >> "\$GITHUB_OUTPUT"/);
    const releaseBody = release.replace(/^\s*#.*$/gm, '');
    assert.equal(
        [...releaseBody.matchAll(/theme\/package\.json/g)].length,
        1,
        'release.yml must read theme/package.json once and reuse steps.verify.outputs.version',
    );
    assert.match(release, /VERSION:\s*\$\{\{\s*steps\.verify\.outputs\.version\s*\}\}/);
    assert.match(release, /--prerelease/);
    assert.equal(release.includes('action-deploy-theme'), false, 'release.yml must not upload directly via Ghost Admin API');
    assert.equal(release.includes('GHOST_ADMIN_API_KEY'), false, 'release.yml must not require Ghost Admin API secrets');
});

test('translation provenance and structured metadata partials enforce URL guards, escaping, and SafeString contracts', () => {
    const provLink = readFileSync(path.join(themeDir, 'partials/post/provenance-link.hbs'), 'utf8');
    const prov = readFileSync(path.join(themeDir, 'partials/post/provenance.hbs'), 'utf8');
    const headSd = readFileSync(path.join(themeDir, 'partials/post/head-structured-data.hbs'), 'utf8');

    for (const [rel, src] of [
        ['partials/post/provenance-link.hbs', provLink],
        ['partials/post/head-structured-data.hbs', headSd],
    ]) {
        assert.ok(src.includes('guard/safe-url'), `${rel} must delegate URL validation to guard/safe-url`);
    }

    assert.match(provLink, /rel="noopener noreferrer"/, 'provenance-link.hbs must mark links rel="noopener noreferrer"');
    assert.equal(/\{\{\{/.test(prov), false, 'provenance.hbs must contain zero triple-brace expressions');
    assert.equal(/\{\{\{/.test(headSd), false, 'head-structured-data.hbs must contain zero triple-brace expressions');
    assert.equal(/\{\{json\s+\((?:url|date)\b/.test(headSd), false, 'head-structured-data.hbs must not pass SafeString url/date helpers to {{json}}');
    assert.ok(headSd.includes('post/if-translation'), 'head-structured-data.hbs must use post/if-translation');

    const postBody = readFileSync(path.join(themeDir, 'partials/post/body.hbs'), 'utf8');
    assert.ok(
        postBody.includes('{{> "post/head-structured-data" post_url=(url absolute="true")}}'),
        'post/body.hbs must invoke post/head-structured-data with post_url',
    );

    const header = readFileSync(path.join(themeDir, 'partials/post/header.hbs'), 'utf8');
    assert.ok(header.includes('{{> "post/provenance"}}'), 'partials/post/header.hbs must delegate #fonte-* rendering to post/provenance');
});
