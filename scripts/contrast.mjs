// Checagem de contraste AA (WCAG 2.x, 4,5:1) dos tokens de cor nos temas claro e escuro.
//   node scripts/contrast.mjs                  lê theme/assets/css/base/variables.css
//   node scripts/contrast.mjs --accent=#864343   idem, com a cor de destaque do Admin (Settings → Brand,
//                                              aplicada em default.hbs) no lugar do padrão
// Sai com código 1 e lista os pares que falharam.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const AA = 4.5;
// [texto, fundo]: os pares em que o tema põe texto de leitura
export const PAIRS = [
    ['color-text-main', 'color-surface'],
    ['color-text-secondary', 'color-surface'],
    ['color-accent', 'color-surface'],
    ['color-btn-text', 'color-btn-bg'],
    ['color-text-main', 'color-surface-soft'],
    ['color-accent', 'color-surface-soft'], // rótulo "Nota", link atual do rodapé, paginação no hover
];

function rgb(hex) {
    let h = hex.trim().replace('#', '');
    if (h.length === 3) h = [...h].map((c) => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`cor não suportada: ${hex}`);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

function luminance(hex) {
    const [r, g, b] = rgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razão de contraste entre duas cores hex (1 a 21). */
export function ratio(hexA, hexB) {
    const [hi, lo] = [luminance(hexA), luminance(hexB)].sort((a, b) => b - a);
    return (hi + 0.05) / (lo + 0.05);
}

// Declarações --nome: valor de todos os blocos com o seletor dado, na ordem do arquivo
function declarations(css, selector) {
    const out = {};
    const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const re = new RegExp(`(^|[}\\s])${selector.replace(/[[\]"().]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'g');
    for (const block of plain.matchAll(re)) {
        for (const [, name, value] of block[2].matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) out[name] = value.trim();
    }
    return out;
}

function resolve(vars) {
    const get = (name, seen = new Set()) => {
        if (seen.has(name)) throw new Error(`referência circular em --${name}`);
        seen.add(name);
        const v = vars[name];
        const ref = v?.match(/^var\(--([\w-]+)\)$/);
        return ref ? get(ref[1], seen) : v;
    };
    return Object.fromEntries(Object.keys(vars).map((k) => [k, get(k)]));
}

/** Tokens resolvidos de cada tema. Só os blocos fora de @media: o tema não muda cor por largura. */
export function themes(css, overrides = {}) {
    const topLevel = css.replace(/@media[^{]*\{(?:[^{}]*\{[^}]*\})*[^{}]*\}/g, '');
    const light = { ...declarations(topLevel, ':root'), ...overrides };
    const dark = { ...light, ...declarations(topLevel, 'html[data-theme="dark"]') };
    return { light: resolve(light), dark: resolve(dark) };
}

/** Todos os pares dos dois temas, com a razão e se passam em AA. */
export function check(css, overrides) {
    return Object.entries(themes(css, overrides)).flatMap(([theme, t]) => PAIRS.map(([fg, bg]) => {
        const r = ratio(t[fg], t[bg]);
        return { theme, fg, bg, fgHex: t[fg], bgHex: t[bg], ratio: r, ok: r >= AA };
    }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const css = readFileSync(path.join(root, 'theme/assets/css/base/variables.css'), 'utf8');
    // As cores do Admin só valem no tema claro: o escuro as sobrescreve (variables.css)
    const overrides = Object.fromEntries(process.argv.slice(2).filter((a) => /^--[\w-]+=#/.test(a))
        .map((a) => { const [k, v] = a.slice(2).split('='); return [`color-${k}`, v]; }));
    const results = check(css, overrides);
    for (const r of results) {
        console.log(`${r.ok ? 'ok  ' : 'FALHA'} ${r.theme.padEnd(5)} ${r.fg} (${r.fgHex}) / ${r.bg} (${r.bgHex}): ${r.ratio.toFixed(2)}`);
    }
    const fails = results.filter((r) => !r.ok);
    if (fails.length) {
        console.error(`\n${fails.length} par(es) abaixo de ${AA}:1`);
        process.exit(1);
    }
}
