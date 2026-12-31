// Layer 2 synthetic component tests: SSR Mastodon/website guards, JSON-LD/Highwire metadata, provenance, and feed preloads.
import { test, expect } from './fixtures.js';
import { readFileSync } from 'node:fs';
import { renderGhostTemplate } from './render.js';

/* --- Fediverse and website URL guards --- */
test('Fediverse Phase 1: footer.hbs and drawer.hbs render guarded rel="me noopener" Mastodon link beside RSS only when @site.mastodon is set', async ({ page }) => {
    const cases = [
        { mastodon: null, expectedHref: null },
        { mastodon: '', expectedHref: null },
        { mastodon: '   ', expectedHref: null },
        { mastodon: '\t', expectedHref: null },
        { mastodon: ' mastodon.social/@cisma', expectedHref: null },
        { mastodon: 'mastodon.social/@a b', expectedHref: null },
        { mastodon: '/\\evil.example/@cisma', expectedHref: null },
        { mastodon: '\\evil.example/@cisma', expectedHref: null },
        { mastodon: '\\\\evil.example/@cisma', expectedHref: null },
        { mastodon: 'https://\\evil.example/@cisma', expectedHref: null },
        { mastodon: 'https://\\\\evil.example/@cisma', expectedHref: null },
        { mastodon: '\t//evil.example/@cisma', expectedHref: null },
        { mastodon: '\thttps://mastodon.social/@cisma', expectedHref: null },
        { mastodon: '\nhttps://mastodon.social/@cisma', expectedHref: null },
        { mastodon: 'mastodon.social/@cisma', expectedHref: 'https://mastodon.social/@cisma' },
        { mastodon: 'https://mastodon.social/@cisma', expectedHref: 'https://mastodon.social/@cisma' },
        { mastodon: 'http://insecure.example/@cisma', expectedHref: null },
        { mastodon: 'javascript:alert(1)', expectedHref: null },
        { mastodon: '//evil.example/@cisma', expectedHref: null },
    ];

    for (const { mastodon, expectedHref } of cases) {
        const footerHtml = renderGhostTemplate('partials/site/footer.hbs', { site: { mastodon } });
        const drawerHtml = renderGhostTemplate('partials/site/drawer.hbs', { site: { mastodon } });
        await page.setContent(`<body>${footerHtml}${drawerHtml}</body>`);

        for (const [scope, cls] of [['.site-footer', '.site-footer__mastodon'], ['.drawer', '.drawer__mastodon']]) {
            const link = page.locator(`${scope} ${cls}`);
            if (expectedHref) {
                await expect(link, `${scope} for ${mastodon}`).toHaveCount(1);
                await expect(link).toHaveText('Mastodon');
                await expect(link).toHaveAttribute('href', expectedHref);
                await expect(link).toHaveAttribute('rel', 'me noopener');
                await expect(link.locator('svg')).toHaveCount(0);
            } else {
                await expect(link, `${scope} for ${mastodon}`).toHaveCount(0);
            }
        }
    }
});

test('Fediverse Phase 1: author.hbs renders guarded rel="me noopener" Mastodon link only when author.mastodon is set (no site fallback)', async ({ page }) => {
    const cases = [
        { mastodon: null, expectedHref: null },
        { mastodon: '', expectedHref: null },
        { mastodon: '   ', expectedHref: null },
        { mastodon: '\t', expectedHref: null },
        { mastodon: ' social.example/@ana', expectedHref: null },
        { mastodon: 'social.example/@a na', expectedHref: null },
        { mastodon: '/\\evil.example/@ana', expectedHref: null },
        { mastodon: '\\evil.example/@ana', expectedHref: null },
        { mastodon: '\\\\evil.example/@ana', expectedHref: null },
        { mastodon: 'https://\\evil.example/@ana', expectedHref: null },
        { mastodon: 'https://\\\\evil.example/@ana', expectedHref: null },
        { mastodon: '\t//evil.example/@ana', expectedHref: null },
        { mastodon: '\thttps://social.example/@ana', expectedHref: null },
        { mastodon: '\nhttps://social.example/@ana', expectedHref: null },
        { mastodon: '\rhttps://social.example/@ana', expectedHref: null },
        { mastodon: 'https://', expectedHref: null },
        { mastodon: 'https:///evil.example/@ana', expectedHref: null },
        { mastodon: 'social.example/@ana', expectedHref: 'https://social.example/@ana' },
        { mastodon: 'https://social.example/@ana', expectedHref: 'https://social.example/@ana' },
        { mastodon: 'http://insecure.example/@ana', expectedHref: null },
        { mastodon: 'javascript:alert(1)', expectedHref: null },
        { mastodon: '//evil.example/@ana', expectedHref: null },
    ];

    for (const { mastodon, expectedHref } of cases) {
        const html = renderGhostTemplate('author.hbs', {
            site: { mastodon: 'mastodon.social/@cisma' },
            data: {
                author: { name: 'Ana Costa', mastodon },
                pagination: { total: 3, page: 1, pages: 1 },
                posts: [],
            },
        });
        await page.setContent(`<body>${html}</body>`);

        const link = page.locator('.author-hero__meta a[rel~="me"]');
        if (expectedHref) {
            await expect(link, `author.mastodon=${mastodon}`).toHaveCount(1);
            await expect(link).toHaveText('Mastodon');
            await expect(link).toHaveAttribute('href', expectedHref);
            await expect(link).toHaveAttribute('rel', 'me noopener');
        } else {
            await expect(link, `author.mastodon=${mastodon}`).toHaveCount(0);
        }
    }
});

test('author.hbs website-link rejects whitespace, backslash, bare scheme, and triple-slash URLs', async ({ page }) => {
    const cases = [
        { website: null, expectedHref: null },
        { website: '', expectedHref: null },
        { website: '   ', expectedHref: null },
        { website: 'https://', expectedHref: null },
        { website: 'http://', expectedHref: null },
        { website: 'https:///evil.example', expectedHref: null },
        { website: 'http:///evil.example', expectedHref: null },
        { website: 'https://\\evil.example', expectedHref: null },
        { website: 'https://\\\\evil.example', expectedHref: null },
        { website: 'https://exa mple.org', expectedHref: null },
        { website: 'https://\texample.org', expectedHref: null },
        { website: 'https://\nexample.org', expectedHref: null },
        { website: 'https://\rexample.org', expectedHref: null },
        { website: 'javascript:alert(1)', expectedHref: null },
        { website: '//evil.example', expectedHref: null },
        { website: 'https://example.org', expectedHref: 'https://example.org' },
        { website: 'http://example.org', expectedHref: 'http://example.org' },
    ];

    for (const { website, expectedHref } of cases) {
        const html = renderGhostTemplate('author.hbs', {
            data: {
                author: { name: 'Ana Costa', website },
                pagination: { total: 1, page: 1, pages: 1 },
                posts: [],
            },
        });
        await page.setContent(`<body>${html}</body>`);
        const link = page.locator('.author-hero__meta a', { hasText: /^(Site|Website)$/ });
        if (expectedHref) {
            await expect(link, `author.website=${JSON.stringify(website)}`).toHaveCount(1);
            await expect(link).toHaveAttribute('href', expectedHref);
            await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        } else {
            await expect(link, `author.website=${JSON.stringify(website)}`).toHaveCount(0);
        }
    }
});

/* --- Structured metadata and provenance --- */
test('SSR structured metadata: translation emits @graph JSON-LD, excludes default schema, and populates Highwire citation_* meta tags', async ({ page }) => {
    await page.route('https://cisma.test/content/images/**', (route) => route.fulfill({
        contentType: 'image/gif',
        body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64'),
    }));
    const adversarialTitle = 'Quotes "here" \\ </script><script>alert(1)</script>';
    const basePost = {
        title: adversarialTitle,
        custom_excerpt: 'Resumo com "aspas" </script> e detalhe.',
        feature_image: 'https://cisma.test/content/images/hero.jpg',
        url: 'https://cisma.test/crise-longa/',
        published_at: '2026-05-03T12:00:00Z',
        updated_at: '2026-05-04T15:30:00Z',
        authors: [
            { name: 'Ana Tradutora', url: '/autor/ana-tradutora/' },
            { name: 'Bruno Revisor', url: '/autor/bruno-revisor/' },
        ],
        tags: [
            { name: 'Mundo', visibility: 'public' },
            { name: '#fediverse-a', visibility: 'internal', description: '@ana@social.example' },
            { name: '#original-one', visibility: 'internal', description: 'Clara Author' },
            { name: '#original-two', visibility: 'internal', description: 'David "Writer" Coauthor' },
            {
                name: '#fonte-jacobin',
                visibility: 'internal',
                description: 'Jacobin | The Long Crisis | https://jacobin.com/2026/01/crisis | 2026-01-15 | Republished with permission.',
            },
        ],
    };

    for (const tpl of ['post.hbs', 'custom-masthead.hbs']) {
        const html = renderGhostTemplate(tpl, {
            layout: 'default.hbs',
            context: ['post'],
            site: { title: 'Cisma', url: 'https://cisma.test', locale: 'pt-BR' },
            data: { post: basePost },
        });

        expect(html, `${tpl} excludes default schema`).not.toContain('<!-- ghost_head:schema -->');
        await page.setContent(html);

        const ldScripts = await page.locator('head script[type="application/ld+json"]').allTextContents();
        expect(ldScripts, `${tpl} ld+json count`).toHaveLength(1);
        expect(ldScripts[0], `${tpl} no raw script breakout`).not.toContain('</script>');
        expect(ldScripts[0], `${tpl} no SafeString wrapper`).not.toContain('"string"');

        const parsed = JSON.parse(ldScripts[0]);
        expect(parsed['@context']).toBe('https://schema.org');
        expect(parsed['@graph']).toEqual([
            {
                '@type': 'Article',
                '@id': 'https://cisma.test/crise-longa/#article',
                headline: adversarialTitle,
                url: 'https://cisma.test/crise-longa/',
                mainEntityOfPage: 'https://cisma.test/crise-longa/',
                datePublished: '2026-05-03T12:00:00Z',
                dateModified: '2026-05-04T15:30:00Z',
                inLanguage: 'pt-BR',
                description: 'Resumo com "aspas" </script> e detalhe.',
                image: 'https://cisma.test/content/images/hero.jpg',
                publisher: { '@type': 'Organization', name: 'Cisma', url: 'https://cisma.test' },
                translator: [
                    { '@type': 'Person', name: 'Ana Tradutora' },
                    { '@type': 'Person', name: 'Bruno Revisor' },
                ],
            },
            {
                '@id': 'https://cisma.test/crise-longa/#article',
                author: { '@type': 'Person', name: 'Clara Author' },
            },
            {
                '@id': 'https://cisma.test/crise-longa/#article',
                author: { '@type': 'Person', name: 'David "Writer" Coauthor' },
            },
            {
                '@id': 'https://cisma.test/crise-longa/#article',
                isBasedOn: {
                    '@type': 'CreativeWork',
                    publisher: { '@type': 'Organization', name: 'Jacobin' },
                    name: 'The Long Crisis',
                    url: 'https://jacobin.com/2026/01/crisis',
                    datePublished: '2026-01-15',
                },
            },
        ]);

        const metaValues = async (name) => page.locator(`head meta[name="${name}"]`).evaluateAll((els) => els.map((e) => e.content));
        expect(await metaValues('citation_title')).toEqual([adversarialTitle]);
        expect(await metaValues('citation_author')).toEqual(['Clara Author', 'David "Writer" Coauthor']);
        expect(await metaValues('citation_publication_date')).toEqual(['2026/05/03']);
        expect(await metaValues('citation_journal_title')).toEqual(['Cisma']);
        expect(await metaValues('citation_publisher')).toEqual(['Cisma']);
        expect(await metaValues('citation_language')).toEqual(['pt-BR']);
        expect(await metaValues('citation_fulltext_html_url')).toEqual(['https://cisma.test/crise-longa/']);
    }

    // Tight pipe delimiter (no surrounding spaces) and legacy plain #fonte-* emit clean JSON-LD values.
    const tightHtml = renderGhostTemplate('post.hbs', {
        layout: 'default.hbs',
        context: ['post'],
        data: {
            post: {
                ...basePost,
                tags: [
                    { name: '#original-one', visibility: 'internal', description: 'Clara Author' },
                    { name: '#fonte-tight', visibility: 'internal', description: 'Jacobin|The Long Crisis|https://jacobin.com/2026/01/crisis|2026-01-15|Note' },
                    { name: '#fonte-legacy', visibility: 'internal', description: 'Publicado originalmente em Revista Sul.' },
                ],
            },
        },
    });
    await page.setContent(tightHtml);
    const tightParsed = JSON.parse(await page.locator('head script[type="application/ld+json"]').textContent());
    expect(tightParsed['@graph'].slice(2)).toEqual([
        {
            '@id': 'https://cisma.test/crise-longa/#article',
            isBasedOn: {
                '@type': 'CreativeWork',
                publisher: { '@type': 'Organization', name: 'Jacobin' },
                name: 'The Long Crisis',
                url: 'https://jacobin.com/2026/01/crisis',
                datePublished: '2026-01-15',
            },
        },
        {
            '@id': 'https://cisma.test/crise-longa/#article',
            isBasedOn: {
                '@type': 'CreativeWork',
                name: 'Publicado originalmente em Revista Sul.',
            },
        },
    ]);
});

test('SSR structured metadata: non-translation keeps default schema and uses Ghost authors; page context omits post metadata', async ({ page }) => {
    const postData = {
        title: 'Ensaio original',
        url: 'https://cisma.test/ensaio-original/',
        published_at: '2026-05-03T12:00:00Z',
        updated_at: '2026-05-03T12:00:00Z',
        authors: [
            { name: 'Elena Souza', url: '/autor/elena-souza/' },
            { name: 'Fábio Lima', url: '/autor/fabio-lima/' },
        ],
        tags: [{ name: 'Brasil', visibility: 'public' }],
    };

    for (const tpl of ['post.hbs', 'custom-masthead.hbs']) {
        const html = renderGhostTemplate(tpl, {
            layout: 'default.hbs',
            context: ['post'],
            site: { title: 'Cisma', url: 'https://cisma.test', locale: 'pt-BR' },
            data: { post: postData },
        });
        expect(html, `${tpl} keeps default schema`).toContain('<!-- ghost_head:schema -->');
        await page.setContent(html);
        await expect(page.locator('head script[type="application/ld+json"]')).toHaveCount(0);
        const authors = await page.locator('head meta[name="citation_author"]').evaluateAll((els) => els.map((e) => e.content));
        expect(authors).toEqual(['Elena Souza', 'Fábio Lima']);
        await expect(page.locator('head meta[name="citation_title"]')).toHaveAttribute('content', 'Ensaio original');
    }

    const pageHtml = renderGhostTemplate('custom-masthead.hbs', {
        layout: 'default.hbs',
        context: ['page'],
        data: { page: { title: 'Sobre', url: 'https://cisma.test/sobre/' } },
    });
    expect(pageHtml).toContain('<!-- ghost_head:schema -->');
    await page.setContent(pageHtml);
    await expect(page.locator('head meta[name="citation_title"]')).toHaveCount(0);
    await expect(page.locator('head script[type="application/ld+json"]')).toHaveCount(0);
});

test('SSR translation provenance: structured #fonte-*, tight delimiter, partial fields, malicious URLs, and legacy plain credit', async ({ page }) => {
    const renderProvenance = (description, lang = 'pt-BR') => renderGhostTemplate('partials/post/provenance.hbs', {
        lang,
        data: {
            tags: [{ name: '#fonte-test', visibility: 'internal', description }],
        },
    });

    for (const desc of [
        'Jacobin | The Long Crisis | https://jacobin.com/2026/01/crisis | 2026-01-15 | Republished with permission.',
        'Jacobin|The Long Crisis|https://jacobin.com/2026/01/crisis|2026-01-15|Republished with permission.',
    ]) {
        await page.setContent(`<body>${renderProvenance(desc)}</body>`);
        const aside = page.locator('aside.article-provenance');
        await expect(aside).toHaveAttribute('aria-label', 'Publicação original');
        await expect(aside.locator('.article-provenance__label')).toHaveText('Publicação original');
        await expect(aside.locator('.article-provenance__source')).toHaveText('Jacobin');
        const link = aside.locator('cite.article-provenance__title a');
        await expect(link).toHaveText('The Long Crisis');
        await expect(link).toHaveAttribute('href', 'https://jacobin.com/2026/01/crisis');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        await expect(aside.locator('.article-provenance__date')).toHaveText('2026-01-15');
        await expect(aside.locator('.article-provenance__note')).toHaveText('Republished with permission.');
    }

    // English locale label.
    await page.setContent(`<body>${renderProvenance('Jacobin | The Long Crisis', 'en')}</body>`);
    await expect(page.locator('aside.article-provenance')).toHaveAttribute('aria-label', 'Original publication');
    await expect(page.locator('.article-provenance__title a')).toHaveCount(0);
    await expect(page.locator('.article-provenance__date')).toHaveCount(0);
    await expect(page.locator('.article-provenance__note')).toHaveCount(0);

    // Malicious / malformed URLs render unlinked in provenance and omitted in JSON-LD isBasedOn.
    const badUrls = [
        'javascript:alert(1)',
        'http://a.example',
        '//a.example',
        'https://',
        'https:///evil',
        'https://\\evil',
        'https://a.example /x',
        'https://\ta.example',
        'https://\na.example',
        'https://\ra.example',
    ];
    for (const badUrl of badUrls) {
        const desc = `Jacobin|The Long Crisis|${badUrl}|2026-01-15`;
        await page.setContent(`<body>${renderProvenance(desc)}</body>`);
        await expect(page.locator('.article-provenance a'), `url=${JSON.stringify(badUrl)}`).toHaveCount(0);
        await expect(page.locator('cite.article-provenance__title'), `url=${JSON.stringify(badUrl)}`).toHaveText('The Long Crisis');

        const postHtml = renderGhostTemplate('post.hbs', {
            layout: 'default.hbs',
            context: ['post'],
            data: {
                post: {
                    title: 'Test',
                    url: 'https://cisma.test/test/',
                    authors: [{ name: 'Ana', url: '/autor/ana/' }],
                    tags: [
                        { name: '#original-one', visibility: 'internal', description: 'Clara Author' },
                        { name: '#fonte-bad', visibility: 'internal', description: desc },
                    ],
                },
            },
        });
        await page.setContent(postHtml);
        const parsed = JSON.parse(await page.locator('head script[type="application/ld+json"]').textContent());
        expect(parsed['@graph'][2].isBasedOn.url, `json-ld url=${JSON.stringify(badUrl)}`).toBeUndefined();
    }

    // Legacy plain #fonte-* without pipe delimiter keeps .article-source.
    await page.setContent(`<body>${renderProvenance('Publicado originalmente em Revista Sul.')}</body>`);
    await expect(page.locator('aside.article-provenance')).toHaveCount(0);
    await expect(page.locator('p.article-source')).toHaveText('Publicado originalmente em Revista Sul.');
});

test('if-translation ignores #note-original-draft and byline omits empty #original-* description', async ({ page }) => {
    const html = renderGhostTemplate('post.hbs', {
        layout: 'default.hbs',
        context: ['post'],
        data: {
            post: {
                title: 'Nota editorial',
                url: 'https://cisma.test/nota-editorial/',
                authors: [{ name: 'Maria Silva', url: '/autor/maria-silva/' }],
                tags: [{ name: '#note-original-draft', visibility: 'internal', description: 'Internal note' }],
            },
        },
    });
    expect(html).not.toContain('data-translation');
    expect(html).toContain('<!-- ghost_head:schema -->');
    expect(html).not.toContain('Traduzido por');

    const emptyOrigHtml = renderGhostTemplate('partials/post/byline.hbs', {
        data: {
            authors: [{ name: 'Maria Silva', url: '/autor/maria-silva/' }],
            tags: [{ name: '#original-empty', visibility: 'internal', description: '' }],
        },
    });
    await page.setContent(`<body>${emptyOrigHtml}</body>`);
    await expect(page.locator('.byline__orig')).toHaveCount(0);
    await expect(page.locator('.byline')).not.toHaveClass(/byline--compact/);
});

/* --- Template parity and feed preloads --- */
test('custom-masthead.hbs post branch renders full post parity with post.hbs and author-box Mastodon link without site fallback', async ({ page }) => {
    await page.route('https://cisma.test/content/images/**', (route) => route.fulfill({
        contentType: 'image/gif',
        body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64'),
    }));
    const postData = {
        post: {
            title: 'Ensaio completo',
            url: 'https://cisma.test/ensaio-completo/',
            feature_image: 'https://cisma.test/content/images/hero.jpg',
            authors: [
                { name: 'Ana Costa', url: '/autor/ana-costa/', bio: 'Pesquisadora.', mastodon: 'social.example/@ana' },
                { name: 'Bruno Dias', url: '/autor/bruno-dias/', bio: 'Editor.', mastodon: '' },
            ],
            tags: [
                { name: 'Brasil', visibility: 'public', url: '/categoria/brasil/' },
                { name: 'Política', visibility: 'public', url: '/categoria/politica/' },
                { name: '#fediverse-ana', visibility: 'internal', description: '@ana@social.example' },
            ],
        },
    };
    const html = renderGhostTemplate('custom-masthead.hbs', {
        layout: 'default.hbs',
        context: ['post'],
        site: { mastodon: 'mastodon.social/@cisma' },
        partials: { 'post/related': '<section class="more" aria-label="Leia também"></section>' },
        data: postData,
    });
    expect(html).toContain('<meta name="fediverse:creator" content="@ana@social.example" />');
    expect(html).toContain('<link rel="preload" as="image"');
    await page.setContent(html);
    await expect(page.locator('footer.article-footer')).toHaveCount(1);
    await expect(page.locator('.article-cite')).toHaveCount(1);
    await expect(page.locator('section.more')).toHaveCount(1);
    await expect(page.locator('section.article-signup')).toHaveCount(1);
    await expect(page.locator('.author-box')).toHaveCount(2);
    const firstLinks = page.locator('.author-box').nth(0).locator('.author-box__links a[rel="me noopener"]');
    await expect(firstLinks).toHaveCount(1);
    await expect(firstLinks).toHaveAttribute('href', 'https://social.example/@ana');
    await expect(page.locator('.author-box').nth(1).locator('.author-box__links a[rel="me noopener"]')).toHaveCount(0);
});

test('tag.hbs page 1 preloads lead image and feed/card.hbs compact_srcset emits 300w/600w and 400x400 for list variant', async ({ page }) => {
    await page.route('https://cisma.test/content/images/**', (route) => route.fulfill({
        contentType: 'image/gif',
        body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64'),
    }));
    const tagPage1 = renderGhostTemplate('tag.hbs', {
        layout: 'default.hbs',
        context: ['tag'],
        partials: { 'feed/card': readFileSync('theme/partials/feed/card.hbs', 'utf8') },
        data: {
            tag: { name: 'Brasil', slug: 'brasil', url: '/categoria/brasil/' },
            posts: [{ title: 'Capa', url: '/capa/', feature_image: 'https://cisma.test/content/images/lead.jpg' }],
            pagination: { total: 1, page: 1, pages: 1 },
        },
    });
    expect(tagPage1).toContain('<link rel="preload" as="image"');

    const tagPage2 = renderGhostTemplate('tag.hbs', {
        layout: 'default.hbs',
        context: ['tag', 'paged'],
        partials: { 'feed/card': readFileSync('theme/partials/feed/card.hbs', 'utf8') },
        data: {
            tag: { name: 'Brasil', slug: 'brasil', url: '/categoria/brasil/' },
            posts: [{ title: 'Antigo', url: '/antigo/', feature_image: 'https://cisma.test/content/images/old.jpg' }],
            pagination: { total: 13, page: 2, pages: 2 },
        },
    });
    expect(tagPage2).not.toContain('<link rel="preload" as="image"');

    const listCard = renderGhostTemplate('partials/feed/card.hbs', {
        data: {
            variant: 'list',
            compact_srcset: true,
            sizes: '9rem',
            title: 'Item da lista',
            url: '/item/',
            feature_image: 'https://cisma.test/content/images/thumb.jpg',
        },
    });
    await page.setContent(`<body>${listCard}</body>`);
    const img = page.locator('.card--list img');
    const srcset = await img.getAttribute('srcset');
    expect(srcset).toContain('300w');
    expect(srcset).toContain('600w');
    expect(srcset).not.toContain('1000w');
    expect(srcset).not.toContain('2000w');
    await expect(img).toHaveAttribute('width', '400');
    await expect(img).toHaveAttribute('height', '400');

    const leadCard = renderGhostTemplate('partials/feed/card.hbs', {
        data: {
            variant: 'lead',
            title: 'Destaque',
            url: '/destaque/',
            feature_image: 'https://cisma.test/content/images/lead.jpg',
        },
    });
    await page.setContent(`<body>${leadCard}</body>`);
    const leadImg = page.locator('.card--lead img');
    expect(await leadImg.getAttribute('srcset')).toContain('2000w');
    await expect(leadImg).toHaveAttribute('width', '600');
    await expect(leadImg).toHaveAttribute('height', '400');
});
