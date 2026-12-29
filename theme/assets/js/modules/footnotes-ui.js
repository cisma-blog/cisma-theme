/**
 * Interactive footnotes: accessible popovers for inline [n] callouts.
 *
 * Semantic .footnotes remain intact in the DOM for print, mobile, screen readers,
 * and no-JS fallback. Cloned content never uses innerHTML and strips duplicate IDs
 * and backrefs before insertion.
 */
import { parseDurationMs } from './overlay.js';

const POPOVER_ID = 'footnote-popover';
const REF_SELECTOR = 'sup.footnote-ref a[href^="#fn-"]';
const FOCUSABLE_SELECTOR = 'a, button, input, select, textarea, summary, [tabindex]';
const POPOVER_GAP = 10;
const POPOVER_EDGE_PAD = 16;

const MESSAGES = {
    pt: {
        noteLabel: (id) => `Nota ${id}`,
        closeLabel: 'Fechar nota',
        jumpLabel: 'Ir para a nota',
    },
    en: {
        noteLabel: (id) => `Note ${id}`,
        closeLabel: 'Close note',
        jumpLabel: 'Go to note',
    },
};

const boundContents = new WeakSet();

let globalBound = false;
let popoverEl = null;
let popoverLabel = null;
let popoverBody = null;
let popoverJump = null;
let popoverClose = null;
let activeTrigger = null;
let hideTimer = null;
let isOpen = false;

function getMessages(doc = document) {
    const lang = (doc?.documentElement?.lang || '').toLowerCase();
    return lang.startsWith('en') ? MESSAGES.en : MESSAGES.pt;
}

function getFootnoteId(ref) {
    if (ref.dataset.footnoteId) return ref.dataset.footnoteId;
    const href = ref.getAttribute('href') || '';
    return href.startsWith('#fn-') ? href.slice(4) : '';
}

function getNoteElement(content, ref) {
    const href = ref.getAttribute('href') || '';
    if (!href.startsWith('#')) return null;
    return content.ownerDocument.getElementById(href.slice(1));
}

/** Trim trailing whitespace text nodes left behind after removing .footnote-backref. */
function trimTrailingWhitespace(parent) {
    while (parent.lastChild) {
        const last = parent.lastChild;
        if (last.nodeType === Node.TEXT_NODE) {
            const trimmed = last.nodeValue.replace(/\s+$/, '');
            if (!trimmed) {
                last.remove();
                continue;
            }
            last.nodeValue = trimmed;
        }
        break;
    }
}

/** Safely clone a footnote <li> without innerHTML, stripping backrefs and duplicate IDs. */
function cloneNoteContent(noteEl) {
    const frag = noteEl.ownerDocument.createDocumentFragment();
    for (const child of noteEl.childNodes) {
        frag.append(child.cloneNode(true));
    }
    frag.querySelectorAll('.footnote-backref').forEach((el) => el.remove());
    frag.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    trimTrailingWhitespace(frag);
    return frag;
}

function getOrCreatePopover(doc) {
    if (popoverEl && popoverEl.isConnected) return popoverEl;
    const existing = doc.getElementById(POPOVER_ID);
    if (existing) {
        popoverEl = existing;
        popoverLabel = existing.querySelector('.footnote-popover__label');
        popoverBody = existing.querySelector('.footnote-popover__body');
        popoverJump = existing.querySelector('.footnote-popover__jump');
        popoverClose = existing.querySelector('.footnote-popover__close');
        return popoverEl;
    }

    const messages = getMessages(doc);
    const el = doc.createElement('div');
    el.id = POPOVER_ID;
    el.className = 'footnote-popover';
    el.setAttribute('data-footnote-popover', '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'false');
    el.dataset.open = 'false';
    el.hidden = true;
    el.inert = true;

    const head = doc.createElement('div');
    head.className = 'footnote-popover__head';

    const label = doc.createElement('span');
    label.className = 'footnote-popover__label';

    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'footnote-popover__close';
    close.setAttribute('aria-label', messages.closeLabel);
    const glyph = doc.createElement('span');
    glyph.setAttribute('aria-hidden', 'true');
    glyph.textContent = '×';
    close.append(glyph);
    head.append(label, close);

    const body = doc.createElement('div');
    body.className = 'footnote-popover__body';

    const foot = doc.createElement('div');
    foot.className = 'footnote-popover__foot';

    const jump = doc.createElement('a');
    jump.className = 'footnote-popover__jump';
    jump.textContent = `${messages.jumpLabel} →`;
    foot.append(jump);

    el.append(head, body, foot);

    close.addEventListener('click', () => closePopover('dismiss'));
    jump.addEventListener('click', () => closePopover('navigate'));
    el.addEventListener('transitionend', (e) => {
        if (e.target === el && !isOpen) hidePopoverNow();
    });

    const host = doc.querySelector('.site-wrapper') || doc.body;
    host.append(el);

    popoverEl = el;
    popoverLabel = label;
    popoverBody = body;
    popoverJump = jump;
    popoverClose = close;
    return popoverEl;
}

function clearHideTimer() {
    if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
    }
}

function hidePopoverNow() {
    clearHideTimer();
    if (!popoverEl || isOpen) return;
    popoverEl.hidden = true;
    popoverEl.inert = true;
    popoverEl.dataset.open = 'false';
}

function positionPopover(trigger) {
    if (!popoverEl || !trigger || !trigger.isConnected) return;
    const doc = popoverEl.ownerDocument;
    const clientWidth = doc.documentElement.clientWidth;
    const viewportHeight = window.innerHeight;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const triggerRect = trigger.getBoundingClientRect();
    const popWidth = popoverEl.offsetWidth;
    const popHeight = popoverEl.offsetHeight;

    const triggerCenter = triggerRect.left + triggerRect.width / 2;
    const minLeft = POPOVER_EDGE_PAD;
    const maxLeft = Math.max(POPOVER_EDGE_PAD, clientWidth - popWidth - POPOVER_EDGE_PAD);
    const viewportLeft = Math.max(minLeft, Math.min(maxLeft, triggerCenter - popWidth / 2));

    const spaceBelow = viewportHeight - triggerRect.bottom - POPOVER_GAP - POPOVER_EDGE_PAD;
    const spaceAbove = triggerRect.top - POPOVER_GAP - POPOVER_EDGE_PAD;
    const placeAbove = popHeight > spaceBelow && spaceAbove > spaceBelow;
    const viewportTop = placeAbove
        ? Math.max(POPOVER_EDGE_PAD, triggerRect.top - POPOVER_GAP - popHeight)
        : Math.max(POPOVER_EDGE_PAD, triggerRect.bottom + POPOVER_GAP);

    const parent = popoverEl.offsetParent;
    let baseX = 0;
    let baseY = 0;
    if (parent && parent !== doc.body && parent !== doc.documentElement) {
        const parentRect = parent.getBoundingClientRect();
        baseX = parentRect.left + scrollX;
        baseY = parentRect.top + scrollY;
    }

    popoverEl.style.left = `${Math.round(viewportLeft + scrollX - baseX)}px`;
    popoverEl.style.top = `${Math.round(viewportTop + scrollY - baseY)}px`;
}

function openPopover(content, trigger) {
    const noteEl = getNoteElement(content, trigger);
    if (!noteEl) return;

    const doc = content.ownerDocument;
    const messages = getMessages(doc);
    const id = getFootnoteId(trigger);
    const pop = getOrCreatePopover(doc);

    // Preempt any previously active trigger cleanly
    if (activeTrigger && activeTrigger !== trigger) {
        activeTrigger.setAttribute('aria-expanded', 'false');
    }

    clearHideTimer();
    popoverLabel.textContent = messages.noteLabel(id);
    popoverClose.setAttribute('aria-label', messages.closeLabel);
    popoverJump.textContent = `${messages.jumpLabel} →`;
    popoverJump.setAttribute('href', trigger.getAttribute('href'));
    popoverBody.replaceChildren(cloneNoteContent(noteEl));
    pop.setAttribute('aria-label', messages.noteLabel(id));

    activeTrigger = trigger;
    isOpen = true;
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-controls', POPOVER_ID);

    pop.inert = false;
    pop.hidden = false;
    positionPopover(trigger);
    pop.getBoundingClientRect();
    pop.dataset.open = 'true';
    popoverClose.focus({ preventScroll: true });
}

function closePopover(reason = 'dismiss', eventTarget = null) {
    if (!isOpen || !popoverEl) return;
    const prevTrigger = activeTrigger;
    isOpen = false;
    activeTrigger = null;

    if (prevTrigger) prevTrigger.setAttribute('aria-expanded', 'false');
    popoverEl.inert = true;
    popoverEl.dataset.open = 'false';

    if (reason === 'programmatic' || reason === 'navigate') {
        hidePopoverNow();
    } else {
        const ms = parseDurationMs(getComputedStyle(popoverEl).transitionDuration);
        if (!ms) hidePopoverNow();
        else hideTimer = setTimeout(hidePopoverNow, ms + 50);
    }

    const shouldRestoreFocus = reason === 'dismiss'
        || (reason === 'outside' && !eventTarget?.closest?.(FOCUSABLE_SELECTOR));
    if (shouldRestoreFocus && prevTrigger?.isConnected) {
        prevTrigger.focus({ preventScroll: true });
    }
}

function bindGlobalListeners() {
    if (globalBound) return;
    globalBound = true;

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && isOpen) closePopover('dismiss');
    });

    document.addEventListener('click', (e) => {
        if (!isOpen || !popoverEl) return;
        if (popoverEl.contains(e.target)) return;
        if (activeTrigger?.contains(e.target)) return;
        if (e.target.closest?.(REF_SELECTOR)) return;
        closePopover('outside', e.target);
    });

    window.addEventListener('resize', () => {
        if (isOpen && activeTrigger) positionPopover(activeTrigger);
    });
}

/** Close any open footnote popover immediately without stealing focus (Swup visit:start). */
export function closeFootnotePopover() {
    closePopover('programmatic');
}

/** Enhance footnote callouts with interactive popovers (idempotent). */
export function initFootnotesUI(root = document) {
    bindGlobalListeners();

    const content = root.querySelector('.gh-content');
    if (!content) return;

    const refs = [...content.querySelectorAll(REF_SELECTOR)];
    if (!refs.length) return;

    getOrCreatePopover(content.ownerDocument);

    for (const ref of refs) {
        if (!ref.hasAttribute('aria-expanded')) ref.setAttribute('aria-expanded', 'false');
        ref.setAttribute('aria-controls', POPOVER_ID);
        if (!ref.dataset.footnoteId) {
            const id = getFootnoteId(ref);
            if (id) ref.dataset.footnoteId = id;
        }
    }

    if (!boundContents.has(content)) {
        boundContents.add(content);
        content.addEventListener('click', (e) => {
            const trigger = e.target.closest?.(REF_SELECTOR);
            if (!trigger || !content.contains(trigger)) return;
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            if (!getNoteElement(content, trigger)) return;
            e.preventDefault();
            if (isOpen && activeTrigger === trigger) closePopover('dismiss');
            else openPopover(content, trigger);
        });
    }

    content.dataset.cismaFootnotesUi = '1';
}
