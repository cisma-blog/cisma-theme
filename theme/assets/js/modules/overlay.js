/**
 * Deep Overlay Module: owns all chrome overlays (Drawer, Reading Panel, and dynamic overlays such as
 * the footnote popover).
 *
 * Exports:
 *  - createOverlayRegistry(adapter): pure animated disclosure state machine (closed | open | closing),
 *    mutual exclusion, 5-reason focus policy, modal-first Escape precedence, reduced-motion 0ms fast path,
 *    and modal inert/scroll-lock.
 *  - registerOverlay(id, config): register or update an overlay on the shared singleton registry
 *    (supports declarative dismissOnOutsideClick + outsideIgnoreSelector).
 *  - initOverlays({ onReadingOpen }): idempotent browser wiring for #drawer and #reading-panel.
 *  - closeAllOverlays(reason): closes any open overlay with the given reason (default 'programmatic').
 *  - closeOverlays(): closes any open overlay with reason 'programmatic' (never steals focus).
 */

/* --- Pure state machine --- */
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
        entry.state = 'closed';
        adapter.setHidden(entry.id, true);
    }

    function register({ id, modal = false, beforeOpen = null, onOpen = null, onClose = null, shouldRestoreFocus = null } = {}) {
        const prev = entries.get(id);
        if (prev) {
            if (prev.hideTimer) {
                clearTimer(prev.hideTimer);
                prev.hideTimer = null;
            }
            if (prev.modal && prev.state === 'open') {
                adapter.setModalBackground(id, false);
            }
        }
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

    function closeTop(reason = 'dismiss') {
        let nonModalId = null;
        for (const entry of entries.values()) {
            if (entry.state !== 'open') continue;
            if (entry.modal) return close(entry.id, reason);
            nonModalId = entry.id;
        }
        return nonModalId ? close(nonModalId, reason) : false;
    }

    function finishExit(id) {
        const entry = entries.get(id);
        if (entry && entry.state === 'closing') hideNow(entry);
    }

    return { register, open, close, toggle, closeAll, closeTop, isOpen, finishExit };
}

/* --- Browser singleton & wiring --- */
const nodes = new Map();
const savedInert = new WeakMap();
let registry = null;
let globalListenersBound = false;
let started = false;

// Inert siblings inside .site-wrapper and top-level siblings (Portal/Sodo-Search roots),
// preserving elements that were already inert before the modal opened.
function setBackgroundInert(drawer, active) {
    if (active) {
        if (savedInert.has(drawer)) return;
        const changed = [];
        const wrapper = drawer.parentElement;
        if (wrapper) {
            for (const el of wrapper.children) {
                if (el !== drawer && !el.inert) {
                    el.inert = true;
                    changed.push(el);
                }
            }
            if (wrapper.parentElement) {
                for (const el of wrapper.parentElement.children) {
                    if (el !== wrapper && !el.inert) {
                        el.inert = true;
                        changed.push(el);
                    }
                }
            }
        }
        savedInert.set(drawer, changed);
        document.documentElement.dataset.scrollLock = 'true';
    } else {
        const changed = savedInert.get(drawer);
        if (changed) {
            for (const el of changed) el.inert = false;
            savedInert.delete(drawer);
        }
        delete document.documentElement.dataset.scrollLock;
    }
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
    if (!globalListenersBound) {
        globalListenersBound = true;
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') registry.closeTop('dismiss');
        });
        document.addEventListener('click', (e) => {
            for (const [id, cfg] of nodes) {
                if (!cfg.dismissOnOutsideClick || !registry.isOpen(id)) continue;
                const toggle = cfg.getToggle ? cfg.getToggle() : cfg.toggle;
                if (cfg.panel?.contains(e.target) || toggle?.contains(e.target)) continue;
                if (cfg.outsideIgnoreSelector && e.target.closest?.(cfg.outsideIgnoreSelector)) continue;
                registry.close(id, 'outside', e.target);
            }
        });
    }
    return registry;
}

/** Register or update an overlay on the shared singleton registry and return its control handle. */
export function registerOverlay(id, config = {}) {
    const reg = ensureRegistry();
    const prev = nodes.get(id);
    if (prev && prev.modal && reg.isOpen(id)) {
        setBackgroundInert(prev.panel, false);
    }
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
            dismissOnOutsideClick: true,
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
    }
}

export function closeAllOverlays(reason = 'programmatic') {
    registry?.closeAll(reason);
}

export function closeOverlays() {
    closeAllOverlays('programmatic');
}
