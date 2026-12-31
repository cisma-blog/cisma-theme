// Unit tests for WCAG 2.1 contrast calculation, CSS token parsing, and CLI flag validation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ratio, themes, check, parseCliOverrides, PAIRS, UI_PAIRS } from './contrast.mjs';

const FULL_TOKENS = `
:root {
  /* comment containing braces { --color-text-main: #fff; } must be ignored */
  --color-text-main: #111111;
  --color-text-secondary: #333333;
  --color-accent: #864343;
  --color-accent-strong: #5a1c26;
  --color-surface: #ffffff;
  --color-surface-soft: #f3ebe0;
  --color-surface-elevated: #ffffff;
  --color-btn-bg: var(--color-accent);
  --color-btn-text: #ffffff;
  --color-status-success: #2d6a4f;
  --color-status-error: #8b2635;
  --color-highlight: #ffecd2;
  --color-border: #d9cfc2;
  --color-border-control: #767676
}
@media (max-width: 768px) {
  :root { --color-text-main: #ff00ff; }
}
`;

test('black on white equals 21:1', () => {
    assert.ok(Math.abs(ratio('#000000', '#ffffff') - 21) < 0.01);
});

test('#777 on white is ~4.48:1 (fails 4.5:1 AA)', () => {
    assert.ok(Math.abs(ratio('#777777', '#ffffff') - 4.48) < 0.01);
});

test('color order does not matter and short 3-digit hex is accepted', () => {
    assert.equal(ratio('#fff', '#000'), ratio('#000000', '#ffffff'));
});

test('resolves light and dark tokens while ignoring comments with braces, @media blocks, and optional final semicolon', () => {
    const css = `${FULL_TOKENS}
html[data-theme="dark"] { --color-text-main: #eeeeee; --color-surface: #111111 }`;
    const t = themes(css);
    assert.equal(t.light['color-text-main'], '#111111');
    assert.equal(t.light['color-border-control'], '#767676');
    assert.equal(t.dark['color-text-main'], '#eeeeee');
    assert.equal(t.dark['color-surface'], '#111111');
});

test('check reports failing text and UI control pairs, including color-surface-elevated', () => {
    const css = FULL_TOKENS.replace('--color-text-main: #111111;', '--color-text-main: #777777;');
    const fails = check(css).filter((r) => !r.ok);
    assert.ok(fails.some((r) => r.fg === 'color-text-main' && r.bg === 'color-surface'));
    assert.ok(fails.some((r) => r.fg === 'color-text-main' && r.bg === 'color-surface-elevated'));
    assert.ok(PAIRS.some(([fg, bg]) => fg === 'color-accent' && bg === 'color-surface-soft'));
    assert.ok(PAIRS.some(([fg, bg]) => fg === 'color-text-main' && bg === 'color-surface-elevated'));
    assert.ok(PAIRS.some(([fg, bg]) => fg === 'color-text-secondary' && bg === 'color-surface-elevated'));
    assert.ok(UI_PAIRS.some(([fg, bg]) => fg === 'color-border-control' && bg === 'color-surface'));
    assert.ok(UI_PAIRS.some(([fg, bg]) => fg === 'color-border-control' && bg === 'color-surface-elevated'));
});

test('themes and check reject circular var() references, prototype-key collisions, malformed hex, and missing tokens', () => {
    assert.throws(
        () => themes(':root { --a: var(--a); }'),
        /circular reference in --a/,
    );
    assert.throws(
        () => themes(':root { --a: var(--b); --b: var(--a); }'),
        /circular reference/,
    );
    for (const proto of ['toString', 'constructor', '__proto__']) {
        assert.throws(
            () => themes(`:root { --color-btn-bg: var(--${proto}); }`),
            new RegExp(`missing CSS token: --${proto}`),
        );
    }
    for (const badHex of ['#12', '#12345', '#gggggg', '', 'rgb(0,0,0)']) {
        assert.throws(
            () => ratio(badHex, '#ffffff'),
            /unsupported hex color/,
            `expected rejection for hex=${badHex}`,
        );
    }
    const missingElevated = FULL_TOKENS.replace(/--color-surface-elevated:[^;]+;\n/, '');
    assert.throws(
        () => check(missingElevated),
        /missing CSS token.*color-surface-elevated/i,
    );
    assert.equal(Object.getPrototypeOf(themes(':root { --color-text-main: #111111; }').light), null);
});

test('parseCliOverrides accepts valid --accent=#hex and rejects malformed or unknown flags', () => {
    assert.deepEqual(
        parseCliOverrides(['--accent=#864343']),
        Object.assign(Object.create(null), { 'color-accent': '#864343' }),
    );
    assert.throws(() => parseCliOverrides(['--accent=864343']), /invalid CLI argument/);
    assert.throws(() => parseCliOverrides(['--foo']), /invalid CLI argument/);
    assert.throws(() => parseCliOverrides(['--color-accent=#864343']), /unknown color token/i);
    assert.throws(() => parseCliOverrides(['--nonexistent=#111111']), /unknown color token/i);
});
