// Unit tests for Candidate 1 (Server→Swup Page Context Seam): syncHtmlAttributes and markActiveLinks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncHtmlAttributes } from '../../theme/assets/js/modules/swup-controller.js';
import { markActiveLinks } from '../../theme/assets/js/modules/header.js';

function fakeElement(initialAttrs = {}) {
    const attrs = new Map(Object.entries(initialAttrs));
    const classes = new Set();
    return {
        hasAttribute: (k) => attrs.has(k),
        getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
        setAttribute: (k, v) => attrs.set(k, String(v)),
        removeAttribute: (k) => attrs.delete(k),
        classList: {
            toggle: (c, force) => (force ? classes.add(c) : classes.delete(c)),
            contains: (c) => classes.has(c),
        },
        scrollIntoView() {},
    };
}

test('syncHtmlAttributes copies allowlisted data-header without touching client-owned attributes', () => {
    const target = {
        documentElement: fakeElement({ 'data-header': 'masthead', 'data-theme': 'dark', style: '--font-scale: 1.2', class: 'is-leaving' }),
    };
    const incoming = {
        documentElement: fakeElement({ 'data-header': 'reading', 'data-theme': 'light', class: 'ignored' }),
    };

    syncHtmlAttributes(target, incoming);

    assert.equal(target.documentElement.getAttribute('data-header'), 'reading');
    assert.equal(target.documentElement.getAttribute('data-theme'), 'dark');
    assert.equal(target.documentElement.getAttribute('style'), '--font-scale: 1.2');
    assert.equal(target.documentElement.getAttribute('class'), 'is-leaving');
});

test('syncHtmlAttributes removes allowlisted attribute when absent on incoming document', () => {
    const target = { documentElement: fakeElement({ 'data-header': 'masthead' }) };
    const incoming = { documentElement: fakeElement({}) };

    syncHtmlAttributes(target, incoming);

    assert.equal(target.documentElement.hasAttribute('data-header'), false);
});

test('markActiveLinks marks exact current URL and section URL while ignoring cross-origin and hash links', () => {
    const brasil = fakeElement({ href: '/categoria/brasil/' });
    const mundo = fakeElement({ href: 'https://cisma.blog/categoria/mundo/' });
    const external = fakeElement({ href: 'https://evil.example/categoria/mundo/' });
    const hash = fakeElement({ href: '/categoria/mundo/#top' });
    const about = fakeElement({ href: '/sobre/' });
    const sectionEl = fakeElement({ 'data-section-url': '/categoria/mundo/' });

    const doc = {
        querySelector: (sel) => (sel === '#swup > [data-section-url]' ? sectionEl : null),
        querySelectorAll: () => [brasil, mundo, external, hash, about],
    };

    markActiveLinks(doc, 'https://cisma.blog/categoria/mundo/page/2/');

    assert.equal(mundo.classList.contains('is-section'), true);
    assert.equal(mundo.getAttribute('aria-current'), null);
    assert.equal(brasil.classList.contains('is-section'), false);
    assert.equal(external.classList.contains('is-section'), false);
    assert.equal(hash.classList.contains('is-section'), false);

    // Exact match on /sobre/ clears previous .is-section
    const docAbout = {
        querySelector: () => null,
        querySelectorAll: () => [brasil, mundo, external, hash, about],
    };
    markActiveLinks(docAbout, 'https://cisma.blog/sobre/');
    assert.equal(about.getAttribute('aria-current'), 'page');
    assert.equal(mundo.classList.contains('is-section'), false);
});
