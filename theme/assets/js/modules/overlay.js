/**
 * Deep Overlay Module: owns all persistent chrome overlays (Drawer and Reading Panel).
 *
 * Exports:
 *  - createOverlayRegistry(adapter): pure animated disclosure state machine (closed | open | closing),
 *    mutual exclusion, 4-reason focus policy, reduced-motion 0ms fast path, and modal inert/scroll-lock.
 *  - initOverlays({ onReadingOpen }): idempotent browser wiring for #drawer and #reading-panel.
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
 * Close reasons & focus policy:
 *  - 'dismiss'      (Escape, close button, scrim click) → restore focus to toggle
 *  - 'outside'      (click/focusout outside non-modal)  → do NOT steal focus
 *  - 'navigate'     (click a[href] inside overlay)      → do NOT steal focus
 *  - 'programmatic' (Swup visit:start / closeOverlays)  → do NOT steal focus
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

    function register({ id, modal = false, onOpen = null } = {}) {
        entries.set(id, { id, modal, onOpen, state: 'closed', hideTimer: null });
    }

    function isOpen(id) {
        return entries.get(id)?.state === 'open';
    }

    function close(id, reason = 'dismiss') {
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

        const ms = adapter.getExitDurationMs(id);
        if (!ms) hideNow(entry);
        else entry.hideTimer = setTimer(() => hideNow(entry), ms + 50);

        if (reason === 'dismiss') adapter.focusToggle(id);
        return true;
    }

    function open(id) {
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
        entry.state = 'open';
        adapter.setExpanded(id, true);
        adapter.setInert(id, false);
        if (entry.modal) adapter.setModalBackground(id, true);
        adapter.setHidden(id, false);
        adapter.reflow(id);
        adapter.setDataOpen(id, true);
        entry.onOpen?.();
        adapter.focusInitial?.(id);
        return true;
    }

    function toggle(id) {
        return isOpen(id) ? close(id, 'dismiss') : open(id);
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

let registry = null;
let started = false;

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

function createBrowserAdapter(nodes) {
    return {
        setExpanded: (id, open) => nodes[id].toggle.setAttribute('aria-expanded', String(open)),
        setHidden: (id, hidden) => { nodes[id].panel.hidden = hidden; },
        setInert: (id, inert) => { nodes[id].panel.inert = inert; },
        setDataOpen: (id, open) => { nodes[id].panel.dataset.open = String(open); },
        reflow: (id) => { nodes[id].panel.getBoundingClientRect(); },
        getExitDurationMs: (id) => {
            const { panel, animatedSelectors } = nodes[id];
            if (!animatedSelectors) return parseDurationMs(getComputedStyle(panel).transitionDuration);
            return Math.max(...animatedSelectors.map((sel) => {
                const el = panel.querySelector(sel);
                return el ? parseDurationMs(getComputedStyle(el).transitionDuration) : 0;
            }));
        },
        setModalBackground: (id, active) => setBackgroundInert(nodes[id].panel, active),
        focusToggle: (id) => nodes[id].toggle.focus(),
        focusInitial: (id) => nodes[id].initialFocus?.()?.focus(),
    };
}

export function initOverlays({ onReadingOpen } = {}) {
    if (started) return;
    started = true;

    const nodes = {};
    const drawerToggle = document.getElementById('menu-toggle');
    const drawerPanel = document.getElementById('drawer');
    if (drawerToggle && drawerPanel) {
        nodes.drawer = {
            toggle: drawerToggle,
            panel: drawerPanel,
            animatedSelectors: ['.drawer__panel', '.drawer__scrim'],
            initialFocus: () => drawerPanel.querySelector('.drawer__close'),
        };
    }

    const readingToggle = document.getElementById('reading-toggle');
    const readingPanel = document.getElementById('reading-panel');
    if (readingToggle && readingPanel) {
        nodes.reading = {
            toggle: readingToggle,
            panel: readingPanel,
        };
    }

    if (!Object.keys(nodes).length) return;
    registry = createOverlayRegistry(createBrowserAdapter(nodes));

    if (nodes.drawer) {
        registry.register({ id: 'drawer', modal: true });
        drawerToggle.addEventListener('click', () => registry.toggle('drawer'));
        drawerPanel.querySelector('.drawer__panel')?.addEventListener('transitionend', (e) => {
            if (e.target === e.currentTarget && e.propertyName === 'transform') registry.finishExit('drawer');
        });
        drawerPanel.addEventListener('click', (e) => {
            if (e.target.closest('a[href]')) registry.close('drawer', 'navigate');
            else if (e.target.closest('[data-drawer-close]')) registry.close('drawer', 'dismiss');
        });
    }

    if (nodes.reading) {
        registry.register({ id: 'reading', modal: false, onOpen: onReadingOpen });
        readingToggle.addEventListener('click', () => registry.toggle('reading'));
        readingPanel.addEventListener('transitionend', (e) => {
            if (e.target === readingPanel) registry.finishExit('reading');
        });
        readingPanel.addEventListener('focusout', (e) => {
            const next = e.relatedTarget;
            if (registry.isOpen('reading') && next && !readingPanel.contains(next) && !readingToggle.contains(next)) {
                registry.close('reading', 'outside');
            }
        });
        document.addEventListener('click', (e) => {
            if (registry.isOpen('reading') && !readingPanel.contains(e.target) && !readingToggle.contains(e.target)) {
                registry.close('reading', 'outside');
            }
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (registry.isOpen('drawer')) registry.close('drawer', 'dismiss');
        else if (registry.isOpen('reading')) registry.close('reading', 'dismiss');
    });
}

export function closeOverlays() {
    registry?.closeAll('programmatic');
}
