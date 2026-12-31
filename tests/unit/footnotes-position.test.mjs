// Unit tests for pure popover placement math in theme/assets/js/modules/footnotes-ui.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computePopoverPosition } from '../../theme/assets/js/modules/footnotes-ui.js';

const baseMetrics = {
    popoverWidth: 320,
    popoverHeight: 140,
    viewportWidth: 1000,
    viewportHeight: 800,
    scrollX: 0,
    scrollY: 0,
    parentRect: null,
};

test('computePopoverPosition centers below trigger when room is available', () => {
    const pos = computePopoverPosition({
        ...baseMetrics,
        triggerRect: { left: 490, top: 200, bottom: 220, width: 20 },
    });
    assert.deepEqual(pos, { left: 340, top: 230 });
});

test('computePopoverPosition clamps horizontally within edge padding on left and right edges', () => {
    const leftEdge = computePopoverPosition({
        ...baseMetrics,
        triggerRect: { left: 4, top: 200, bottom: 220, width: 12 },
    });
    assert.equal(leftEdge.left, 16);

    const rightEdge = computePopoverPosition({
        ...baseMetrics,
        triggerRect: { left: 980, top: 200, bottom: 220, width: 12 },
    });
    assert.equal(rightEdge.left, 664);

    // Narrow viewport wider than popover falls back cleanly to left edge padding
    const narrow = computePopoverPosition({
        ...baseMetrics,
        viewportWidth: 320,
        popoverWidth: 340,
        triggerRect: { left: 10, top: 200, bottom: 220, width: 12 },
    });
    assert.equal(narrow.left, 16);
});

test('computePopoverPosition flips above trigger when space below is insufficient and space above is larger', () => {
    const flipped = computePopoverPosition({
        ...baseMetrics,
        triggerRect: { left: 490, top: 700, bottom: 720, width: 20 },
    });
    assert.deepEqual(flipped, { left: 340, top: 550 });

    // Tight above as well: clamps top to edge padding
    const clampedTop = computePopoverPosition({
        ...baseMetrics,
        viewportHeight: 200,
        popoverHeight: 180,
        triggerRect: { left: 490, top: 120, bottom: 140, width: 20 },
    });
    assert.equal(clampedTop.top, 16);

    // Equal or larger space below keeps placement below trigger
    const stayBelow = computePopoverPosition({
        ...baseMetrics,
        viewportHeight: 240,
        popoverHeight: 180,
        triggerRect: { left: 490, top: 80, bottom: 100, width: 20 },
    });
    assert.equal(stayBelow.top, 110);
});

test('computePopoverPosition converts viewport coords using scroll offsets or offsetParent rect', () => {
    const scrolled = computePopoverPosition({
        ...baseMetrics,
        scrollX: 40,
        scrollY: 300,
        triggerRect: { left: 490, top: 200, bottom: 220, width: 20 },
    });
    assert.deepEqual(scrolled, { left: 380, top: 530 });

    const withParent = computePopoverPosition({
        ...baseMetrics,
        scrollX: 40,
        scrollY: 300,
        parentRect: { left: 100, top: -250 },
        triggerRect: { left: 490, top: 200, bottom: 220, width: 20 },
    });
    assert.deepEqual(withParent, { left: 240, top: 480 });
});

test('computePopoverPosition clamps flipped popover below minTop (live header height)', () => {
    const pos = computePopoverPosition({
        ...baseMetrics,
        viewportHeight: 260,
        popoverHeight: 160,
        minTop: 80,
        triggerRect: { left: 490, top: 200, bottom: 220, width: 20 },
    });
    assert.equal(pos.top, 80);
});
