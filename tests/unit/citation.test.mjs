// Unit tests for ABNT NBR 6023 citation formatting (theme/assets/js/modules/citation.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatAbntCitation, initCitation } from '../../theme/assets/js/modules/citation.js';

const BASE = {
    title: 'Notas sobre a identidade',
    publication: 'Cisma',
    publishedIso: '2026-05-03',
    url: 'https://cisma.blog/notas-sobre-a-identidade/',
    accessedDate: '2026-12-23',
};

test('formats single author with uppercase surname', () => {
    const out = formatAbntCitation({ ...BASE, authors: ['Maria Silva'] });
    assert.equal(
        out,
        'SILVA, Maria. Notas sobre a identidade. Cisma, 03 maio 2026. Disponível em: <https://cisma.blog/notas-sobre-a-identidade/>. Acesso em: 23 dez. 2026.',
    );
});

test('formats single-word author name without trailing comma', () => {
    const out = formatAbntCitation({ ...BASE, authors: ['Aristóteles'] });
    assert.match(out, /^ARISTÓTELES\. Notas sobre a identidade\./);
});

test('formats Brazilian surname suffixes (Júnior, Filho, Neto)', () => {
    const out = formatAbntCitation({ ...BASE, authors: ['João Silva Júnior'] });
    assert.match(out, /^SILVA JÚNIOR, João\. Notas sobre a identidade\./);
});

test('formats two and three authors separated by "; " and 4+ authors with "et al."', () => {
    const two = formatAbntCitation({ ...BASE, authors: ['Ana Costa', 'Maria Silva'] });
    assert.match(two, /^COSTA, Ana; SILVA, Maria\. Notas sobre a identidade\./);

    const three = formatAbntCitation({ ...BASE, authors: ['Ana Costa', 'Maria Silva', 'João Souza'] });
    assert.match(three, /^COSTA, Ana; SILVA, Maria; SOUZA, João\. Notas sobre a identidade\./);

    const four = formatAbntCitation({ ...BASE, authors: ['Ana Costa', 'Maria Silva', 'João Souza', 'Pedro Lima'] });
    assert.match(four, /^COSTA, Ana et al\. Notas sobre a identidade\./);
    assert.doesNotMatch(four, /et al\.\./);
});

test('accepts delimited author strings safely without splitting on commas', () => {
    const semi = formatAbntCitation({ ...BASE, authors: 'Ana Costa; Maria Silva' });
    assert.match(semi, /^COSTA, Ana; SILVA, Maria\./);

    const pipe = formatAbntCitation({ ...BASE, authors: 'Ana Costa|Maria Silva' });
    assert.match(pipe, /^COSTA, Ana; SILVA, Maria\./);
});

test('formats translated articles with original author and translator credit', () => {
    const out = formatAbntCitation({
        ...BASE,
        authors: ['Maria Silva'],
        originalAuthor: 'Autor Original',
        translator: 'Maria Silva',
    });
    assert.equal(
        out,
        'ORIGINAL, Autor. Notas sobre a identidade. Tradução de Maria Silva. Cisma, 03 maio 2026. Disponível em: <https://cisma.blog/notas-sobre-a-identidade/>. Acesso em: 23 dez. 2026.',
    );
});

test('formats all 12 Portuguese ABNT NBR 6023 month abbreviations ("maio" without period)', () => {
    const expected = [
        ['2026-01-05', '05 jan. 2026'],
        ['2026-02-09', '09 fev. 2026'],
        ['2026-03-10', '10 mar. 2026'],
        ['2026-04-01', '01 abr. 2026'],
        ['2026-05-12', '12 maio 2026'],
        ['2026-06-15', '15 jun. 2026'],
        ['2026-07-20', '20 jul. 2026'],
        ['2026-08-06', '06 ago. 2026'],
        ['2026-09-22', '22 set. 2026'],
        ['2026-10-31', '31 out. 2026'],
        ['2026-11-11', '11 nov. 2026'],
        ['2026-12-23', '23 dez. 2026'],
    ];
    for (const [iso, label] of expected) {
        const out = formatAbntCitation({ ...BASE, authors: 'Maria Silva', publishedIso: iso });
        assert.ok(out.includes(`Cisma, ${label}.`), `expected "${label}" in: ${out}`);
    }
    const may = formatAbntCitation({ ...BASE, authors: 'Maria Silva', publishedIso: '2026-05-12' });
    assert.doesNotMatch(may, /maio\./);
});

test('wraps canonical URL in angle brackets and preserves terminal title punctuation', () => {
    const out = formatAbntCitation({
        ...BASE,
        authors: 'Maria Silva',
        title: 'Para onde vão as eleições?',
        publishedIso: '2026-01-01T00:00:00.000Z',
        accessedDate: new Date('2026-05-01T00:00:00.000Z'),
    });
    assert.equal(
        out,
        'SILVA, Maria. Para onde vão as eleições? Cisma, 01 jan. 2026. Disponível em: <https://cisma.blog/notas-sobre-a-identidade/>. Acesso em: 01 maio 2026.',
    );
});

test('handles missing authors, missing date, and trailing period on title cleanly', () => {
    const out = formatAbntCitation({
        title: 'Editorial.',
        publication: 'Cisma',
        url: 'https://cisma.blog/editorial/',
        accessedDate: '2026-05-02',
    });
    assert.equal(
        out,
        'Editorial. Cisma. Disponível em: <https://cisma.blog/editorial/>. Acesso em: 02 maio 2026.',
    );
});

test('formats multiple pipe-delimited #original-* authors including trailing separator', () => {
    const out = formatAbntCitation({
        ...BASE,
        authors: ['Maria Silva'],
        originalAuthor: 'Alice Smith|Bob Jones|',
        translator: 'Maria Silva',
    });
    assert.equal(
        out,
        'SMITH, Alice; JONES, Bob. Notas sobre a identidade. Tradução de Maria Silva. Cisma, 03 maio 2026. Disponível em: <https://cisma.blog/notas-sobre-a-identidade/>. Acesso em: 23 dez. 2026.',
    );
});

test('omits translation credit when originalAuthor is empty or whitespace-only', () => {
    for (const originalAuthor of ['', '   ', '|']) {
        const out = formatAbntCitation({
            ...BASE,
            authors: ['Maria Silva'],
            originalAuthor,
            translator: 'Maria Silva',
        });
        assert.equal(
            out,
            'SILVA, Maria. Notas sobre a identidade. Cisma, 03 maio 2026. Disponível em: <https://cisma.blog/notas-sobre-a-identidade/>. Acesso em: 23 dez. 2026.',
            `originalAuthor=${JSON.stringify(originalAuthor)}`,
        );
    }
});

test('rejects invalid calendar dates and accepts valid leap-day dates', () => {
    for (const bad of ['2026-02-31', '2026-04-31', '2025-02-29']) {
        const out = formatAbntCitation({ ...BASE, authors: 'Maria Silva', publishedIso: bad });
        assert.equal(
            out,
            'SILVA, Maria. Notas sobre a identidade. Cisma. Disponível em: <https://cisma.blog/notas-sobre-a-identidade/>. Acesso em: 23 dez. 2026.',
            `publishedIso=${bad}`,
        );
    }
    const leap = formatAbntCitation({ ...BASE, authors: 'Maria Silva', publishedIso: '2024-02-29' });
    assert.ok(leap.includes('Cisma, 29 fev. 2024.'), leap);
});

test('omits publication segment cleanly when publication is omitted, empty, or whitespace', () => {
    for (const pub of [undefined, '', '   ']) {
        const withDate = formatAbntCitation({
            authors: ['Maria Silva'],
            title: 'Notas sobre a identidade',
            ...(pub !== undefined ? { publication: pub } : {}),
            publishedIso: '2026-05-03',
            url: 'https://example.org/notas/',
            accessedDate: '2026-12-23',
        });
        assert.equal(
            withDate,
            'SILVA, Maria. Notas sobre a identidade. 03 maio 2026. Disponível em: <https://example.org/notas/>. Acesso em: 23 dez. 2026.',
            `publication=${JSON.stringify(pub)} with date`,
        );

        const withoutDate = formatAbntCitation({
            authors: ['Maria Silva'],
            title: 'Notas sobre a identidade',
            ...(pub !== undefined ? { publication: pub } : {}),
            url: 'https://example.org/notas/',
            accessedDate: '2026-12-23',
        });
        assert.equal(
            withoutDate,
            'SILVA, Maria. Notas sobre a identidade. Disponível em: <https://example.org/notas/>. Acesso em: 23 dez. 2026.',
            `publication=${JSON.stringify(pub)} without date`,
        );
    }
});

test('initCitation omits publication segment cleanly when data-cite-site is omitted or empty', async () => {
    for (const citeSite of [undefined, '', '   ']) {
        const handlers = {};
        let copiedText = '';
        const button = {
            dataset: {},
            addEventListener: (event, fn) => { handlers[event] = fn; },
        };
        const status = { dataset: {}, textContent: '' };
        const doc = {
            documentElement: { lang: 'pt-BR' },
            defaultView: {
                location: { href: 'https://example.org/notas/' },
                navigator: { clipboard: { writeText: async (text) => { copiedText = text; } } },
            },
        };
        const container = {
            dataset: {
                citeTitle: 'Notas sobre a identidade',
                citeAuthors: 'Maria Silva',
                citeDate: '2026-05-03',
                citeUrl: 'https://example.org/notas/',
                ...(citeSite !== undefined ? { citeSite } : {}),
                citeCopied: 'Copiado',
                citeError: 'Erro',
            },
            ownerDocument: doc,
            querySelector: (sel) => (sel === '[data-cite-copy]' ? button : sel === '[role="status"]' ? status : null),
        };
        initCitation({ querySelectorAll: () => [container] });
        await handlers.click();
        assert.match(copiedText, /^SILVA, Maria\. Notas sobre a identidade\. 03 maio 2026\. Disponível em: <https:\/\/example\.org\/notas\/>\. Acesso em:/);
        assert.equal(copiedText.includes('Cisma'), false);
        assert.equal(copiedText.includes('  '), false);
    }
});

test('initCitation falls back to data-cite-authors when data-cite-translator is omitted on a translated post', async () => {
    const handlers = {};
    let copiedText = '';
    const button = {
        dataset: {},
        addEventListener: (event, fn) => { handlers[event] = fn; },
    };
    const status = { dataset: {}, textContent: '' };
    const doc = {
        documentElement: { lang: 'pt-BR' },
        defaultView: {
            location: { href: BASE.url },
            navigator: { clipboard: { writeText: async (text) => { copiedText = text; } } },
        },
    };
    const container = {
        dataset: {
            citeTitle: BASE.title,
            citeAuthors: 'Maria Silva',
            citeDate: BASE.publishedIso,
            citeUrl: BASE.url,
            citeSite: BASE.publication,
            citeOriginal: 'Autor Original|',
            citeCopied: 'Copiado',
            citeError: 'Erro',
        },
        ownerDocument: doc,
        querySelector: (sel) => (sel === '[data-cite-copy]' ? button : sel === '[role="status"]' ? status : null),
    };
    const root = { querySelectorAll: () => [container] };

    initCitation(root);
    await handlers.click();

    assert.match(copiedText, /^ORIGINAL, Autor\. Notas sobre a identidade\. Tradução de Maria Silva\. Cisma, 03 maio 2026\./);
    assert.equal(status.textContent, 'Copiado');
});
