/**
 * Deep Reader Preferences Module (2-export seam preserving <head> tree-shaking).
 *
 * Persisted in first-party cookie `cisma_leitura` (1 year, frozen runtime contract) with
 * localStorage fallback. Nothing is sent to third parties.
 *
 * Exports:
 *  - applyPrefs(adapter?): blocking <head> path (tree-shakes createPrefs out of built/prefs.js).
 *  - createPrefs(adapter?): stateless store with { read, step, setTheme, reset, sync }.
 */
/* --- Preference schema & normalization --- */
const KEY = 'cisma_leitura';
const MAX_AGE = 60 * 60 * 24 * 365;
const MAX_PREFS_LENGTH = 512;

const STEPS = {
    scale: [0.75, 0.9, 1, 1.1, 1.2, 1.35, 1.5],
    width: [50, 75, 100, 125, 150],
    spacing: [0.85, 0.925, 1, 1.125, 1.25],
};
const DEFAULTS = { scale: 1, width: 100, spacing: 1 };
const THEMES = ['light', 'dark'];

// Legacy v0 cookies stored string labels; v1 stored inverted numeric `margins` (larger = narrower column)
const OLD_MARGINS = Object.assign(Object.create(null), { narrow: 50, normal: 100, wide: 150 });
const OLD_SPACINGS = Object.assign(Object.create(null), { tight: 0.85, normal: 1, loose: 1.25 });

function pick(kind, value, legacy = null) {
    const mapped = legacy && typeof value === 'string' && Object.hasOwn(legacy, value) ? legacy[value] : value;
    return STEPS[kind].includes(mapped) ? mapped : DEFAULTS[kind];
}

function resolveWidth(p) {
    if (p.width != null) return pick('width', p.width);
    if (p.margins != null) {
        const mapped = typeof p.margins === 'string' && Object.hasOwn(OLD_MARGINS, p.margins)
            ? OLD_MARGINS[p.margins]
            : p.margins;
        return STEPS.width.includes(mapped) ? 200 - mapped : DEFAULTS.width;
    }
    return DEFAULTS.width;
}

function parseJson(raw) {
    if (!raw || typeof raw !== 'string' || raw.length > MAX_PREFS_LENGTH) return null;
    try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

function normalizePrefs(raw) {
    const p = raw || {};
    const out = {
        scale: pick('scale', p.scale),
        spacing: pick('spacing', p.spacing, OLD_SPACINGS),
        width: resolveWidth(p),
    };
    // Omit theme unless explicitly chosen by the reader so Admin default remains effective
    if (THEMES.includes(p.theme)) out.theme = p.theme;
    return out;
}

function readStored(adapter) {
    let fromCookie = null;
    try { fromCookie = parseJson(adapter.readCookie(KEY)); } catch { /* ignore malformed cookie */ }
    if (fromCookie) return fromCookie;
    try { return parseJson(adapter.readStorage(KEY)) || {}; } catch { return {}; }
}

function resolveTheme(prefs, adapter) {
    if (prefs.theme) return prefs.theme;
    const fallback = adapter.getThemeDefault();
    if (THEMES.includes(fallback)) return fallback;
    return fallback === 'system' && adapter.prefersDark() ? 'dark' : 'light';
}

function computeVars(prefs) {
    return {
        '--font-scale': String(prefs.scale),
        '--space-scale': String(prefs.spacing),
        // Larger width step = wider reading column; narrower side gutter on mobile
        '--measure-scale': String(1.25 + (prefs.width - 100) / 200),
        '--gutter-scale': String(0.75 * (200 - prefs.width) / 100),
    };
}

function formatStep(kind, value) {
    return kind === 'width' ? `${value}%` : `${Math.round(value * 100)}%`;
}

function buildView(prefs, theme) {
    const controls = {};
    for (const [kind, steps] of Object.entries(STEPS)) {
        const value = prefs[kind];
        const i = steps.indexOf(value);
        controls[kind] = {
            value,
            label: formatStep(kind, value),
            atMin: i <= 0,
            atMax: i >= steps.length - 1,
        };
    }
    return { theme, controls };
}

/* --- Browser adapters --- */
function createBrowserHeadAdapter() {
    return {
        readCookie(key) {
            const raw = document.cookie.split(/;\s*/).find((c) => c.startsWith(`${key}=`));
            return raw ? decodeURIComponent(raw.slice(key.length + 1)) : null;
        },
        readStorage(key) {
            return localStorage.getItem(key);
        },
        getThemeDefault() {
            return document.documentElement.dataset.themeDefault;
        },
        prefersDark() {
            return window.matchMedia('(prefers-color-scheme: dark)').matches;
        },
        apply(theme, vars) {
            const root = document.documentElement;
            root.dataset.theme = theme;
            for (const [prop, val] of Object.entries(vars)) root.style.setProperty(prop, val);
            // Hardcoded hexes because prefs.js runs synchronously in <head> before screen.css loads;
            // values mirror --raw-night and --raw-paper in base/variables.css.
            const meta = document.querySelector('meta[name="theme-color"]');
            if (meta) meta.setAttribute('content', theme === 'dark' ? '#171311' : '#faf6f1');
        },
    };
}

function createBrowserPrefsAdapter() {
    return {
        ...createBrowserHeadAdapter(),
        writeCookie(key, value) {
            const secure = window.location.protocol === 'https:' ? '; Secure' : '';
            document.cookie = `${key}=${encodeURIComponent(value)}; Max-Age=${MAX_AGE}; Path=/; SameSite=Lax${secure}`;
        },
        writeStorage(key, value) {
            localStorage.setItem(key, value);
        },
    };
}

/* --- Public entry points --- */
/** Blocking <head> entry point: reads saved preferences and applies theme + CSS custom properties. */
export function applyPrefs(adapter = createBrowserHeadAdapter()) {
    const prefs = normalizePrefs(readStored(adapter));
    const theme = resolveTheme(prefs, adapter);
    const vars = computeVars(prefs);
    adapter.apply(theme, vars);
    return { theme, vars };
}

/** Stateless preferences store for UI controls and in-process tests. */
export function createPrefs(adapter = createBrowserPrefsAdapter()) {
    const load = () => normalizePrefs(readStored(adapter));

    function persistAndApply(prefs) {
        const serialized = JSON.stringify(prefs);
        if (serialized.length <= MAX_PREFS_LENGTH) {
            try { adapter.writeCookie?.(KEY, serialized); } catch { /* cookie write blocked */ }
            try { adapter.writeStorage?.(KEY, serialized); } catch { /* private browsing */ }
        }
        const theme = resolveTheme(prefs, adapter);
        adapter.apply(theme, computeVars(prefs));
        return buildView(prefs, theme);
    }

    function read() {
        const prefs = load();
        return buildView(prefs, resolveTheme(prefs, adapter));
    }

    function sync() {
        const prefs = load();
        const theme = resolveTheme(prefs, adapter);
        adapter.apply(theme, computeVars(prefs));
        return buildView(prefs, theme);
    }

    function step(kind, dir) {
        const steps = Object.hasOwn(STEPS, kind) ? STEPS[kind] : null;
        const prefs = load();
        if (!steps || (dir !== -1 && dir !== 1)) return buildView(prefs, resolveTheme(prefs, adapter));
        const currentIndex = steps.indexOf(prefs[kind]);
        const nextIndex = Math.max(0, Math.min(steps.length - 1, currentIndex + dir));
        if (nextIndex === currentIndex) return buildView(prefs, resolveTheme(prefs, adapter));
        return persistAndApply({ ...prefs, [kind]: steps[nextIndex] });
    }

    function setTheme(theme) {
        const prefs = load();
        if (!THEMES.includes(theme)) return buildView(prefs, resolveTheme(prefs, adapter));
        return persistAndApply({ ...prefs, theme });
    }

    // Reset typography controls only; preserve the reader's explicit theme choice
    function reset() {
        const prefs = load();
        const next = { ...DEFAULTS };
        if (prefs.theme) next.theme = prefs.theme;
        return persistAndApply(next);
    }

    return { read, step, setTheme, reset, sync };
}
