/**
 * Interactive footnotes: accessible popovers for inline [n] callouts, managed by overlay.js.
 *
 * Popover-only policy (no margin sidenotes): semantic .footnotes stay intact for print, mobile,
 * screen readers, and no-JS fallback. Cloning never uses innerHTML and strips IDs/backrefs.
 * Tab past the last focusable item or Shift+Tab from close dismisses and returns focus to the
 * triggering <sup> link so keyboard readers never drop to the footer where the popover is mounted.
 */
import { registerOverlay } from './overlay.js';

const POPOVER_ID = 'footnote-popover';
const REF_SELECTOR = 'sup.footnote-ref a[href^="#fn-"]';
const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
const POPOVER_GAP = 10;
const POPOVER_EDGE_PAD = 16;

const MESSAGES = {
    pt: { noteLabel: (id) => `Nota ${id}`, closeLabel: 'Fechar nota', jumpLabel: 'Ir para a nota' },
    en: { noteLabel: (id) => `Note ${id}`, closeLabel: 'Close note', jumpLabel: 'Go to note' },
};

// WeakSet prevents duplicate click listeners when initFootnotesUI re-runs on the same .gh-content node
const boundContents = new WeakSet();
let globalBound = false;
let overlayHandle = null;
let popoverEl = null;
let popoverLabel = null;
let popoverBody = null;
let popoverJump = null;
let popoverClose = null;
let activeTrigger = null;
let resizeRaf = 0;

/* --- DOM helpers --- */
function getMessages(doc = document) {
    return (doc?.documentElement?.lang || '').toLowerCase().startsWith('en') ? MESSAGES.en : MESSAGES.pt;
}

function getFootnoteId(ref) {
    if (ref.dataset.footnoteId) return ref.dataset.footnoteId;
    const href = ref.getAttribute('href') || '';
    return href.startsWith('#fn-') ? href.slice(4) : '';
}

function getNoteElement(content, ref) {
    const href = ref.getAttribute('href') || '';
    if (!href.startsWith('#')) return null;
    const noteEl = content.ownerDocument.getElementById(href.slice(1));
    return noteEl && noteEl !== content && content.contains(noteEl) ? noteEl : null;
}

function makeEl(doc, tag, className, attrs = {}) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
}

/** Trim trailing whitespace text nodes left behind after removing .footnote-backref. */
function trimTrailingWhitespace(parent) {
    while (parent.lastChild) {
        const last = parent.lastChild;
        if (last.nodeType === Node.TEXT_NODE) {
            const trimmed = last.nodeValue.replace(/\s+$/, '');
            if (!trimmed) { last.remove(); continue; }
            last.nodeValue = trimmed;
        }
        break;
    }
}

/** Safely clone a footnote <li> without innerHTML, stripping backrefs and duplicate IDs. */
function cloneNoteContent(noteEl) {
    const frag = noteEl.ownerDocument.createDocumentFragment();
    for (const child of noteEl.childNodes) frag.append(child.cloneNode(true));
    frag.querySelectorAll('.footnote-backref').forEach((el) => el.remove());
    frag.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    trimTrailingWhitespace(frag);
    return frag;
}

/* --- Popover lifecycle --- */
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
    const el = makeEl(doc, 'div', 'footnote-popover', {
        id: POPOVER_ID, 'data-footnote-popover': '', role: 'dialog', 'aria-modal': 'false', 'data-open': 'false',
    });
    el.hidden = true;
    el.inert = true;

    const head = makeEl(doc, 'div', 'footnote-popover__head');
    const label = makeEl(doc, 'span', 'footnote-popover__label');
    const close = makeEl(doc, 'button', 'footnote-popover__close', { type: 'button', 'aria-label': messages.closeLabel });
    const glyph = makeEl(doc, 'span', '', { 'aria-hidden': 'true' });
    glyph.textContent = '×';
    close.append(glyph);
    head.append(label, close);

    const body = makeEl(doc, 'div', 'footnote-popover__body');
    const foot = makeEl(doc, 'div', 'footnote-popover__foot');
    const jump = makeEl(doc, 'a', 'footnote-popover__jump');
    jump.textContent = `${messages.jumpLabel} →`;
    foot.append(jump);
    el.append(head, body, foot);

    close.addEventListener('click', () => overlayHandle?.close('dismiss'));
    jump.addEventListener('click', () => overlayHandle?.close('navigate'));
    el.addEventListener('transitionend', (e) => { if (e.target === el) overlayHandle?.finishExit(); });
    el.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey || !overlayHandle?.isOpen()) return;
        const items = [...el.querySelectorAll(FOCUSABLE_SELECTOR)]
            .filter((node) => !node.disabled && node.tabIndex >= 0 && node.getClientRects().length > 0);
        if (!items.length) return;
        if (doc.activeElement === (e.shiftKey ? items[0] : items[items.length - 1])) {
            e.preventDefault();
            overlayHandle.close('dismiss');
        }
    });

    (doc.querySelector('.site-wrapper') || doc.body).append(el);
    popoverEl = el;
    popoverLabel = label;
    popoverBody = body;
    popoverJump = jump;
    popoverClose = close;

    overlayHandle = registerOverlay('footnote', {
        panel: el,
        modal: false,
        getToggle: () => activeTrigger,
        initialFocus: () => popoverClose,
        focusOptions: { preventScroll: true },
        shouldRestoreFocus: (reason, target) => reason === 'dismiss'
            || (reason === 'outside' && !target?.closest?.(FOCUSABLE_SELECTOR)),
        beforeOpen: (payload) => { if (payload) populatePopover(payload); },
        onOpen: (payload) => { if (payload?.trigger) positionPopover(payload.trigger); },
        onClose: () => { activeTrigger = null; },
    });
    return popoverEl;
}

/** Compute popover { left, top } coordinates relative to its offsetParent, clamped and flipped inside viewport padding. */
export function computePopoverPosition({
    triggerRect,
    popoverWidth,
    popoverHeight,
    viewportWidth,
    viewportHeight,
    scrollX = 0,
    scrollY = 0,
    parentRect = null,
    gap = POPOVER_GAP,
    edgePad = POPOVER_EDGE_PAD,
}) {
    const maxLeft = Math.max(edgePad, viewportWidth - popoverWidth - edgePad);
    const vpLeft = Math.max(edgePad, Math.min(maxLeft, triggerRect.left + triggerRect.width / 2 - popoverWidth / 2));
    const spaceBelow = viewportHeight - triggerRect.bottom - gap - edgePad;
    const spaceAbove = triggerRect.top - gap - edgePad;
    const vpTop = popoverHeight > spaceBelow && spaceAbove > spaceBelow
        ? Math.max(edgePad, triggerRect.top - gap - popoverHeight)
        : Math.max(edgePad, triggerRect.bottom + gap);
    return {
        left: Math.round(vpLeft - (parentRect ? parentRect.left : -scrollX)),
        top: Math.round(vpTop - (parentRect ? parentRect.top : -scrollY)),
    };
}

/** Clamp horizontally inside viewport padding, flip above if tighter below, and convert to offsetParent coords
 *  (needed because .site-wrapper establishes a containing block via container-type: inline-size). */
function positionPopover(trigger) {
    if (!popoverEl || !trigger?.isConnected) return;
    const doc = popoverEl.ownerDocument;
    const parent = popoverEl.offsetParent;
    const pos = computePopoverPosition({
        triggerRect: trigger.getBoundingClientRect(),
        popoverWidth: popoverEl.offsetWidth,
        popoverHeight: popoverEl.offsetHeight,
        viewportWidth: doc.documentElement.clientWidth,
        viewportHeight: window.innerHeight,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
        parentRect: parent && parent !== doc.body && parent !== doc.documentElement ? parent.getBoundingClientRect() : null,
    });
    popoverEl.style.left = `${pos.left}px`;
    popoverEl.style.top = `${pos.top}px`;
}

function populatePopover({ content, trigger }) {
    const noteEl = getNoteElement(content, trigger);
    if (!noteEl) return;
    const messages = getMessages(content.ownerDocument);
    const id = getFootnoteId(trigger);
    popoverLabel.textContent = messages.noteLabel(id);
    popoverClose.setAttribute('aria-label', messages.closeLabel);
    popoverJump.textContent = `${messages.jumpLabel} →`;
    popoverJump.setAttribute('href', trigger.getAttribute('href'));
    popoverBody.replaceChildren(cloneNoteContent(noteEl));
    popoverEl.setAttribute('aria-label', messages.noteLabel(id));
    activeTrigger = trigger;
    trigger.setAttribute('aria-controls', POPOVER_ID);
}

/* --- Global listeners & init --- */
function bindGlobalListeners() {
    if (globalBound) return;
    globalBound = true;
    document.addEventListener('click', (e) => {
        if (!overlayHandle?.isOpen() || !popoverEl) return;
        if (popoverEl.contains(e.target) || activeTrigger?.contains(e.target) || e.target.closest?.(REF_SELECTOR)) return;
        overlayHandle.close('outside', e.target);
    });
    window.addEventListener('resize', () => {
        if (!activeTrigger || !overlayHandle?.isOpen() || resizeRaf) return;
        resizeRaf = requestAnimationFrame(() => {
            resizeRaf = 0;
            if (activeTrigger && overlayHandle?.isOpen()) positionPopover(activeTrigger);
        });
    }, { passive: true });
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
            if (!trigger || !content.contains(trigger) || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            if (!getNoteElement(content, trigger)) return;
            e.preventDefault();
            if (overlayHandle?.isOpen()) {
                if (activeTrigger === trigger) { overlayHandle.close('dismiss'); return; }
                overlayHandle.close('preempt');
            }
            overlayHandle?.open({ content, trigger });
        });
    }
}
