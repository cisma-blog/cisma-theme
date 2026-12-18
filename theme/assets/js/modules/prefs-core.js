/**
 * Preferências do leitor, guardadas no próprio navegador: cookie do site (1 ano) e
 * localStorage de reserva. Nada é enviado a terceiros; o Ghost ignora o cookie.
 *   html[data-theme]   light | dark: a escolha do leitor ou, sem ela, o tema inicial do Admin
 *                      (html[data-theme-default]: light | dark | system, que segue o sistema)
 *   --font-scale       tamanho do texto do artigo
 *   --space-scale      espaçamento: entrelinhas e espaço entre parágrafos
 *   --measure-scale    largura da coluna de leitura (margens)
 *   --gutter-scale     margem lateral mínima (o que conta no celular)
 * As variáveis são usadas em variables.css e layouts/post.css.
 */
const KEY = 'cisma_leitura';
const MAX_AGE = 60 * 60 * 24 * 365;
export const SCALES = [0.75, 0.9, 1, 1.1, 1.2, 1.35, 1.5];
const MARGIN_STEPS = [50, 75, 100, 125, 150];
const SPACING_STEPS = [0.85, 0.925, 1, 1.125, 1.25];
export const STEPS = { scale: SCALES, margins: MARGIN_STEPS, spacing: SPACING_STEPS };
const THEMES = ['light', 'dark'];
// Cookies de versões anteriores guardavam nomes em vez de números
const OLD_MARGINS = { narrow: 50, normal: 100, wide: 150 };
const OLD_SPACINGS = { tight: 0.85, normal: 1, loose: 1.25 };
export const DEFAULTS = { scale: 1, margins: 100, spacing: 1 };

/** Texto do valor de um passo: "100%". */
export function formatStep(kind, value) {
    return kind === 'margins' ? `${value}%` : `${Math.round(value * 100)}%`;
}

function pick(kind, value, legacy = {}) {
    const v = value in legacy ? legacy[value] : value;
    return STEPS[kind].includes(v) ? v : DEFAULTS[kind];
}

function readCookie() {
    const raw = document.cookie.split('; ').find((c) => c.startsWith(`${KEY}=`));
    return raw ? decodeURIComponent(raw.slice(KEY.length + 1)) : null;
}

function readStored() {
    try { return JSON.parse(readCookie() || localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

export function readPrefs() {
    const p = readStored();
    return {
        scale: pick('scale', p.scale),
        spacing: pick('spacing', p.spacing, OLD_SPACINGS),
        margins: pick('margins', p.margins, OLD_MARGINS),
        // Sem escolha do leitor, fica de fora: o que se grava é só o que ele escolheu.
        // Limite conhecido: versões anteriores gravavam o tema mesmo sem escolha; quem tem esse cookie
        // fica no tema gravado ("light", quase sempre) e não vê o tema inicial do Admin até escolher outro.
        theme: THEMES.includes(p.theme) ? p.theme : undefined,
    };
}

/** Tema em uso: o escolhido pelo leitor ou o tema inicial do Admin. */
export function currentTheme(prefs = readPrefs()) {
    if (prefs.theme) return prefs.theme;
    const fallback = document.documentElement.dataset.themeDefault;
    if (THEMES.includes(fallback)) return fallback;
    return fallback === 'system' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function savePrefs(prefs) {
    const value = JSON.stringify(prefs);
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${KEY}=${encodeURIComponent(value)}; Max-Age=${MAX_AGE}; Path=/; SameSite=Lax${secure}`;
    try { localStorage.setItem(KEY, value); } catch { /* modo privado: fica só o cookie */ }
}

export function applyPrefs(prefs = readPrefs()) {
    const root = document.documentElement;
    root.dataset.theme = currentTheme(prefs);
    root.style.setProperty('--font-scale', String(prefs.scale));
    root.style.setProperty('--space-scale', String(prefs.spacing));
    // Mais margem = coluna mais estreita; no celular, margem lateral maior
    root.style.setProperty('--measure-scale', String(1.25 - (prefs.margins - 100) / 200));
    root.style.setProperty('--gutter-scale', String(0.75 * prefs.margins / 100));
}
