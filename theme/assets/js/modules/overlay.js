/**
 * Deep Overlay Module: owns all chrome overlays (Drawer, Reading Panel, and dynamic overlays such as
 * the footnote popover).
 *
 * Exports:
 *  - createOverlayRegistry(adapter): pure animated disclosure state machine (closed | open | closing),
 *    mutual exclusion, 5-reason focus policy, reduced-motion 0ms fast path, and modal inert/scroll-lock.
 *  - registerOverlay(id, config): register or update an overlay on the shared singleton registry.
 *  - initOverlays({ onReadingOpen }): idempotent browser wiring for #drawer and #reading-panel.
 *  - closeAllOverlays(reason): closes any open overlay with the given reason (default 'programmatic').
 *  - closeOverlays(): closes any open overlay with reason 'programmatic' (never steals focus).
 */

/** Parse the maximum CSS transition-duration value (e.g. "0.22s, 180ms") into milliseconds. */
export function parseDurationMs(raw) {
    if (!raw || typeof raw !== 'string') return 0;
    const values = raw.split(',').map((part) => {
        const s = part.trim();
        const n = parseFloat(s);
        if (!Number.isFinite(n) || n <= 0) return 0;
        return s.endsWith('ms') ? n : n * 1000;
    });
    return values.length ? Math.max(...values) : 0;
}

/**
 * Pure overlay registry state machine testable in-process with a lightweight adapter.
 *
 * Close reasons & default focus policy:
 *  - 'dismiss'      (Escape, close button, scrim click) → restore focus to toggle
 *  - 'outside'      (click/focusout outside non-modal)  → do NOT steal focus
 *  - 'navigate'     (click a[href] inside overlay)      → do NOT steal focus (hides immediately)
 *  - 'programmatic' (Swup visit:start / closeOverlays)  → do NOT steal focus (hides immediately)
 *  - 'preempt'      (another overlay is opening)        → do NOT steal focus
 */
export function createOverlayRegistry(adapter) {
    const entries = new Map();
    const setTimer = adapter.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    const clearTimer = adapter.clearTimer ?? ((id) => clearTimeout(id));

    function hideNow(entry) {
        if (entry.hideTimer) {
            clearTimer(entry.hideTimer);
            entry.hideTimer = null;
        }
        if (entry.state !== 'open') {
            entry.state = 'closed';
            adapter.setHidden(entry.id, true);
        }
    }

    function register({ id, modal = false, beforeOpen = null, onOpen = null, onClose = null, shouldRestoreFocus = null } = {}) {
        entries.set(id, { id, modal, beforeOpen, onOpen, onClose, shouldRestoreFocus, state: 'closed', hideTimer: null });
    }

    function isOpen(id) {
        return entries.get(id)?.state === 'open';
    }

    function close(id, reason = 'dismiss', target = null) {
        const entry = entries.get(id);
        if (!entry || entry.state !== 'open') return false;
        if (entry.hideTimer) {
            clearTimer(entry.hideTimer);
            entry.hideTimer = null;
        }
        entry.state = 'closing';
        adapter.setExpanded(id, false);
        adapter.setInert(id, true);
        if (entry.modal) adapter.setModalBackground(id, false);
        adapter.setDataOpen(id, false);

        const ms = (reason === 'programmatic' || reason === 'navigate') ? 0 : adapter.getExitDurationMs(id);
        if (!ms) hideNow(entry);
        else entry.hideTimer = setTimer(() => hideNow(entry), ms + 50);

        if (entry.shouldRestoreFocus ? entry.shouldRestoreFocus(reason, target) : reason === 'dismiss') {
            adapter.focusToggle(id);
        }
        entry.onClose?.(reason);
        return true;
    }

    function open(id, trigger = null) {
        const entry = entries.get(id);
        if (!entry || entry.state === 'open') return false;

        // Mutual exclusion: preempt any other open overlay without stealing focus
        for (const other of entries.values()) {
            if (other.id !== id && other.state === 'open') close(other.id, 'preempt');
        }

        if (entry.hideTimer) {
            clearTimer(entry.hideTimer);
            entry.hideTimer = null;
        }
        entry.beforeOpen?.(trigger);
        entry.state = 'open';
        adapter.setExpanded(id, true);
        adapter.setInert(id, false);
        if (entry.modal) adapter.setModalBackground(id, true);
        adapter.setHidden(id, false);
        entry.onOpen?.(trigger);
        adapter.reflow(id);
        adapter.setDataOpen(id, true);
        adapter.focusInitial?.(id);
        return true;
    }

    function toggle(id, trigger = null) {
        return isOpen(id) ? close(id, 'dismiss') : open(id, trigger);
    }

    function closeAll(reason = 'programmatic') {
        for (const entry of entries.values()) {
            if (entry.state === 'open') close(entry.id, reason);
        }
    }

    function finishExit(id) {
        const entry = entries.get(id);
        if (entry && entry.state === 'closing') hideNow(entry);
    }

    return { register, open, close, toggle, closeAll, isOpen, finishExit };
}

const nodes = new Map();
let registry = null;
let keydownBound = false;
let started = false;

// Inert both siblings inside .site-wrapper and top-level siblings (Portal/Sodo-Search roots)
function setBackgroundInert(drawer, active) {
    const wrapper = drawer.parentElement;
    if (wrapper) {
        for (const el of wrapper.children) {
            if (el !== drawer) el.inert = active;
        }
        if (wrapper.parentElement) {
            for (const el of wrapper.parentElement.children) {
                if (el !== wrapper) el.inert = active;
            }
        }
    }
    if (active) document.documentElement.dataset.scrollLock = 'true';
    else delete document.documentElement.dataset.scrollLock;
}

function createBrowserAdapter(map) {
    const getToggle = (id) => {
        const entry = map.get(id);
        return entry?.getToggle ? entry.getToggle() : entry?.toggle;
    };
    return {
        setExpanded: (id, open) => getToggle(id)?.setAttribute('aria-expanded', String(open)),
        setHidden: (id, hidden) => { map.get(id).panel.hidden = hidden; },
        setInert: (id, inert) => { map.get(id).panel.inert = inert; },
        setDataOpen: (id, open) => { map.get(id).panel.dataset.open = String(open); },
        reflow: (id) => { map.get(id).panel.getBoundingClientRect(); },
        getExitDurationMs: (id) => {
            const { panel, animatedSelectors } = map.get(id);
            // animatedSelectors tracks transitioning child elements when the wrapper itself has no transition
            if (!animatedSelectors) return parseDurationMs(getComputedStyle(panel).transitionDuration);
            return Math.max(...animatedSelectors.map((sel) => {
                const el = panel.querySelector(sel);
                return el ? parseDurationMs(getComputedStyle(el).transitionDuration) : 0;
            }));
        },
        setModalBackground: (id, active) => setBackgroundInert(map.get(id).panel, active),
        focusToggle: (id) => getToggle(id)?.focus(map.get(id)?.focusOptions),
        focusInitial: (id) => map.get(id)?.initialFocus?.()?.focus(map.get(id)?.focusOptions),
    };
}

function ensureRegistry() {
    if (!registry) registry = createOverlayRegistry(createBrowserAdapter(nodes));
    if (!keydownBound) {
        keydownBound = true;
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            // Precedence: modal drawer → reading panel → any dynamic overlay (e.g. footnote popover)
            if (registry.isOpen('drawer')) registry.close('drawer', 'dismiss');
            else if (registry.isOpen('reading')) registry.close('reading', 'dismiss');
            else registry.closeAll('dismiss');
        });
    }
    return registry;
}

/** Register or update an overlay on the shared singleton registry and return its control handle. */
export function registerOverlay(id, config = {}) {
    const reg = ensureRegistry();
    nodes.set(id, config);
    reg.register({ id, ...config });
    return {
        open: (trigger = null) => reg.open(id, trigger),
        close: (reason = 'dismiss', target = null) => reg.close(id, reason, target),
        toggle: (trigger = null) => reg.toggle(id, trigger),
        isOpen: () => reg.isOpen(id),
        finishExit: () => reg.finishExit(id),
    };
}

export function initOverlays({ onReadingOpen } = {}) {
    if (started) return;
    started = true;

    const drawerToggle = document.getElementById('menu-toggle');
    const drawerPanel = document.getElementById('drawer');
    if (drawerToggle && drawerPanel) {
        const drawer = registerOverlay('drawer', {
            toggle: drawerToggle,
            panel: drawerPanel,
            modal: true,
            animatedSelectors: ['.drawer__panel', '.drawer__scrim'],
            initialFocus: () => drawerPanel.querySelector('.drawer__close'),
        });
        drawerToggle.addEventListener('click', () => drawer.toggle());
        drawerPanel.querySelector('.drawer__panel')?.addEventListener('transitionend', (e) => {
            if (e.target === e.currentTarget && e.propertyName === 'transform') drawer.finishExit();
        });
        drawerPanel.addEventListener('click', (e) => {
            if (e.target.closest('a[href]')) drawer.close('navigate');
            else if (e.target.closest('[data-drawer-close]')) drawer.close('dismiss');
        });
    }

    const readingToggle = document.getElementById('reading-toggle');
    const readingPanel = document.getElementById('reading-panel');
    if (readingToggle && readingPanel) {
        const reading = registerOverlay('reading', {
            toggle: readingToggle,
            panel: readingPanel,
            modal: false,
            onOpen: onReadingOpen ? () => onReadingOpen() : null,
        });
        readingToggle.addEventListener('click', () => reading.toggle());
        readingPanel.addEventListener('transitionend', (e) => {
            if (e.target === readingPanel) reading.finishExit();
        });
        readingPanel.addEventListener('focusout', (e) => {
            const next = e.relatedTarget;
            if (reading.isOpen() && next && !readingPanel.contains(next) && !readingToggle.contains(next)) {
                reading.close('outside');
            }
        });
        document.addEventListener('click', (e) => {
            if (reading.isOpen() && !readingPanel.contains(e.target) && !readingToggle.contains(e.target)) {
                reading.close('outside');
            }
        });
    }
}

export function closeAllOverlays(reason = 'programmatic') {
    registry?.closeAll(reason);
}

export function closeOverlays() {
    closeAllOverlays('programmatic');
}
