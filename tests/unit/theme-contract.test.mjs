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
    assert.equal(pkg.engines.ghost, '>=6.20.0');
    assert.deepEqual(pkg.config.image_sizes.icon, { width: 180, height: 180 });
    const keys = Object.keys(pkg.config.custom);
    assert.equal(keys.length, 19);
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

    for (const [rel, expectedCall] of [
        ['partials/site/footer.hbs', '{{> "site/mastodon-link" value=@site.mastodon class="site-footer__mastodon"}}'],
        ['partials/site/drawer.hbs', '{{> "site/mastodon-link" value=@site.mastodon class="drawer__mastodon"}}'],
        ['author.hbs', '{{> "site/mastodon-link" value=mastodon}}'],
        ['author.hbs', '{{> "site/website-link" value=website}}'],
    ]) {
        const src = readFileSync(path.join(themeDir, rel), 'utf8');
        assert.ok(src.includes(expectedCall), `${rel} must delegate to ${expectedCall}`);
    }

    const mastodonPartial = readFileSync(path.join(themeDir, 'partials/site/mastodon-link.hbs'), 'utf8');
    assert.match(mastodonPartial, /social_url\s+type="mastodon"/, 'mastodon-link.hbs must use {{social_url type="mastodon"}}');
    assert.match(mastodonPartial, /rel="me noopener"/, 'mastodon-link.hbs must mark Mastodon links rel="me noopener"');
    assert.match(mastodonPartial, /"~\^"\s+"https:\/\/"/, 'mastodon-link.hbs must guard Mastodon URLs with https://');
    assert.match(mastodonPartial, /"="\s+"https:\/\/"/, 'mastodon-link.hbs must reject bare https://');
    assert.match(mastodonPartial, /"~\^"\s+"https:\/\/\/"/, 'mastodon-link.hbs must reject triple-slash https:///');
    assert.match(mastodonPartial, /"~\^"\s+"\/"/, 'mastodon-link.hbs must reject leading slash (// and /\\)');
    assert.match(mastodonPartial, /"~"\s+"\/\/"/, 'mastodon-link.hbs must reject embedded //');
    assert.match(mastodonPartial, /"~"\s+" "/, 'mastodon-link.hbs must reject spaces');
    assert.match(mastodonPartial, /"~"\s+"\t"/, 'mastodon-link.hbs must reject literal tabs');
    assert.match(mastodonPartial, /"~"\s+"\n"/, 'mastodon-link.hbs must reject literal newlines');
    assert.match(mastodonPartial, /"~"\s+"\r"/, 'mastodon-link.hbs must reject literal carriage returns');
    assert.match(mastodonPartial, /\{\{t "Mastodon"\}\}/, 'mastodon-link.hbs must use {{t "Mastodon"}}');

    const websitePartial = readFileSync(path.join(themeDir, 'partials/site/website-link.hbs'), 'utf8');
    assert.match(websitePartial, /rel="noopener noreferrer"/, 'website-link.hbs must mark links rel="noopener noreferrer"');
    assert.match(websitePartial, /"~"\s+" "/, 'website-link.hbs must reject spaces');
    assert.match(websitePartial, /"~"\s+"\t"/, 'website-link.hbs must reject literal tabs');
    assert.match(websitePartial, /"~"\s+"\n"/, 'website-link.hbs must reject literal newlines');
    assert.match(websitePartial, /"~"\s+"\r"/, 'website-link.hbs must reject literal carriage returns');
    assert.match(websitePartial, /"="\s+"https:\/\/"/, 'website-link.hbs must reject bare https://');
    assert.match(websitePartial, /"="\s+"http:\/\/"/, 'website-link.hbs must reject bare http://');
    assert.match(websitePartial, /"~\^"\s+"https:\/\/\/"/, 'website-link.hbs must reject triple-slash https:///');
    assert.match(websitePartial, /"~\^"\s+"http:\/\/\/"/, 'website-link.hbs must reject triple-slash http:///');

    const bandGuardPartial = readFileSync(path.join(themeDir, 'partials/home/band-guard.hbs'), 'utf8');
    for (const [rel, src] of [
        ['partials/site/mastodon-link.hbs', mastodonPartial],
        ['partials/home/band-guard.hbs', bandGuardPartial],
        ['partials/site/website-link.hbs', websitePartial],
    ]) {
        const bsIdx = src.indexOf("'\\'");
        assert.ok(bsIdx !== -1, `${rel} must contain single-quoted '\\' backslash guard`);
        assert.equal(src.slice(bsIdx + 3).includes("'"), false, `${rel} must have zero apostrophes/single quotes after '\\'`);
    }

    const bandPartial = readFileSync(path.join(themeDir, 'partials/home/band.hbs'), 'utf8');
    const getIdx = bandPartial.indexOf('{{#get "posts"');
    assert.ok(getIdx > 0, 'band.hbs must contain {{#get "posts"}}');
    const beforeGet = bandPartial.slice(0, getIdx);
    for (const token of [`'"'`, `"'"`, `","`, `"["`, `"]"`, `"+"`, `":"`, `" "`, `"("`, `")"`, `"~"`, `"\t"`, `"\n"`, `"\r"`, 'home/band-guard']) {
        assert.ok(beforeGet.includes(token), `band.hbs must guard slug against ${JSON.stringify(token)} before {{#get}}`);
    }

    const overlayJs = readFileSync(path.join(themeDir, 'assets/js/modules/overlay.js'), 'utf8');
    assert.match(overlayJs, /\bnew Map\(\)/, 'overlay.js must use new Map() for its registry');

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

test('brand extension points ship generic defaults and clone end-mark without innerHTML', () => {
    const logoHbs = readFileSync(path.join(themeDir, 'partials/site/logo.hbs'), 'utf8').replace(/\{\{!--[\s\S]*?--\}\}/g, '');
    assert.match(logoHbs, /\{\{#if @site\.logo\}\}/);
    assert.match(logoHbs, /<img\b[^>]*class="logo logo--img/);
    assert.match(logoHbs, /src="\{\{@site\.logo\}\}"/);
    assert.match(logoHbs, /<span\b[^>]*class="logo logo--wordmark[^>]*>\{\{@site\.title\}\}<\/span>/);
    assert.equal(/<svg\b/i.test(logoHbs), false, 'default logo.hbs must not hardcode an inline SVG');

    const endMarkHbs = readFileSync(path.join(themeDir, 'partials/post/end-mark.hbs'), 'utf8').replace(/\{\{!--[\s\S]*?--\}\}/g, '');
    assert.equal(endMarkHbs.trim(), '<span class="end-mark__glyph" aria-hidden="true">∗</span>');
    assert.equal(/<svg\b/i.test(endMarkHbs), false, 'default end-mark.hbs must not hardcode an inline SVG');

    for (const rel of ['post.hbs', 'custom-masthead.hbs']) {
        const src = readFileSync(path.join(themeDir, rel), 'utf8');
        assert.match(src, /<template id="cisma-end-mark">\{\{>\s*"post\/end-mark"\}\}<\/template>/, `${rel} must emit #cisma-end-mark template`);
    }

    const postParser = readFileSync(path.join(themeDir, 'assets/js/modules/post-parser.js'), 'utf8');
    assert.equal(/\binnerHTML\b/.test(postParser), false, 'post-parser.js must not use innerHTML');
    assert.equal(/\bEND_MARK_SVG\b/.test(postParser), false, 'post-parser.js must not embed END_MARK_SVG');
});

test('CI and release workflows enforce timeouts, PR concurrency, short retention, and strict checksums', () => {
    const ci = readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
    assert.match(ci, /^\s+timeout-minutes:\s*15\b/m);
    assert.match(ci, /^\s+concurrency:\s*\n\s+group:\s*ci-\$\{\{\s*github\.workflow\s*\}\}-\$\{\{\s*github\.event\.pull_request\.number\s*\|\|\s*github\.ref\s*\}\}\s*\n\s+cancel-in-progress:\s*\$\{\{\s*github\.event_name\s*==\s*'pull_request'\s*\}\}/m);
    const retentions = [...ci.matchAll(/retention-days:\s*(\d+)/g)].map((m) => Number(m[1]));
    assert.deepEqual(retentions, [7]);

    const release = readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8');
    const timeouts = [...release.matchAll(/^\s+timeout-minutes:\s*(\d+)\b/gm)].map((m) => Number(m[1]));
    assert.deepEqual(timeouts, [10]);
    assert.match(release, /printf '%s  dist\/cisma\.zip\\n' "\$EXPECTED_SHA" \| sha256sum --strict -c -/);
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
        assert.match(src, /"~"\s+" "/, `${rel} must reject spaces`);
        assert.match(src, /"~"\s+"\t"/, `${rel} must reject literal tabs`);
        assert.match(src, /"~"\s+"\n"/, `${rel} must reject literal newlines`);
        assert.match(src, /"~"\s+"\r"/, `${rel} must reject literal carriage returns`);
        assert.match(src, /"="\s+"https:\/\/"/, `${rel} must reject bare https://`);
        assert.match(src, /"~\^"\s+"https:\/\/\/"/, `${rel} must reject triple-slash https:///`);
        assert.match(src, /"~\^"\s+"https:\/\/"/, `${rel} must require https://`);
        const bsIdx = src.indexOf("'\\'");
        assert.ok(bsIdx !== -1, `${rel} must contain single-quoted '\\' backslash guard`);
        assert.equal(src.slice(bsIdx + 3).includes("'"), false, `${rel} must have zero apostrophes/single quotes after '\\'`);
    }

    assert.match(provLink, /rel="noopener noreferrer"/, 'provenance-link.hbs must mark links rel="noopener noreferrer"');
    assert.equal(/\{\{\{/.test(prov), false, 'provenance.hbs must contain zero triple-brace expressions');
    assert.equal(/\{\{\{/.test(headSd), false, 'head-structured-data.hbs must contain zero triple-brace expressions');
    assert.equal(/\{\{json\s+\((?:url|date)\b/.test(headSd), false, 'head-structured-data.hbs must not pass SafeString url/date helpers to {{json}}');

    for (const rel of ['post.hbs', 'custom-masthead.hbs']) {
        const src = readFileSync(path.join(themeDir, rel), 'utf8');
        assert.ok(
            src.includes('{{> "post/head-structured-data" post_url=(url absolute="true")}}'),
            `${rel} must invoke post/head-structured-data with post_url`,
        );
    }

    const header = readFileSync(path.join(themeDir, 'partials/post/header.hbs'), 'utf8');
    assert.ok(header.includes('{{> "post/provenance"}}'), 'partials/post/header.hbs must delegate #fonte-* rendering to post/provenance');
});
