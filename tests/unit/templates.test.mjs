// Layer 1 unit tests for browserless SSR Ghost templates and partials rendered via Handlebars 4.7.10.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, createGhostHandlebars, renderGhostTemplate } from '../helpers/ghost-hbs.mjs';

/* --- Fediverse creator meta tag --- */
test('Fediverse Phase 1: post.hbs emits SSR <meta name="fediverse:creator"> into default.hbs head_meta slot for valid #fediverse-* internal tags', () => {
    const renderPost = (tags) => renderGhostTemplate('post.hbs', {
        layout: 'default.hbs',
        context: ['post'],
        data: {
            post: {
                title: 'Artigo de teste',
                url: 'https://cisma.test/artigo/',
                authors: [{ name: 'Maria Silva', url: '/autor/maria-silva/' }],
                tags,
            },
        },
    });

    const withValid = renderPost([
        { name: 'Mundo', visibility: 'public' },
        { name: '#fediverse-maria', visibility: 'internal', description: '@maria@mastodon.social' },
    ]);
    assert.ok(withValid.includes('<meta name="fediverse:creator" content="@maria@mastodon.social" />'));
    assert.ok(withValid.indexOf('built/prefs.js') < withValid.indexOf('fediverse:creator'));
    assert.ok(withValid.indexOf('fediverse:creator') < withValid.indexOf('built/main.js'));

    const withMultipleAndQuote = renderPost([
        { name: '#fediverse-a', visibility: 'internal', description: '@a@one.example' },
        { name: '#fediverse-b', visibility: 'internal', description: '@b@two.example"onclick="x' },
    ]);
    assert.ok(withMultipleAndQuote.includes('<meta name="fediverse:creator" content="@a@one.example" />'));
    assert.ok(withMultipleAndQuote.includes('<meta name="fediverse:creator" content="@b@two.example&quot;onclick&#x3D;&quot;x" />'));

    for (const invalidTags of [
        [{ name: 'Mundo', visibility: 'public', description: '@public@mastodon.social' }],
        [{ name: '#fediverse-empty', visibility: 'internal', description: '' }],
        [{ name: '#fediverse-noat', visibility: 'internal', description: 'user@mastodon.social' }],
        [{ name: '#fediverse-nodot', visibility: 'internal', description: '@incomplete' }],
        [{ name: '#fediverse-bare', visibility: 'internal', description: '@.' }],
        [{ name: '#fediverse-space', visibility: 'internal', description: '@b@two.example" onclick="x' }],
        [{ name: '#fediverse-tab', visibility: 'internal', description: '@a\t@one.example' }],
        [{ name: '#fediverse-lf', visibility: 'internal', description: '@a\n@one.example' }],
        [{ name: '#fediverse-cr', visibility: 'internal', description: '@a\r@one.example' }],
        [{ name: '#fonte-ingles', visibility: 'internal', description: '@ignored@mastodon.social' }],
    ]) {
        assert.ok(!renderPost(invalidTags).includes('fediverse:creator'));
    }
});

/* --- Analytics gating --- */
test('GoatCounter script is emitted for production/localhost-prefix domains and omitted on localhost/127.0.0.1/[::1] in default.hbs and error.hbs', () => {
    for (const tpl of ['default.hbs', 'error.hbs']) {
        for (const prodUrl of ['https://cisma.blog', 'https://localhost-news.example']) {
            const prod = renderGhostTemplate(tpl, { site: { url: prodUrl } });
            assert.ok(prod.includes(`<script data-goatcounter="${prodUrl}/count" async src="/count.js"></script>`), `${tpl} ${prodUrl}`);
            assert.ok(prod.indexOf('</body>') > prod.indexOf('data-goatcounter'), `${tpl} before </body>`);
            if (tpl === 'default.hbs') {
                assert.ok(prod.indexOf('data-goatcounter') > prod.indexOf('</main>'), 'outside #swup');
            }
        }

        for (const localUrl of ['http://localhost', 'http://localhost:2368', 'http://localhost/blog', 'http://127.0.0.1', 'http://127.0.0.1:2368', 'http://[::1]:2368', 'https://[::1]']) {
            const local = renderGhostTemplate(tpl, { site: { url: localUrl } });
            assert.ok(!local.includes('data-goatcounter'), `${tpl} ${localUrl}`);
            assert.ok(!local.includes('/count.js'), `${tpl} ${localUrl}`);
        }
    }
});

/* --- Brand extension points --- */
test('brand extension point: post.hbs and custom-masthead.hbs emit #cisma-end-mark with default glyph and respect partial overrides', () => {
    const defaultEndMark = readFileSync(path.join(ROOT, 'theme/partials/post/end-mark.hbs'), 'utf8');
    const customEndMark = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M0 0h10v10H0z"/></svg>';
    const postData = { post: { title: 'Post', url: 'https://cisma.test/post/', authors: [{ name: 'Ana', url: '/autor/ana/' }], tags: [] } };

    for (const tpl of ['post.hbs', 'custom-masthead.hbs']) {
        const renderedDefault = renderGhostTemplate(tpl, {
            context: ['post'],
            data: postData,
            partials: { 'post/end-mark': defaultEndMark },
        });
        assert.ok(renderedDefault.includes('<template id="cisma-end-mark">'), `${tpl} default`);
        assert.ok(renderedDefault.includes('<span class="end-mark__glyph" aria-hidden="true">∗</span>'), `${tpl} default`);

        const renderedOverride = renderGhostTemplate(tpl, {
            context: ['post'],
            data: postData,
            partials: { 'post/end-mark': customEndMark },
        });
        assert.ok(renderedOverride.includes(`<template id="cisma-end-mark">${customEndMark}</template>`), `${tpl} override`);
    }
});

/* --- NQL and template guards --- */
test('home/band.hbs guards slug against NQL metacharacters before running {{#get "posts"}}', () => {
    const runBand = (slug) => {
        const filters = [];
        renderGhostTemplate('partials/home/band.hbs', {
            data: { slug, format: 'Titles only', exclude: 'abc123' },
            helpers: {
                get(resource, options) {
                    filters.push({ resource, filter: options?.hash?.filter });
                    return '';
                },
            },
        });
        return filters;
    };

    // Ghost's {{#get}} helper receives the raw filter string and interpolates {{...}} itself.
    assert.deepEqual(runBand('teoria-e-historia'), [
        { resource: 'posts', filter: 'primary_tag:{{slug}}+id:-[{{exclude}}]' },
    ]);

    for (const badSlug of [
        '-brasil',
        'a"b',
        "a'b",
        'a,b',
        'a[b',
        'a]b',
        'a+b',
        'a:b',
        'a b',
        'brasil\\x',
        'brasil\\\\x',
        'brasil)',
        'brasil(',
        'brasil~',
        'brasil\tx',
        'brasil\nx',
        'brasil\rx',
    ]) {
        assert.deepEqual(runBand(badSlug), [], `slug=${badSlug}`);
    }

    // band_index prevents duplicate section IDs when two bands share a slug; omitting it preserves id="band-{slug}".
    const renderBandHtml = (bandIndex) => renderGhostTemplate('partials/home/band.hbs', {
        data: { ...(bandIndex ? { band_index: bandIndex } : {}), slug: 'brasil', format: 'Titles only', exclude: 'abc123' },
        helpers: {
            get(resource, options) {
                return options.fn({ band: [{ title: 'T', url: '/t/', primary_tag: { name: 'Brasil', url: '/categoria/brasil/' } }] }, { blockParams: [[{ title: 'T', url: '/t/', primary_tag: { name: 'Brasil', url: '/categoria/brasil/' } }]] });
            },
        },
        partials: { 'feed/card': '' },
    });
    assert.ok(renderBandHtml('2').includes('id="band-2-brasil"'));
    assert.ok(renderBandHtml('2').includes('aria-labelledby="band-2-brasil"'));
    assert.ok(renderBandHtml(null).includes('id="band-brasil"'));
    assert.ok(renderBandHtml(null).includes('aria-labelledby="band-brasil"'));
});

test('guard/safe-url.hbs accepts only safe https/http URLs without whitespace, backslashes, or triple slashes', () => {
    const { hbs } = createGhostHandlebars();
    const renderHttpsOnly = hbs.compile('{{#> "guard/safe-url" href=href fallback="FALLBACK"}}OK:{{href}}{{/guard/safe-url}}');
    const renderAllowHttp = hbs.compile('{{#> "guard/safe-url" href=href allow_http=true}}OK:{{href}}{{/guard/safe-url}}');

    assert.equal(renderHttpsOnly({ href: 'https://example.org' }), 'OK:https://example.org');
    assert.equal(renderHttpsOnly({ href: 'http://example.org' }), 'FALLBACK');
    assert.equal(renderAllowHttp({ href: 'https://example.org' }), 'OK:https://example.org');
    assert.equal(renderAllowHttp({ href: 'http://example.org' }), 'OK:http://example.org');
    for (const bad of ['', '   ', 'https://', 'http://', 'https:///evil', 'http:///evil', 'https://\\evil', 'https://a b', 'https://\ta', 'https://\na', 'https://\ra', 'https://\va', 'https://\fa', 'javascript:alert(1)', '//evil.example']) {
        assert.equal(renderHttpsOnly({ href: bad }), 'FALLBACK', `https-only href=${JSON.stringify(bad)}`);
        assert.equal(renderAllowHttp({ href: bad }), '', `allow_http href=${JSON.stringify(bad)}`);
    }
});

test('post/if-translation.hbs matches internal #original-* tags and supports invert=true', () => {
    const { hbs } = createGhostHandlebars();
    const renderNormal = hbs.compile('{{#> "post/if-translation"}}YES{{/post/if-translation}}');
    const renderInvert = hbs.compile('{{#> "post/if-translation" invert=true}}YES{{/post/if-translation}}');

    assert.equal(renderNormal({ tags: [{ name: '#original-author', visibility: 'internal' }] }), 'YES');
    assert.equal(renderInvert({ tags: [{ name: '#original-author', visibility: 'internal' }] }), '');
    assert.equal(renderNormal({ tags: [{ name: '#note-original-draft', visibility: 'internal' }] }), '');
    assert.equal(renderInvert({ tags: [{ name: '#note-original-draft', visibility: 'internal' }] }), 'YES');
    assert.equal(renderNormal({ tags: [{ name: '#original-public', visibility: 'public' }] }), '');
    assert.equal(renderNormal({ tags: [] }), '');
    assert.equal(renderInvert({ tags: [] }), 'YES');
});

/* --- Accent contrast token --- */
test('default.hbs emits --color-btn-text via contrast_text_color for dark and light accent colors', () => {
    const darkAccent = renderGhostTemplate('default.hbs', { site: { accent_color: '#864343' } });
    assert.ok(darkAccent.includes('--color-accent: #864343;'));
    assert.ok(darkAccent.includes('--color-btn-text: #FFFFFF;'));

    const lightAccent = renderGhostTemplate('default.hbs', { site: { accent_color: '#F5E050' } });
    assert.ok(lightAccent.includes('--color-accent: #F5E050;'));
    assert.ok(lightAccent.includes('--color-btn-text: #15171A;'));
});
