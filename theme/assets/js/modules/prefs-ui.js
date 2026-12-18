/**
 * Controles das preferências: tema (na gaveta ☰ e no painel "Aa") e o painel "Aa"
 * (tamanho, margens e espaçamento, só em leitura; "Restaurar padrão" volta os três a 100%).
 * Tudo fora de #swup: initPrefsUI() roda uma vez.
 */
import { DEFAULTS, STEPS, applyPrefs, currentTheme, formatStep, readPrefs, savePrefs } from './prefs-core.js';
import { bindPopover } from './popover.js';

let started = false;
const popovers = [];

/** Sincroniza todos os controles com as preferências salvas. */
function render(prefs = readPrefs()) {
    const theme = currentTheme(prefs);
    document.querySelectorAll('[data-theme-set]').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.themeSet === theme));
    });
    Object.entries(STEPS).forEach(([kind, steps]) => {
        document.querySelectorAll(`[data-step-value="${kind}"]`).forEach((out) => {
            out.textContent = formatStep(kind, prefs[kind]);
        });
        const i = steps.indexOf(prefs[kind]);
        document.querySelectorAll(`[data-step="${kind}"]`).forEach((btn) => {
            btn.disabled = Number(btn.dataset.dir) < 0 ? i <= 0 : i >= steps.length - 1;
        });
    });
}

function update(change) {
    const prefs = { ...readPrefs(), ...change };
    savePrefs(prefs);
    applyPrefs(prefs);
    render(prefs);
}

function bind(toggleId, panelId) {
    const toggle = document.getElementById(toggleId);
    const panel = document.getElementById(panelId);
    if (toggle && panel) popovers.push(bindPopover(toggle, panel, { onOpen: () => render() }));
}

export function closePopovers() {
    popovers.forEach((p) => p.close());
}

export function initPrefsUI() {
    if (started) return;
    started = true;
    bind('reading-toggle', 'reading-panel');

    document.addEventListener('click', (e) => {
        const theme = e.target.closest('[data-theme-set]');
        if (theme) return update({ theme: theme.dataset.themeSet });
        if (e.target.closest('[data-prefs-reset]')) return update(DEFAULTS);
        const step = e.target.closest('[data-step]');
        if (!step) return;
        const kind = step.dataset.step;
        const steps = STEPS[kind];
        const i = steps.indexOf(readPrefs()[kind]) + Number(step.dataset.dir);
        update({ [kind]: steps[Math.max(0, Math.min(steps.length - 1, i))] });
    });

    render();
}
