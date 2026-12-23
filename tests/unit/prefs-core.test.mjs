// Unit tests for Candidate 3 (Deep Reader Preferences Module): applyPrefs and createPrefs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPrefs, createPrefs } from '../../theme/assets/js/modules/prefs-core.js';

function createMemoryAdapter({ cookie = null, storage = null, themeDefault = 'light', dark = false, failCookieWrite = false } = {}) {
    const state = {
        cookie,
        storage,
        themeDefault,
        dark,
        applied: null,
        writes: 0,
    };
    const adapter = {
        state,
        readCookie: () => state.cookie,
        readStorage: () => state.storage,
        writeCookie: (_key, value) => {
            if (failCookieWrite) throw new Error('cookie blocked');
            state.cookie = value;
            state.writes++;
        },
        writeStorage: (_key, value) => { state.storage = value; },
        getThemeDefault: () => state.themeDefault,
        prefersDark: () => state.dark,
        apply: (theme, vars) => { state.applied = { theme, vars }; },
    };
    return adapter;
}

test('applyPrefs migrates legacy cookie strings ("wide", "tight", "system") safely', () => {
    const adapter = createMemoryAdapter({
        cookie: JSON.stringify({ margins: 'wide', spacing: 'tight', theme: 'system' }),
        themeDefault: 'light',
        dark: true,
    });
    const res = applyPrefs(adapter);
    assert.equal(res.theme, 'light');
    assert.equal(res.vars['--space-scale'], '0.85');
    assert.equal(res.vars['--measure-scale'], '1');
    assert.equal(res.vars['--gutter-scale'], '1.125');
});

test('applyPrefs resists prototype keys and malformed cookies by falling back to localStorage', () => {
    const protoAdapter = createMemoryAdapter({
        cookie: JSON.stringify({ margins: 'constructor', spacing: '__proto__', scale: 'toString', theme: 'valueOf' }),
    });
    const protoRes = applyPrefs(protoAdapter);
    assert.equal(protoRes.theme, 'light');
    assert.equal(protoRes.vars['--font-scale'], '1');
    assert.equal(protoRes.vars['--space-scale'], '1');

    const fallbackAdapter = createMemoryAdapter({
        cookie: '{broken-json',
        storage: JSON.stringify({ scale: 1.35, margins: 150, theme: 'dark' }),
    });
    const fbRes = applyPrefs(fallbackAdapter);
    assert.equal(fbRes.theme, 'dark');
    assert.equal(fbRes.vars['--font-scale'], '1.35');
    assert.equal(fbRes.vars['--measure-scale'], '1');
});

test('createPrefs steps, clamps without redundant writes, and resets without clobbering theme', () => {
    const adapter = createMemoryAdapter({ themeDefault: 'dark' });
    const prefs = createPrefs(adapter);

    let view = prefs.read();
    assert.equal(view.theme, 'dark');
    assert.equal(view.controls.scale.label, '100%');

    // Step scale up to max (150%): 4 steps
    for (let i = 0; i < 4; i++) view = prefs.step('scale', 1);
    assert.equal(view.controls.scale.label, '150%');
    assert.equal(view.controls.scale.atMax, true);
    // Stepping does not persist implicit Admin default theme as a reader choice
    assert.equal(JSON.parse(adapter.state.cookie).theme, undefined);

    const writesAtMax = adapter.state.writes;
    view = prefs.step('scale', 1); // clamped no-op
    assert.equal(adapter.state.writes, writesAtMax);

    // Explicitly pick light theme, then reset reading adjustments → theme stays light
    view = prefs.setTheme('light');
    assert.equal(view.theme, 'light');
    view = prefs.reset();
    assert.equal(view.theme, 'light');
    assert.equal(view.controls.scale.label, '100%');
    assert.equal(view.controls.margins.label, '100%');
    assert.equal(view.controls.spacing.label, '100%');
});

test('sync follows OS dark mode changes when themeDefault is system and reader has not chosen a theme', () => {
    const adapter = createMemoryAdapter({ themeDefault: 'system', dark: false });
    const prefs = createPrefs(adapter);
    assert.equal(prefs.sync().theme, 'light');

    adapter.state.dark = true;
    assert.equal(prefs.sync().theme, 'dark');

    // Once reader explicitly picks light, OS changes do not override it
    prefs.setTheme('light');
    adapter.state.dark = true;
    assert.equal(prefs.sync().theme, 'light');
});

test('cookie write errors do not crash and still fall back to localStorage + live apply', () => {
    const adapter = createMemoryAdapter({ failCookieWrite: true });
    const prefs = createPrefs(adapter);
    const view = prefs.setTheme('dark');
    assert.equal(view.theme, 'dark');
    assert.equal(adapter.state.applied.theme, 'dark');
    assert.equal(JSON.parse(adapter.state.storage).theme, 'dark');
});
