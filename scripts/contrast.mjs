// WCAG 2.1 contrast check for light and dark theme tokens (4.5:1 text AA; 3.0:1 UI controls SC 1.4.11).
//   node scripts/contrast.mjs                   reads theme/assets/css/base/variables.css
//   node scripts/contrast.mjs --accent=#864343  overrides light-mode accent with Ghost Admin Brand color
// Exits with code 1 and lists failing pairs or malformed CLI flags.
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/* --- Token pairs --- */
const AA = 4.5;
const UI_AA = 3.0;

// [foreground, background] text contrast pairs (WCAG 2.1 SC 1.4.3 ≥ 4.5:1)
export const PAIRS = [
    ['color-text-main', 'color-surface'],
    ['color-text-secondary', 'color-surface'],
    ['color-accent', 'color-surface'],
    ['color-accent-strong', 'color-surface'],
    ['color-btn-text', 'color-btn-bg'],
    ['color-btn-text', 'color-accent-strong'],
    ['color-text-main', 'color-surface-soft'],
    ['color-text-secondary', 'color-surface-soft'],
    ['color-accent', 'color-surface-soft'],
    ['color-accent-strong', 'color-surface-soft'],
    ['color-text-main', 'color-surface-elevated'],
    ['color-text-secondary', 'color-surface-elevated'],
    ['color-status-success', 'color-surface'],
    ['color-status-success', 'color-surface-soft'],
    ['color-status-error', 'color-surface'],
    ['color-status-error', 'color-surface-soft'],
    ['color-text-main', 'color-highlight'],
    ['color-text-main', 'color-border'],
];

// [control border, background] non-text contrast pairs (WCAG 2.1 SC 1.4.11 ≥ 3.0:1)
export const UI_PAIRS = [
    ['color-border-control', 'color-surface'],
    ['color-border-control', 'color-surface-soft'],
    ['color-border-control', 'color-surface-elevated'],
];

/* --- Color math & CSS parsing --- */
function rgb(hex) {
    let h = String(hex ?? '').trim().replace('#', '');
    if (h.length === 3) h = [...h].map((c) => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`unsupported hex color: ${hex}`);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

function luminance(hex) {
    const [r, g, b] = rgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio between two hex colors (1 to 21). */
export function ratio(hexA, hexB) {
    const [hi, lo] = [luminance(hexA), luminance(hexB)].sort((a, b) => b - a);
    return (hi + 0.05) / (lo + 0.05);
}

/** Brace-depth scanner extracting top-level selector blocks (ignores @media/@container/@supports). */
function topLevelBlocks(css) {
    const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const blocks = [];
    let i = 0;
    while (i < plain.length) {
        const open = plain.indexOf('{', i);
        if (open === -1) break;
        const prelude = plain.slice(i, open).trim();
        let depth = 1;
        let j = open + 1;
        while (j < plain.length && depth > 0) {
            if (plain[j] === '{') depth++;
            else if (plain[j] === '}') depth--;
            j++;
        }
        const body = plain.slice(open + 1, j - 1);
        if (!prelude.startsWith('@')) {
            const selectors = prelude.split(',').map((s) => s.trim()).filter(Boolean);
            blocks.push({ selectors, body });
        }
        i = j;
    }
    return blocks;
}

function declarations(blocks, selector) {
    const out = Object.create(null);
    for (const block of blocks) {
        if (!block.selectors.includes(selector)) continue;
        for (const [, name, value] of block.body.matchAll(/--([\w-]+)\s*:\s*([^;}]+)(?:;|$)/g)) {
            out[name] = value.trim();
        }
    }
    return out;
}

function resolve(vars) {
    const get = (name, seen = new Set()) => {
        if (!Object.hasOwn(vars, name)) throw new Error(`missing CSS token: --${name}`);
        if (seen.has(name)) throw new Error(`circular reference in --${name}`);
        seen.add(name);
        const v = vars[name];
        const ref = v?.match(/^var\(--([\w-]+)\)$/);
        return ref ? get(ref[1], seen) : v;
    };
    const resolved = Object.create(null);
    for (const key of Object.keys(vars)) {
        resolved[key] = get(key);
    }
    return resolved;
}

/** Resolved tokens for light and dark themes from top-level rules. */
export function themes(css, overrides = {}) {
    const blocks = topLevelBlocks(css);
    const light = Object.assign(Object.create(null), declarations(blocks, ':root'), overrides);
    const dark = Object.assign(Object.create(null), light, declarations(blocks, 'html[data-theme="dark"]'));
    return { light: resolve(light), dark: resolve(dark) };
}

/* --- Contrast checks --- */
const VALID_TOKENS = new Set([...PAIRS, ...UI_PAIRS].flat());

/** Parse and validate CLI override flags (--accent=#864343). */
export function parseCliOverrides(argv) {
    const overrides = Object.create(null);
    for (const arg of argv) {
        const match = arg.match(/^--([\w-]+)=(#[0-9a-f]{3}(?:[0-9a-f]{3})?)$/i);
        if (!match) throw new Error(`invalid CLI argument (expected --token=#hex): ${arg}`);
        const key = `color-${match[1]}`;
        if (!VALID_TOKENS.has(key)) throw new Error(`unknown color token override: --${match[1]}`);
        overrides[key] = match[2];
    }
    return overrides;
}

function requireToken(tokens, theme, name) {
    if (!Object.hasOwn(tokens, name)) {
        throw new Error(`missing CSS token in ${theme} theme: --${name}`);
    }
    return tokens[name];
}

/** Evaluate all configured text and UI pairs across light and dark themes. */
export function check(css, overrides) {
    const evalPair = (theme, tokens, fg, bg, min) => {
        const fgHex = requireToken(tokens, theme, fg);
        const bgHex = requireToken(tokens, theme, bg);
        const r = ratio(fgHex, bgHex);
        return { theme, fg, bg, fgHex, bgHex, ratio: r, min, ok: r >= min };
    };
    return Object.entries(themes(css, overrides)).flatMap(([theme, t]) => [
        ...PAIRS.map(([fg, bg]) => evalPair(theme, t, fg, bg, AA)),
        ...UI_PAIRS.map(([fg, bg]) => evalPair(theme, t, fg, bg, UI_AA)),
    ]);
}

/* --- CLI entrypoint --- */
function isMainModule() {
    if (!process.argv[1]) return false;
    try {
        return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
    } catch {
        return false;
    }
}

if (isMainModule()) {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const css = readFileSync(path.join(root, 'theme/assets/css/base/variables.css'), 'utf8');
    let overrides;
    try {
        overrides = parseCliOverrides(process.argv.slice(2));
    } catch (e) {
        console.error(e.message);
        process.exit(1);
    }
    const results = check(css, overrides);
    for (const r of results) {
        console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.theme.padEnd(5)} ${r.fg} (${r.fgHex}) / ${r.bg} (${r.bgHex}): ${r.ratio.toFixed(2)} (min ${r.min.toFixed(1)})`);
    }
    const fails = results.filter((r) => !r.ok);
    if (fails.length) {
        console.error(`\n${fails.length} pair(s) failed minimum contrast`);
        process.exit(1);
    }
}
