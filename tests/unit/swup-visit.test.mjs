// Unit tests for pure Swup routing and asset-version helpers in theme/assets/js/modules/swup-controller.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldIgnoreVisit, extractAssetVersion, trackPageView } from '../../theme/assets/js/modules/swup-controller.js';

test('shouldIgnoreVisit allows normal internal HTML routes and same-origin absolute URLs', () => {
    for (const url of ['/', '/categoria/brasil/', '/textos/page/2/', '/sobre/', '/meu-artigo/', '/portal-e-democracia/', '/revista/', '/post/', '/membership/']) {
        assert.equal(shouldIgnoreVisit(url), false, url);
        assert.equal(shouldIgnoreVisit(url, { origin: 'https://cisma.blog' }), false, url);
    }
    assert.equal(shouldIgnoreVisit('https://cisma.blog/sobre/', { origin: 'https://cisma.blog' }), false);
    assert.equal(shouldIgnoreVisit('  /sobre/  ', { origin: 'https://cisma.blog' }), false);
});

test('shouldIgnoreVisit bypasses data-no-swup, protocol-relative, backslash, cross-origin, encoded Ghost/Portal, hash, RSS, media, and downloads', () => {
    const optOutEl = { closest: (sel) => (sel === '[data-no-swup]' ? {} : null) };
    assert.equal(shouldIgnoreVisit('/sobre/', { el: optOutEl }), true);

    for (const url of [
        '//cdn.example.org/page',
        '  //cdn.example.org/page',
        '/\\evil.example/page',
        '  /\\evil.example/page',
        '\\\\evil.example\\page',
        '/%2f/evil.example/page',
        '/%5cevil.example/page',
        'https://evil.example/sobre/',
        'http://cisma.blog/sobre/',
        'blob:https://cisma.blog/abc',
        'data:text/html,test',
        'javascript:alert(1)',
        '/\t/evil.example/page',
        '/\n/evil.example/page',
        '\t/sobre/',
        '/sobre/\n',
        '/sobre/\x00',
        '/sobre/\x7f',
        '/%09/sobre/',
        '/%67host/',
        '/%2567host/',
        '/%67host/api/content/posts/',
        '/%70ortal',
        '/%70ortal/account/',
        '/%252f/evil.example/page',
        '/%255cevil.example/page',
        '  /ghost/',
        '/%E0%A4%A',
        '/post/#fn-1',
        '#/portal/signup',
        '/portal',
        '/portal/account/',
        '/ghost/',
        '/ghost/api/content/posts/',
        '/members',
        '/members/',
        '/.ghost/',
        '/.well-known/security.txt',
        '/unsubscribe',
        '/unsubscribe/',
        '/r',
        '/r/abc',
        '/p',
        '/p/1234/',
        '/rss/',
        '/rss',
        '/categoria/brasil/rss/?page=1',
        '/content/images/2026/01/cover.jpg',
        '/content/files/essay.bin',
        '/content/media/clip.bin',
        '/assets/feed.xml',
        '/docs/paper.pdf?download=1',
        '/docs/archive.ZIP',
        '/docs/book.epub',
        '/docs/data.csv',
        '/docs/draft.docx',
    ]) {
        assert.equal(shouldIgnoreVisit(url, { origin: 'https://cisma.blog' }), true, url);
    }

    assert.equal(shouldIgnoreVisit('https://evil.example/sobre/'), true);
    assert.equal(shouldIgnoreVisit('blob:https://cisma.blog/abc', { origin: 'https://cisma.blog' }), true);
    assert.equal(shouldIgnoreVisit('/\t/evil.example'), true);
    assert.equal(shouldIgnoreVisit('/\n/evil.example'), true);
    assert.equal(shouldIgnoreVisit('  /\\evil.example/page'), true);
    assert.equal(shouldIgnoreVisit('/%67host/'), true);
    assert.equal(shouldIgnoreVisit('/%70ortal/'), true);
    assert.equal(shouldIgnoreVisit('/%E0%A4%A'), true);
    assert.equal(shouldIgnoreVisit(null), true);
    assert.equal(shouldIgnoreVisit(undefined), true);
    assert.equal(shouldIgnoreVisit(123), true);
    assert.equal(shouldIgnoreVisit(''), true);
    assert.equal(shouldIgnoreVisit('   '), true);

    // Opaque 'null' origin and uppercase URL schemes.
    assert.equal(shouldIgnoreVisit('/sobre/', { origin: 'null' }), false);
    assert.equal(shouldIgnoreVisit('https://cisma.blog/sobre/', { origin: 'null' }), true);
    assert.equal(shouldIgnoreVisit('JAVASCRIPT:alert(1)', { origin: 'https://cisma.blog' }), true);
    assert.equal(shouldIgnoreVisit('DATA:text/html,test', { origin: 'https://cisma.blog' }), true);
    assert.equal(shouldIgnoreVisit('BLOB:https://cisma.blog/abc', { origin: 'https://cisma.blog' }), true);
    assert.equal(shouldIgnoreVisit('FTP://cisma.blog/sobre/', { origin: 'https://cisma.blog' }), true);
    assert.equal(shouldIgnoreVisit('HTTP://cisma.blog/sobre/', { origin: 'https://cisma.blog' }), true);
    assert.equal(shouldIgnoreVisit('HTTPS://cisma.blog/sobre/', { origin: 'https://cisma.blog' }), false);
    assert.equal(shouldIgnoreVisit('HTTPS://cisma.blog/sobre/', { origin: 'null' }), true);
});

test('extractAssetVersion parses ?v= across relative and absolute URLs and returns null when absent/invalid', () => {
    assert.equal(extractAssetVersion('/assets/built/screen.css?v=abc123', 'https://cisma.blog/post/'), 'abc123');
    assert.equal(extractAssetVersion('https://cisma.blog/assets/built/screen.css?foo=1&v=deadbeef', 'https://cisma.blog/'), 'deadbeef');
    assert.equal(extractAssetVersion('/assets/built/screen.css', 'https://cisma.blog/'), null);
    assert.equal(extractAssetVersion('', 'https://cisma.blog/'), null);
    assert.equal(extractAssetVersion(null, 'https://cisma.blog/'), null);
    assert.equal(extractAssetVersion('http://[invalid', 'not-a-url'), null);
});

test('trackPageView strips sensitive query params, allowlists numeric page param, and no-ops when absent', () => {
    const calls = [];
    const gcWin = {
        location: { pathname: '/textos/', search: '?token=secret&email=a@b.c&p=2', hash: '#topo' },
        goatcounter: { count: (opts) => calls.push(opts) },
    };
    assert.equal(trackPageView(gcWin), true);
    assert.deepEqual(calls, [{ path: '/textos/' }]);

    assert.equal(trackPageView({
        location: { pathname: '/textos/', search: '?token=secret&page=2&email=a@b.c', hash: '#topo' },
        goatcounter: { count: (opts) => calls.push(opts) },
    }), true);
    assert.deepEqual(calls, [{ path: '/textos/' }, { path: '/textos/?page=2' }]);

    assert.equal(trackPageView({
        location: { pathname: '/textos/', search: '?page=secret', hash: '' },
        goatcounter: { count: (opts) => calls.push(opts) },
    }), true);
    assert.deepEqual(calls, [{ path: '/textos/' }, { path: '/textos/?page=2' }, { path: '/textos/' }]);

    assert.equal(trackPageView({ location: { pathname: '/sobre/', search: '', hash: '' } }), false);
    assert.equal(trackPageView({ location: { pathname: '/sobre/', search: '', hash: '' }, goatcounter: {} }), false);
    assert.equal(trackPageView(null), false);
});
