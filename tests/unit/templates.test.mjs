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
test('site/logo.hbs renders all 4 Light/Dark combinations cleanly with optional class', () => {
    const lightUrl = 'https://cisma.test/content/images/logo-light.svg';
    const darkUrl = 'https://cisma.test/content/images/logo-dark.svg';
    const render = (site, custom, cls = 'hd__mark') => renderGhostTemplate('partials/site/logo.hbs', {
        site: { title: 'Gazeta', ...site },
        custom,
        data: cls ? { class: cls } : {},
    }).replace(/<!--[\s\S]*?-->/g, '').trim();

    assert.equal(
        render({ logo: lightUrl }, { dark_logo: darkUrl }),
        `<img class="logo logo--img logo--light hd__mark" src="${lightUrl}" alt="" aria-hidden="true" />\n    <img class="logo logo--img logo--dark hd__mark" src="${darkUrl}" alt="" aria-hidden="true" />`,
    );
    assert.equal(
        render({ logo: lightUrl }, {}),
        `<img class="logo logo--img hd__mark" src="${lightUrl}" alt="" aria-hidden="true" />`,
    );
    assert.equal(
        render({}, { dark_logo: darkUrl }),
        `<span class="logo logo--wordmark logo--light hd__mark" aria-hidden="true">Gazeta</span>\n    <img class="logo logo--img logo--dark hd__mark" src="${darkUrl}" alt="" aria-hidden="true" />`,
    );
    assert.equal(
        render({}, {}),
        '<span class="logo logo--wordmark hd__mark" aria-hidden="true">Gazeta</span>',
    );
    assert.equal(
        render({}, {}, ''),
        '<span class="logo logo--wordmark" aria-hidden="true">Gazeta</span>',
    );
});

test('post/end-mark.hbs renders all 4 Light/Dark combinations cleanly', () => {
    const lightUrl = 'https://cisma.test/content/images/mark-light.svg';
    const darkUrl = 'https://cisma.test/content/images/mark-dark.svg';
    const render = (custom) => renderGhostTemplate('partials/post/end-mark.hbs', { custom }).trim();

    assert.equal(
        render({ end_mark: lightUrl, dark_end_mark: darkUrl }),
        `<img class="end-mark__img end-mark__img--light" src="${lightUrl}" alt="" aria-hidden="true" /><img class="end-mark__img end-mark__img--dark" src="${darkUrl}" alt="" aria-hidden="true" />`,
    );
    assert.equal(
        render({ end_mark: lightUrl }),
        `<img class="end-mark__img" src="${lightUrl}" alt="" aria-hidden="true" />`,
    );
    assert.equal(
        render({ dark_end_mark: darkUrl }),
        `<span class="end-mark__glyph end-mark__img--light" aria-hidden="true">∗</span><img class="end-mark__img end-mark__img--dark" src="${darkUrl}" alt="" aria-hidden="true" />`,
    );
    assert.equal(
        render({}),
        '<span class="end-mark__glyph" aria-hidden="true">∗</span>',
    );
});

test('page.hbs, author-avatar.hbs, opening.hbs, post/body.hbs, newsletter-box.hbs, and default/error enforce retired-option defaults', () => {
    const sobrePage = renderGhostTemplate('page.hbs', {
        layout: 'default.hbs',
        data: { page: { slug: 'sobre', title: 'Sobre' } },
    });
    assert.ok(sobrePage.includes('data-header="reading"'), 'slug="sobre" must not override header_mode to masthead');
    assert.ok(!sobrePage.includes('data-theme-default'), 'default.hbs must omit data-theme-default');
    assert.ok(sobrePage.includes('id="reading-progress"'), 'default.hbs must always render reading-progress');

    const errorHtml = renderGhostTemplate('error.hbs', { data: { statusCode: 500 } });
    assert.ok(!errorHtml.includes('data-theme-default'), 'error.hbs must omit data-theme-default');

    const avatarWithPhoto = renderGhostTemplate('partials/post/author-avatar.hbs', {
        data: { name: 'Maria Silva', profile_image: 'https://cisma.test/maria.jpg', initials_class: 'author-box__initials' },
    });
    assert.ok(avatarWithPhoto.includes('<img') && avatarWithPhoto.includes('src="https://cisma.test/maria.jpg"'));

    const avatarNoPhoto = renderGhostTemplate('partials/post/author-avatar.hbs', {
        data: { name: 'Maria Silva', initials_class: 'author-box__initials' },
    });
    assert.ok(!avatarNoPhoto.includes('<img'));
    assert.ok(avatarNoPhoto.includes('<span class="author-box__initials" aria-hidden="true">MS</span>'));

    const openingHtml = renderGhostTemplate('partials/home/opening.hbs', {
        custom: { opening_layout: 'Classic' },
        data: { posts: [{ id: '1', title: 'Manchete', url: '/m/' }] },
    });
    assert.ok(openingHtml.includes('home-top--fullscreen'), 'opening.hbs must always render fullscreen layout');
    assert.ok(!openingHtml.includes('home-top--classic'));

    const postHtml = renderGhostTemplate('post.hbs', {
        context: ['post'],
        data: { post: { title: 'Post', url: 'https://cisma.test/post/', authors: [{ name: 'Ana', url: '/autor/ana/' }], tags: [] } },
    });
    assert.ok(postHtml.includes('class="article-content gh-content has-dropcap"'), 'post/body.hbs must always apply has-dropcap');

    const newsletterHtml = renderGhostTemplate('partials/site/newsletter-box.hbs', {
        custom: { signup_heading: 'Custom Admin Heading' },
    });
    assert.ok(!newsletterHtml.includes('Custom Admin Heading'), 'newsletter-box.hbs must ignore retired signup_heading');
});

test('section/if-section.hbs dynamically matches @custom.band_1..5 and rejects unconfigured or empty slugs', () => {
    const { hbs } = createGhostHandlebars();
    const bySection = hbs.compile('{{#> "section/if-section" section_slug=section_slug}}MATCH{{/section/if-section}}');
    const byPrimary = hbs.compile('{{#> "section/if-section"}}MATCH{{/section/if-section}}');
    const bands = {
        band_1: 'politics',
        band_2: 'science',
        band_3: 'essays',
        band_4: 'cinema',
        band_5: 'books',
    };

    for (const slug of Object.values(bands)) {
        assert.equal(bySection({ section_slug: slug }, { data: { custom: bands } }), 'MATCH', `section_slug=${slug}`);
        assert.equal(byPrimary({ primary_tag: { slug } }, { data: { custom: bands } }), 'MATCH', `primary_tag.slug=${slug}`);
    }

    for (const rejected of ['pol', 'brasil', 'mundo', 'esquerda', 'teoria-e-historia', 'cultura', '']) {
        assert.equal(bySection({ section_slug: rejected }, { data: { custom: bands } }), '', `unconfigured section_slug=${rejected}`);
        assert.equal(byPrimary({ primary_tag: { slug: rejected } }, { data: { custom: bands } }), '', `unconfigured primary_tag.slug=${rejected}`);
    }

    const emptyBands = { band_1: '', band_2: '', band_3: '', band_4: '', band_5: '' };
    assert.equal(bySection({ section_slug: '' }, { data: { custom: emptyBands } }), '');
    assert.equal(byPrimary({ primary_tag: { slug: '' } }, { data: { custom: emptyBands } }), '');
    assert.equal(byPrimary({ primary_tag: null }, { data: { custom: emptyBands } }), '');
    assert.equal(byPrimary({}, { data: { custom: {} } }), '');
    assert.equal(byPrimary({ primary_tag: { slug: 'politics' } }, { data: { custom: emptyBands } }), '');
});

test('footer.hbs and newsletter-box.hbs render genericized i18n labels in pt-BR and en', () => {
    const footerPt = renderGhostTemplate('partials/site/footer.hbs', { lang: 'pt-BR', site: { title: 'Gazeta', url: 'https://gazeta.test' } });
    const footerEn = renderGhostTemplate('partials/site/footer.hbs', { lang: 'en', site: { title: 'Gazeta', url: 'https://gazeta.test' } });
    assert.ok(footerPt.includes('<h2 class="site-footer__heading">Sobre</h2>'));
    assert.ok(footerEn.includes('<h2 class="site-footer__heading">About</h2>'));
    assert.equal(/cisma/i.test(footerPt), false);
    assert.equal(/cisma/i.test(footerEn), false);

    const newsPt = renderGhostTemplate('partials/site/newsletter-box.hbs', { lang: 'pt-BR' });
    const newsEn = renderGhostTemplate('partials/site/newsletter-box.hbs', { lang: 'en' });
    assert.ok(newsPt.includes('<h2 class="newsletter-box__title">Receba novos textos por e-mail</h2>'));
    assert.ok(newsEn.includes('<h2 class="newsletter-box__title">Get new articles in your inbox</h2>'));
    assert.equal(/cisma/i.test(newsPt), false);
    assert.equal(/cisma/i.test(newsEn), false);
});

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
