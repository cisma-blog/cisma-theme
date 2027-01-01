// Unit tests for Candidate 2 (Deep Overlay Module): createOverlayRegistry and parseDurationMs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOverlayRegistry, parseDurationMs } from '../../theme/assets/js/modules/overlay.js';

function createFakeAdapter(exitDurationMs = 180) {
    const state = {};
    const events = [];
    const timers = new Map();
    let nextTimer = 1;

    const ensure = (id) => (state[id] ??= { expanded: false, hidden: true, inert: true, dataOpen: false, modalBg: false });

    const adapter = {
        state,
        events,
        timers,
        setExpanded: (id, v) => { ensure(id).expanded = v; },
        setHidden: (id, v) => { ensure(id).hidden = v; },
        setInert: (id, v) => { ensure(id).inert = v; },
        setDataOpen: (id, v) => { ensure(id).dataOpen = v; },
        reflow: (id) => { events.push(`reflow:${id}`); },
        getExitDurationMs: () => exitDurationMs,
        setModalBackground: (id, v) => { ensure(id).modalBg = v; },
        focusToggle: (id) => { events.push(`focusToggle:${id}`); },
        focusInitial: (id) => { events.push(`focusInitial:${id}`); },
        setTimer: (fn, ms) => {
            const id = nextTimer++;
            timers.set(id, { fn, ms });
            return id;
        },
        clearTimer: (id) => { timers.delete(id); },
        flushTimers() {
            for (const [id, t] of [...timers.entries()]) {
                timers.delete(id);
                t.fn();
            }
        },
    };
    return adapter;
}

test('parseDurationMs handles s, ms, comma lists, and invalid values', () => {
    assert.equal(parseDurationMs('0.22s'), 220);
    assert.equal(parseDurationMs('180ms'), 180);
    assert.equal(parseDurationMs('0.18s, 0.25s'), 250);
    assert.equal(parseDurationMs('0s, 0s'), 0);
    assert.equal(parseDurationMs(''), 0);
    assert.equal(parseDurationMs('auto'), 0);
});

test('animated exit keeps overlay visible until finishExit or timer, and cancels hide on reopen mid-exit', () => {
    const adapter = createFakeAdapter(200);
    const reg = createOverlayRegistry(adapter);
    reg.register({ id: 'drawer', modal: true });

    reg.open('drawer');
    assert.deepEqual(adapter.state.drawer, { expanded: true, hidden: false, inert: false, dataOpen: true, modalBg: true });
    assert.deepEqual(adapter.events, ['reflow:drawer', 'focusInitial:drawer']);

    reg.close('drawer', 'dismiss');
    assert.equal(adapter.state.drawer.dataOpen, false);
    assert.equal(adapter.state.drawer.inert, true);
    assert.equal(adapter.state.drawer.modalBg, false);
    assert.equal(adapter.state.drawer.hidden, false); // still animating out
    assert.equal(adapter.timers.size, 1);
    assert.equal(adapter.events.at(-1), 'focusToggle:drawer');

    // Reopen mid-exit cancels pending hide timer
    reg.open('drawer');
    assert.equal(adapter.timers.size, 0);
    assert.equal(adapter.state.drawer.hidden, false);

    // Close again and complete via transitionend (finishExit)
    reg.close('drawer', 'dismiss');
    reg.finishExit('drawer');
    assert.equal(adapter.state.drawer.hidden, true);
    assert.equal(adapter.timers.size, 0);
});

test('animated exit hides overlay when fallback timer fires via flushTimers()', () => {
    const adapter = createFakeAdapter(200);
    const reg = createOverlayRegistry(adapter);
    reg.register({ id: 'drawer', modal: true });

    reg.open('drawer');
    reg.close('drawer', 'dismiss');
    assert.equal(adapter.state.drawer.hidden, false);
    assert.equal(adapter.timers.size, 1);

    adapter.flushTimers();
    assert.equal(adapter.state.drawer.hidden, true);
    assert.equal(adapter.timers.size, 0);
});

test('reduced motion (0ms) hides synchronously without scheduling a timer', () => {
    const adapter = createFakeAdapter(0);
    const reg = createOverlayRegistry(adapter);
    reg.register({ id: 'reading', modal: false });

    reg.open('reading');
    reg.close('reading', 'dismiss');
    assert.equal(adapter.state.reading.hidden, true);
    assert.equal(adapter.timers.size, 0);
});

test('mutual exclusion preempts open overlay without stealing focus', () => {
    const adapter = createFakeAdapter(0);
    const reg = createOverlayRegistry(adapter);
    let readingOpened = 0;
    reg.register({ id: 'drawer', modal: true });
    reg.register({ id: 'reading', modal: false, onOpen: () => { readingOpened++; } });

    reg.open('reading');
    assert.equal(readingOpened, 1);
    reg.open('drawer');
    assert.equal(reg.isOpen('reading'), false);
    assert.equal(reg.isOpen('drawer'), true);
    assert.ok(!adapter.events.includes('focusToggle:reading'));
});

test('5-reason focus policy only restores focus on dismiss', () => {
    for (const reason of ['outside', 'navigate', 'programmatic', 'preempt']) {
        const adapter = createFakeAdapter(0);
        const reg = createOverlayRegistry(adapter);
        reg.register({ id: 'drawer', modal: true });
        reg.open('drawer');
        reg.close('drawer', reason);
        assert.ok(!adapter.events.includes('focusToggle:drawer'), reason);
    }
});

test('dynamic registration enforces mutual exclusion across 3 overlays and runs lifecycle hooks in order', () => {
    const adapter = createFakeAdapter(0);
    const reg = createOverlayRegistry(adapter);
    const origSetExpanded = adapter.setExpanded;
    adapter.setExpanded = (id, v) => {
        adapter.events.push(`expanded:${id}:${v}`);
        origSetExpanded(id, v);
    };

    reg.register({ id: 'drawer', modal: true });
    reg.register({ id: 'reading', modal: false });

    // Dynamically register a 3rd overlay (e.g. footnote popover)
    reg.register({
        id: 'footnote',
        modal: false,
        beforeOpen: (trigger) => adapter.events.push(`beforeOpen:footnote:${trigger}`),
        onOpen: (trigger) => adapter.events.push(`onOpen:footnote:${trigger}`),
        onClose: (reason) => adapter.events.push(`onClose:footnote:${reason}`),
    });

    reg.open('drawer');
    reg.open('reading');
    assert.equal(reg.isOpen('drawer'), false);
    assert.equal(reg.isOpen('reading'), true);

    adapter.events.length = 0;
    reg.open('footnote', 'ref-1');
    assert.equal(reg.isOpen('reading'), false);
    assert.equal(reg.isOpen('footnote'), true);
    assert.deepEqual(adapter.events, [
        'expanded:reading:false',
        'beforeOpen:footnote:ref-1',
        'expanded:footnote:true',
        'onOpen:footnote:ref-1',
        'reflow:footnote',
        'focusInitial:footnote',
    ]);
    assert.ok(!adapter.events.includes('focusToggle:reading'));

    adapter.events.length = 0;
    reg.close('footnote', 'dismiss');
    assert.equal(reg.isOpen('footnote'), false);
    assert.deepEqual(adapter.events, [
        'expanded:footnote:false',
        'focusToggle:footnote',
        'onClose:footnote:dismiss',
    ]);
});

test('shouldRestoreFocus(reason, target) controls focus restoration and closeAll hides immediately on programmatic/navigate', () => {
    const adapter = createFakeAdapter(200);
    const reg = createOverlayRegistry(adapter);
    const calls = [];
    reg.register({
        id: 'footnote',
        modal: false,
        shouldRestoreFocus: (reason, target) => {
            calls.push([reason, target]);
            return reason === 'dismiss' || (reason === 'outside' && target?.focusable === false);
        },
    });

    reg.open('footnote');
    reg.close('footnote', 'outside', { focusable: false });
    assert.equal(adapter.events.filter((e) => e === 'focusToggle:footnote').length, 1);

    reg.open('footnote');
    reg.close('footnote', 'outside', { focusable: true });
    assert.equal(adapter.events.filter((e) => e === 'focusToggle:footnote').length, 1);

    reg.open('footnote');
    reg.close('footnote', 'navigate');
    assert.equal(adapter.state.footnote.hidden, true);
    assert.equal(adapter.timers.size, 0);
    assert.equal(adapter.events.filter((e) => e === 'focusToggle:footnote').length, 1);

    reg.open('footnote');
    reg.closeAll('programmatic');
    assert.equal(reg.isOpen('footnote'), false);
    assert.equal(adapter.state.footnote.hidden, true);
    assert.equal(adapter.timers.size, 0);
    assert.equal(adapter.events.filter((e) => e === 'focusToggle:footnote').length, 1);

    assert.deepEqual(calls, [
        ['outside', { focusable: false }],
        ['outside', { focusable: true }],
        ['navigate', null],
        ['programmatic', null],
    ]);
});

test('closeTop dismisses the active overlay (modal or non-modal), skips closing overlays, and returns false when idle', () => {
    const adapter = createFakeAdapter(200);
    const reg = createOverlayRegistry(adapter);
    reg.register({ id: 'reading', modal: false });
    reg.register({ id: 'custom-modal', modal: true });

    // Mutual exclusion in open() ensures at most one overlay is open via the public API;
    // closeTop() dismisses whichever overlay is open and skips entries already in 'closing'.
    assert.equal(reg.closeTop('dismiss'), false);

    reg.open('reading');
    assert.equal(reg.closeTop('dismiss'), true);
    assert.equal(reg.isOpen('reading'), false);
    assert.equal(adapter.events.at(-1), 'focusToggle:reading');
    assert.equal(reg.closeTop('dismiss'), false); // 'reading' is still 'closing'

    reg.open('custom-modal');
    assert.equal(reg.closeTop('dismiss'), true);
    assert.equal(reg.isOpen('custom-modal'), false);
    assert.equal(adapter.state['custom-modal'].modalBg, false);
    assert.equal(adapter.events.at(-1), 'focusToggle:custom-modal');
    assert.equal(reg.closeTop('dismiss'), false);
});

test('re-registering an open modal overlay cleans modal background and pending timers', () => {
    const adapter = createFakeAdapter(200);
    const reg = createOverlayRegistry(adapter);
    reg.register({ id: 'drawer', modal: true });

    reg.open('drawer');
    assert.equal(adapter.state.drawer.modalBg, true);
    reg.register({ id: 'drawer', modal: false });
    assert.equal(adapter.state.drawer.modalBg, false);
    assert.equal(reg.isOpen('drawer'), false);

    reg.open('drawer');
    reg.close('drawer', 'dismiss');
    assert.equal(adapter.timers.size, 1);
    reg.register({ id: 'drawer', modal: false });
    assert.equal(adapter.timers.size, 0);
});
