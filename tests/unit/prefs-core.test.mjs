// Unit tests for Deep Reader Preferences Module: applyPrefs and createPrefs.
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

test('applyPrefs migrates legacy v0 string and v1 numeric margins cookies to inverted width', () => {
    const v0Wide = applyPrefs(createMemoryAdapter({
        cookie: JSON.stringify({ margins: 'wide', spacing: 'tight', theme: 'system' }),
        themeDefault: 'light',
        dark: true,
    }));
    assert.equal(v0Wide.theme, 'light');
    assert.equal(v0Wide.vars['--space-scale'], '0.85');
    assert.equal(v0Wide.vars['--measure-scale'], '1');
    assert.equal(v0Wide.vars['--gutter-scale'], '1.125');

    const v0Narrow = applyPrefs(createMemoryAdapter({
        cookie: JSON.stringify({ margins: 'narrow' }),
    }));
    assert.equal(v0Narrow.vars['--measure-scale'], '1.5');
    assert.equal(v0Narrow.vars['--gutter-scale'], '0.375');

    for (const [oldMargins, expectedWidth, expectedMeasure, expectedGutter] of [
        [50, 150, '1.5', '0.375'],
        [75, 125, '1.375', '0.5625'],
        [100, 100, '1.25', '0.75'],
        [125, 75, '1.125', '0.9375'],
        [150, 50, '1', '1.125'],
    ]) {
        const adapter = createMemoryAdapter({ cookie: JSON.stringify({ margins: oldMargins }) });
        const view = createPrefs(adapter).read();
        assert.equal(view.controls.width.value, expectedWidth);
        const applied = applyPrefs(adapter);
        assert.equal(applied.vars['--measure-scale'], expectedMeasure);
        assert.equal(applied.vars['--gutter-scale'], expectedGutter);
    }

    // Explicit width takes precedence over legacy margins
    const both = createPrefs(createMemoryAdapter({ cookie: JSON.stringify({ width: 150, margins: 150 }) })).read();
    assert.equal(both.controls.width.value, 150);
});

test('applyPrefs resists prototype keys and malformed cookies by falling back to localStorage', () => {
    const protoAdapter = createMemoryAdapter({
        cookie: JSON.stringify({ margins: 'constructor', spacing: '__proto__', scale: 'toString', theme: 'valueOf' }),
    });
    const protoRes = applyPrefs(protoAdapter);
    assert.equal(protoRes.theme, 'light');
    assert.equal(protoRes.vars['--font-scale'], '1');
    assert.equal(protoRes.vars['--space-scale'], '1');
    assert.equal(protoRes.vars['--measure-scale'], '1.25');
    assert.equal(protoRes.vars['--gutter-scale'], '0.75');

    const fallbackAdapter = createMemoryAdapter({
        cookie: '{broken-json',
        storage: JSON.stringify({ scale: 1.35, width: 50, theme: 'dark' }),
    });
    const fbRes = applyPrefs(fallbackAdapter);
    assert.equal(fbRes.theme, 'dark');
    assert.equal(fbRes.vars['--font-scale'], '1.35');
    assert.equal(fbRes.vars['--measure-scale'], '1');
    assert.equal(fbRes.vars['--gutter-scale'], '1.125');
});

test('createPrefs steps width up to widen column, clamps without redundant writes, and resets without clobbering theme', () => {
    const adapter = createMemoryAdapter({ themeDefault: 'dark' });
    const prefs = createPrefs(adapter);

    let view = prefs.read();
    assert.equal(view.theme, 'dark');
    assert.equal(view.controls.scale.label, '100%');
    assert.equal(view.controls.width.label, '100%');

    // Step width up to max (150%): widens measure (1.5) and narrows gutter (0.375)
    view = prefs.step('width', 1);
    assert.equal(view.controls.width.label, '125%');
    assert.equal(adapter.state.applied.vars['--measure-scale'], '1.375');
    assert.equal(adapter.state.applied.vars['--gutter-scale'], '0.5625');
    view = prefs.step('width', 1);
    assert.equal(view.controls.width.label, '150%');
    assert.equal(view.controls.width.atMax, true);
    assert.equal(adapter.state.applied.vars['--measure-scale'], '1.5');
    assert.equal(adapter.state.applied.vars['--gutter-scale'], '0.375');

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
    assert.equal(view.controls.width.label, '100%');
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

test('createPrefs.step ignores prototype keys without throwing or writing', () => {
    const adapter = createMemoryAdapter({ cookie: JSON.stringify({ scale: 1.1, width: 125, spacing: 1.125 }) });
    const prefs = createPrefs(adapter);
    const beforeCookie = adapter.state.cookie;
    const beforeStorage = adapter.state.storage;

    assert.doesNotThrow(() => {
        const view1 = prefs.step('toString', 1);
        const view2 = prefs.step('constructor', -1);
        assert.equal(view1.controls.scale.value, 1.1);
        assert.equal(view2.controls.width.value, 125);
        assert.equal(view2.controls.spacing.value, 1.125);
    });
    assert.equal(adapter.state.cookie, beforeCookie);
    assert.equal(adapter.state.storage, beforeStorage);
    assert.equal(adapter.state.writes, 0);
});

test('createPrefs caps cookie/storage length at 512 chars, treats null width as unset, and enforces strict dir in step()', () => {
    const oversize = JSON.stringify({ scale: 1.2, pad: 'x'.repeat(520) });
    const cappedAdapter = createMemoryAdapter({
        cookie: oversize,
        storage: JSON.stringify({ scale: 1.35, width: 75 }),
    });
    const capped = applyPrefs(cappedAdapter);
    assert.equal(capped.vars['--font-scale'], '1.35');
    assert.equal(capped.vars['--measure-scale'], '1.125');

    const bothOversize = applyPrefs(createMemoryAdapter({ cookie: oversize, storage: oversize }));
    assert.equal(bothOversize.vars['--font-scale'], '1');

    const nullWidth = createPrefs(createMemoryAdapter({
        cookie: JSON.stringify({ width: null, margins: 50 }),
    })).read();
    assert.equal(nullWidth.controls.width.value, 150);

    const dirAdapter = createMemoryAdapter({ cookie: JSON.stringify({ scale: 1 }) });
    const dirPrefs = createPrefs(dirAdapter);
    for (const badDir of [0, 2, -2, '1', '-1', NaN, null, undefined, true]) {
        const view = dirPrefs.step('scale', badDir);
        assert.equal(view.controls.scale.value, 1, String(badDir));
    }
    assert.equal(dirAdapter.state.writes, 0);
    assert.equal(dirPrefs.step('scale', 1).controls.scale.value, 1.1);
    assert.equal(dirPrefs.step('scale', -1).controls.scale.value, 1);
});

test('createPrefs handles QuotaExceededError, enforces min clamps without redundant writes, and falls back on invalid themeDefault', () => {
    const quotaAdapter = {
        ...createMemoryAdapter({ themeDefault: 'sepia' }),
        writeStorage: () => {
            const err = new Error('Quota exceeded');
            err.name = 'QuotaExceededError';
            throw err;
        },
    };
    const quotaPrefs = createPrefs(quotaAdapter);
    assert.equal(quotaPrefs.read().theme, 'light');
    const themed = quotaPrefs.setTheme('dark');
    assert.equal(themed.theme, 'dark');
    assert.equal(quotaAdapter.state.applied.theme, 'dark');
    assert.equal(JSON.parse(quotaAdapter.state.cookie).theme, 'dark');

    for (const invalidDefault of ['sepia', '', null, undefined, 'system']) {
        const res = applyPrefs(createMemoryAdapter({ themeDefault: invalidDefault, dark: false }));
        assert.equal(res.theme, 'light', String(invalidDefault));
    }

    const minAdapter = createMemoryAdapter({ cookie: JSON.stringify({ scale: 0.75, width: 50, spacing: 0.85 }) });
    const minPrefs = createPrefs(minAdapter);
    const minView = minPrefs.read();
    assert.equal(minView.controls.scale.atMin, true);
    assert.equal(minView.controls.width.atMin, true);
    assert.equal(minView.controls.spacing.atMin, true);
    minPrefs.step('scale', -1);
    minPrefs.step('width', -1);
    minPrefs.step('spacing', -1);
    assert.equal(minAdapter.state.writes, 0);
});
