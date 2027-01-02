// Unit tests for repository lint checks: file headers, living-doc relative links, and English-only surface.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
    checkEnglishSurface,
    checkFileHeader,
    checkMarkdownLinks,
    lintRepo,
} from './lint.mjs';

test('checkFileHeader rejects missing headers across .js, .mjs, .css, and .hbs files', () => {
    assert.equal(checkFileHeader('scripts/example.mjs', 'export const x = 1;\n').ok, false);
    assert.equal(checkFileHeader('theme/assets/js/example.js', 'const x = 1;\n').ok, false);
    assert.equal(checkFileHeader('theme/assets/css/example.css', 'body { color: inherit; }\n').ok, false);
    assert.equal(checkFileHeader('theme/partials/site/example.hbs', '<div></div>\n').ok, false);
    assert.equal(checkFileHeader('theme/default.hbs', '<!DOCTYPE html>\n<html></html>\n').ok, false);
    assert.equal(checkFileHeader('theme/page.hbs', '{{!< default}}\n<main></main>\n').ok, false);
});

test('checkFileHeader accepts valid headers, Ghost preambles, and skips generated files', () => {
    assert.equal(checkFileHeader('scripts/example.mjs', '// Helper script.\nexport const x = 1;\n').ok, true);
    assert.equal(checkFileHeader('scripts/cli.mjs', '#!/usr/bin/env node\n// CLI entry.\n').ok, true);
    assert.equal(checkFileHeader('theme/assets/js/example.js', '/** Module description. */\nconst x = 1;\n').ok, true);
    assert.equal(checkFileHeader('theme/assets/css/example.css', '/* Component styles. */\nbody {}\n').ok, true);
    assert.equal(checkFileHeader('theme/partials/site/example.hbs', '{{!-- Partial header --}}\n<div></div>\n').ok, true);
    assert.equal(
        checkFileHeader('theme/default.hbs', '<!DOCTYPE html>\n{{!-- Base layout --}}\n<html></html>\n').ok,
        true,
    );
    assert.equal(
        checkFileHeader('theme/home.hbs', '{{!< default}}\n{{#contentFor "header_mode"}}masthead{{/contentFor}}\n\n{{!-- Homepage --}}\n').ok,
        true,
    );
    assert.equal(checkFileHeader('theme/assets/built/main.js', '/*! stamp */(()=>{}());\n'), null);
    assert.equal(checkFileHeader('theme/partials/font-preload.hbs', '<link rel="preload" />\n'), null);
});

test('checkMarkdownLinks fails on broken relative links and accepts valid links with anchors', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'cisma-lint-links-'));
    try {
        mkdirSync(path.join(dir, 'docs/adr'), { recursive: true });
        writeFileSync(path.join(dir, 'DESIGN.md'), '# Design\n');
        writeFileSync(path.join(dir, 'docs/adr/0001-test.md'), '# ADR\n');

        const validDoc = [
            '# Architecture',
            '',
            'See [Design](../DESIGN.md#tokens) and [ADR](adr/0001-test.md).',
            'External [Ghost](https://ghost.org) and [mail](mailto:noreply@example.com) and [local](#overview).',
            '',
            '```md',
            '[Ignored example](does-not-exist.md)',
            '```',
            '',
            'Inline `[ignored](also-missing.md)` stays ignored.',
        ].join('\n');
        assert.deepEqual(checkMarkdownLinks('docs/architecture.md', validDoc, { rootDir: dir }), []);

        const brokenDoc = [
            '# Guide',
            '',
            'Broken [missing](missing.md#section) and [parent](../nope.md).',
        ].join('\n');
        const errors = checkMarkdownLinks('docs/architecture.md', brokenDoc, { rootDir: dir });
        assert.equal(errors.length, 2);
        assert.match(errors[0], /missing\.md#section/);
        assert.match(errors[1], /\.\.\/nope\.md/);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('checkEnglishSurface flags Portuguese text outside allowlists and passes clean English', () => {
    const ptComment = '// Configura\u00e7\u00e3o da p\u00e1gina principal\n';
    const ptWord = '// Return early quando vazio\n';
    assert.ok(checkEnglishSurface('theme/assets/js/example.js', ptComment).length > 0);
    assert.ok(checkEnglishSurface('scripts/example.mjs', ptWord).length > 0);
    assert.ok(checkEnglishSurface('theme/partials/site/example.hbs', '{{!-- Cabe\u00e7alho --}}\n').length > 0);

    assert.deepEqual(
        checkEnglishSurface('theme/assets/js/example.js', '// Configure the main page layout.\nconst count = 1;\n'),
        [],
    );
    assert.deepEqual(
        checkEnglishSurface('theme/home.hbs', '{{!-- Archive lives at /textos/ and tags at /categoria/{slug}/ --}}\n'),
        [],
    );
    assert.deepEqual(checkEnglishSurface('theme/locales/pt-BR.json', '{"About": "Sobre"}\n'), []);
    assert.deepEqual(checkEnglishSurface('theme/locales/pt.json', '{"About": "Sobre"}\n'), []);
    assert.deepEqual(checkEnglishSurface('package-lock.json', '{"name": "configura\u00e7\u00e3o"}\n'), []);
    assert.ok(checkEnglishSurface('theme/locales/en.json', '{"About": "Sobre"}\n').length > 0);
    assert.ok(checkEnglishSurface('theme/package.json', '{"description": "Configura\u00e7\u00e3o"}\n').length > 0);
    assert.deepEqual(checkEnglishSurface('theme/assets/js/modules/citation.js', '// ABNT\nconst x = "Tradu\u00e7\u00e3o de";\n'), []);
    assert.deepEqual(checkEnglishSurface('theme/assets/js/modules/post-parser.js', 'const h = "refer\u00eancias";\n'), []);
    assert.deepEqual(checkEnglishSurface('theme/assets/js/modules/header.js', 'const lang = "pt-BR";\n'), []);
    assert.deepEqual(checkEnglishSurface('theme/assets/js/modules/footnotes-ui.js', 'const m = "Fechar nota";\n'), []);
    assert.deepEqual(checkEnglishSurface('theme/assets/css/components/footnotes.css', 'a::before { content: "Notas"; }\n'), []);
    assert.deepEqual(checkEnglishSurface('tests/visual/fixtures.js', 'const title = "Aten\u00e7\u00e3o";\n'), []);
});

test('lintRepo aggregates header, link, and English-surface violations across a temp tree', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'cisma-lint-repo-'));
    try {
        mkdirSync(path.join(dir, 'scripts'), { recursive: true });
        mkdirSync(path.join(dir, 'docs'), { recursive: true });
        writeFileSync(path.join(dir, 'README.md'), '# Repo\n\nSee [Architecture](docs/architecture.md).\n');
        writeFileSync(path.join(dir, 'docs/architecture.md'), '# Architecture\n\nBack to [README](../README.md).\n');
        writeFileSync(path.join(dir, 'scripts/ok.mjs'), '// Clean English helper.\nexport const ok = true;\n');

        const clean = lintRepo({ rootDir: dir });
        assert.deepEqual(clean.errors, []);
        assert.equal(clean.filesChecked, 3);

        writeFileSync(path.join(dir, 'scripts/bad.mjs'), 'export const bad = "n\u00e3o";\n');
        writeFileSync(path.join(dir, 'docs/guide.md'), 'Broken [link](missing.md).\n');
        const dirty = lintRepo({ rootDir: dir });
        assert.equal(dirty.errors.length, 3);
        assert.ok(dirty.errors.some((e) => e.includes('scripts/bad.mjs') && /header/i.test(e)));
        assert.ok(dirty.errors.some((e) => e.includes('scripts/bad.mjs') && /english/i.test(e)));
        assert.ok(dirty.errors.some((e) => e.includes('docs/guide.md') && /missing\.md/.test(e)));
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
