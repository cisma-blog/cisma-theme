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
    assert.equal(pkg.engines.ghost, '>=6.0.0');
    assert.deepEqual(pkg.config.image_sizes.icon, { width: 180, height: 180 });
    const keys = Object.keys(pkg.config.custom);
    assert.equal(keys.length, 19);
    for (const [key, setting] of Object.entries(pkg.config.custom)) {
        assert.match(key, /^[a-z0-9_]+$/);
        if (setting.description) assert.ok(setting.description.length <= 100, `${key} description > 100 chars`);
        if (setting.type === 'select') assert.ok(setting.options.includes(setting.default), `${key} default not in options`);
    }
});

test('default.hbs preserves critical head ordering (prefs.js → font-preload → preload block → main.js → ghost_head → screen.css)', () => {
    const hbs = readFileSync(path.join(themeDir, 'default.hbs'), 'utf8');
    const iPrefs = hbs.indexOf('built/prefs.js');
    const iFontPreload = hbs.indexOf('{{> "font-preload"}}');
    const iPreload = hbs.indexOf('{{{block "preload"}}}');
    const iMain = hbs.indexOf('built/main.js');
    const iGhostHead = hbs.indexOf('{{ghost_head}}');
    const iCss = hbs.indexOf('built/screen.css');
    assert.ok(
        iPrefs > 0 && iPrefs < iFontPreload && iFontPreload < iPreload && iPreload < iMain && iMain < iGhostHead && iGhostHead < iCss,
        `unexpected head order: prefs=${iPrefs} fontPreload=${iFontPreload} preload=${iPreload} main=${iMain} ghost_head=${iGhostHead} css=${iCss}`,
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

    const card = readFileSync(path.join(themeDir, 'partials/feed/card.hbs'), 'utf8');
    assert.equal(card.includes('data-primary-tag'), false, 'unused data-primary-tag must not be emitted on cards');

    const post = readFileSync(path.join(themeDir, 'post.hbs'), 'utf8');
    assert.equal(post.includes('data-cite-translator'), false, 'duplicate data-cite-translator must not be emitted on posts');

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

    for (const rel of ['partials/site/footer.hbs', 'partials/site/drawer.hbs', 'author.hbs']) {
        const src = readFileSync(path.join(themeDir, rel), 'utf8');
        assert.match(src, /social_url\s+type="mastodon"/, `${rel} must use {{social_url type="mastodon"}}`);
        assert.match(src, /rel="me noopener"/, `${rel} must mark Mastodon links rel="me noopener"`);
        assert.match(src, /"~\^"\s+"https:\/\/"/, `${rel} must guard Mastodon URLs with https://`);
        assert.match(src, /\{\{t "Mastodon"\}\}/, `${rel} must use {{t "Mastodon"}}`);
    }

    const postHbs = readFileSync(path.join(themeDir, 'post.hbs'), 'utf8');
    assert.match(postHbs, /\{\{#contentFor "head_meta"\}\}[\s\S]*<meta name="fediverse:creator" content="\{\{description\}\}" \/>[\s\S]*\{\{\/contentFor\}\}/);
    assert.match(postHbs, /#fediverse-/);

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
