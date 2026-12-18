// Testes do cálculo de contraste (WCAG 2.x) e da leitura dos tokens de variables.css.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ratio, themes, check, PAIRS } from './contrast.mjs';

test('preto sobre branco dá 21:1', () => {
    assert.ok(Math.abs(ratio('#000000', '#ffffff') - 21) < 0.01);
});

test('#777 sobre branco dá ~4,48:1 (reprova AA por pouco)', () => {
    assert.ok(Math.abs(ratio('#777777', '#ffffff') - 4.48) < 0.01);
});

test('a ordem das cores não importa e aceita hex curto', () => {
    assert.equal(ratio('#fff', '#000'), ratio('#000000', '#ffffff'));
});

test('resolve os tokens dos dois temas a partir dos --raw-*', () => {
    const css = `:root { --raw-a: #111111; --raw-b: #eeeeee; --color-text-main: var(--raw-a); --color-surface: var(--raw-b); }
html[data-theme="dark"] { --color-text-main: var(--raw-b); --color-surface: var(--raw-a); }`;
    const t = themes(css);
    assert.equal(t.light['color-text-main'], '#111111');
    assert.equal(t.dark['color-text-main'], '#eeeeee');
    assert.equal(t.dark['color-surface'], '#111111');
});

test('check lista o par que reprova', () => {
    const css = `:root { --color-text-main: #777777; --color-text-secondary: #000; --color-accent: #000; --color-surface: #ffffff;
--color-surface-soft: #ffffff; --color-btn-bg: var(--color-accent); --color-btn-text: #ffffff; }`;
    const fails = check(css).filter((r) => !r.ok);
    assert.ok(fails.some((r) => r.fg === 'color-text-main' && r.bg === 'color-surface'));
});

test('confere o destaque também sobre o fundo secundário', () => {
    assert.ok(PAIRS.some(([fg, bg]) => fg === 'color-accent' && bg === 'color-surface-soft'));
});
