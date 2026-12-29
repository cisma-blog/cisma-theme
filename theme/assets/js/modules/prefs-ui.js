/**
 * Reader preferences UI controls: theme toggle (Drawer and Reading Panel) and reading steppers
 * (font scale, width, line spacing, and reset). Lives outside #swup; zero overlay coupling.
 */
import { createPrefs } from './prefs-core.js';

let started = false;
let store = null;

function render(view) {
    document.querySelectorAll('[data-theme-set]').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.themeSet === view.theme));
    });
    for (const [kind, control] of Object.entries(view.controls)) {
        document.querySelectorAll(`[data-step-value="${kind}"]`).forEach((out) => {
            out.textContent = control.label;
        });
        document.querySelectorAll(`[data-step="${kind}"]`).forEach((btn) => {
            const atLimit = Number(btn.dataset.dir) < 0 ? control.atMin : control.atMax;
            btn.setAttribute('aria-disabled', String(atLimit));
        });
    }
}

function onControlClick(e) {
    const theme = e.target.closest('[data-theme-set]');
    if (theme) { render(store.setTheme(theme.dataset.themeSet)); return; }
    if (e.target.closest('[data-prefs-reset]')) { render(store.reset()); return; }
    const step = e.target.closest('[data-step]');
    if (!step || step.getAttribute('aria-disabled') === 'true') return;
    render(store.step(step.dataset.step, Number(step.dataset.dir)));
}

/** Sync all preference controls when the Reading Panel opens or preferences change outside it. */
export function refreshPrefsUI() {
    if (!store) store = createPrefs();
    render(store.read());
}

export function initPrefsUI() {
    if (started) return;
    started = true;
    store = createPrefs();

    for (const id of ['drawer', 'reading-panel']) {
        document.getElementById(id)?.addEventListener('click', onControlClick);
    }

    // OS scheme changes only alter the active theme when Admin defaults to system and the reader has no explicit choice
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onSchemeChange = () => render(store.sync());
    mq?.addEventListener?.('change', onSchemeChange);

    render(store.read());
}
