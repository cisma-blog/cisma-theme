/**
 * Hand-authored footnotes and references written in the Ghost editor.
 *
 *   Body text with marker[1] or[^1].     → <sup><a href="#fn-1">1</a></sup>
 *   [1]: definition (paragraph or item)  → .footnotes list at the end of the post
 *   ## Referências / Bibliografia / References → .references block after footnotes
 *
 * Also hoists legacy translation source credits into the article header, appends the end mark
 * (cloned from <template id="cisma-end-mark">) to the final body paragraph of posts, and makes
 * tables and code blocks keyboard-scrollable.
 *
 * Known limit: a literal "[n]" outside a note is also linked if note n exists.
 */

const DEFINITION = /^\s*\[\^?(\d+)\]:\s*/;
const REFERENCE = /\[\^?(\d+)\]/g;
const NOTES_HEADINGS = ['notas', 'notes'];
const REFERENCES_HEADINGS = ['referências', 'bibliografia', 'references'];
const SKIP_REF_ANCESTORS = 'a, code, pre, script, style, textarea, svg, math, noscript, iframe, object, button, select, option, label, title, .footnotes, .references, sup.footnote-ref';

const MESSAGES = {
    pt: {
        notesHeading: 'Notas',
        noteLabel: (id) => `Nota ${id}`,
        backrefLabel: (id) => `Voltar à nota ${id} no texto`,
        tableRegion: 'Tabela',
    },
    en: {
        notesHeading: 'Notes',
        noteLabel: (id) => `Note ${id}`,
        backrefLabel: (id) => `Back to note ${id} in text`,
        tableRegion: 'Table',
    },
};

function getMessages(doc = document) {
    const lang = (doc?.documentElement?.lang || '').toLowerCase();
    return lang.startsWith('en') ? MESSAGES.en : MESSAGES.pt;
}

/** Parse a leading "[n]: " or "[^n]: " footnote definition marker; returns { id, prefixLength } or null. */
export function parseFootnoteDefinition(text) {
    if (typeof text !== 'string') return null;
    const match = text.match(DEFINITION);
    return match ? { id: match[1], prefixLength: match[0].length } : null;
}

/** Return known footnote reference matches ([{ id, index, length }]) without mutating shared regex state. */
export function findFootnoteRefs(text, knownIds) {
    if (typeof text !== 'string' || !knownIds?.has) return [];
    const refs = [];
    for (const match of text.matchAll(REFERENCE)) {
        const id = match[1];
        if (!knownIds.has(id)) continue;
        refs.push({ id, index: match.index, length: match[0].length });
    }
    return refs;
}

/** Classify a heading as 'notes', 'references', or null (case- and whitespace-insensitive). */
export function classifyHeading(text) {
    if (typeof text !== 'string') return null;
    const normalized = text.trim().toLowerCase();
    if (NOTES_HEADINGS.includes(normalized)) return 'notes';
    if (REFERENCES_HEADINGS.includes(normalized)) return 'references';
    return null;
}

/* --- Footnotes --- */
/** Remove hand-typed "Notas"/"Notes" headings: the generated list renders its own <h2>. */
function removeNotesHeadings(content) {
    content.querySelectorAll(':scope > h2, :scope > h3').forEach((h) => {
        if (classifyHeading(h.textContent) === 'notes') h.remove();
    });
}

/** Strip the leading "[n]: " prefix from initial text nodes while preserving inner DOM structure. */
function stripDefinitionPrefix(el, prefixLength) {
    let remaining = prefixLength;
    const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const toRemove = [];
    for (let node; remaining > 0 && (node = walker.nextNode()); ) {
        const len = node.nodeValue.length;
        if (len <= remaining) {
            remaining -= len;
            toRemove.push(node);
        } else {
            node.nodeValue = node.nodeValue.slice(remaining);
            remaining = 0;
        }
    }
    for (const node of toRemove) {
        let cur = node;
        while (cur && cur !== el) {
            const parent = cur.parentNode;
            cur.remove();
            if (parent && parent !== el && !parent.childNodes.length) cur = parent;
            else break;
        }
    }
}

/** Extract "[n]: ..." paragraphs/list items from body text and return Map<id, DocumentFragment>. */
function extractDefinitions(content, doc) {
    const notes = new Map();
    const candidates = [...content.querySelectorAll('p, li')];
    for (const el of candidates) {
        if (!el.isConnected) continue;
        // Loose Markdown lists wrap text inside <li><p>...</p></li>; process the parent <li> once
        if (el.tagName === 'P' && el.closest('li')) continue;
        const def = parseFootnoteDefinition(el.textContent);
        if (!def) continue;
        stripDefinitionPrefix(el, def.prefixLength);
        const parent = el.parentElement;
        if (el.textContent.trim()) {
            const frag = doc.createDocumentFragment();
            frag.append(...el.childNodes);
            notes.set(def.id, frag);
        }
        el.remove();
        if (parent && (parent.tagName === 'UL' || parent.tagName === 'OL') && !parent.children.length) {
            parent.remove();
        }
    }
    return notes;
}

/** Replace [n] markers only inside safe text nodes outside SKIP_REF_ANCESTORS
 *  (links, code/pre, scripts/styles, form/interactive/embedded/SVG/math/noscript, notes/references, and linked refs). */
function linkReferences(content, notes, messages, doc) {
    if (!notes.size) return;
    const seen = new Map();
    const walker = doc.createTreeWalker(content, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    for (let node; (node = walker.nextNode()); ) {
        if (node.parentElement?.closest(SKIP_REF_ANCESTORS)) continue;
        const refs = findFootnoteRefs(node.nodeValue, notes);
        if (refs.length) textNodes.push({ node, refs });
    }
    for (const { node, refs } of textNodes) {
        const text = node.nodeValue;
        const frag = doc.createDocumentFragment();
        let last = 0;
        for (const ref of refs) {
            if (ref.index > last) frag.append(text.slice(last, ref.index));
            const count = (seen.get(ref.id) ?? 0) + 1;
            seen.set(ref.id, count);
            const sup = doc.createElement('sup');
            sup.className = 'footnote-ref';
            const a = doc.createElement('a');
            a.href = `#fn-${ref.id}`;
            a.id = count === 1 ? `ref-${ref.id}` : `ref-${ref.id}-${count}`;
            a.dataset.footnoteId = ref.id;
            a.setAttribute('aria-label', messages.noteLabel(ref.id));
            a.textContent = ref.id;
            sup.append(a);
            frag.append(sup);
            last = ref.index + ref.length;
        }
        if (last < text.length) frag.append(text.slice(last));
        node.replaceWith(frag);
    }
}

function createNotesHeading(messages, doc) {
    const heading = doc.createElement('h2');
    heading.className = 'footnotes__title';
    heading.textContent = messages.notesHeading;
    return heading;
}

function renderFootnotes(content, notes, messages, doc) {
    const ids = [...notes.keys()].sort((a, b) => Number(a) - Number(b));
    if (!ids.length) {
        // Native Ghost footnotes omit an <h2> (CSS ::before covers no-JS fallback) and data-footnote-id hooks
        content.querySelectorAll('.footnotes').forEach((section) => {
            if (!section.querySelector('.footnotes__title, h2, h3')) {
                section.prepend(createNotesHeading(messages, doc));
            }
            section.querySelectorAll('[id^="fn-"]').forEach((item) => {
                if (!item.dataset.footnoteId) item.dataset.footnoteId = item.id.slice(3);
            });
        });
        content.querySelectorAll('sup.footnote-ref a[href^="#fn-"]').forEach((a) => {
            if (!a.dataset.footnoteId) a.dataset.footnoteId = a.getAttribute('href').slice(4);
        });
        return;
    }
    const list = doc.createElement('ol');
    list.className = 'footnotes-list';
    for (const id of ids) {
        const li = doc.createElement('li');
        li.id = `fn-${id}`;
        li.dataset.footnoteId = id;
        li.append(notes.get(id), ' ');
        const back = doc.createElement('a');
        back.href = `#ref-${id}`;
        back.className = 'footnote-backref';
        back.setAttribute('aria-label', messages.backrefLabel(id));
        back.textContent = '↩';
        li.append(back);
        list.append(li);
    }
    const wrapper = doc.createElement('div');
    wrapper.className = 'footnotes';
    wrapper.append(createNotesHeading(messages, doc), list);
    content.append(wrapper);
}

/* --- References --- */
/** Group the last top-level references heading and its following items into a trailing .references block. */
function groupReferences(content, doc) {
    const heading = [...content.querySelectorAll(':scope > h2, :scope > h3')].reverse()
        .find((h) => classifyHeading(h.textContent) === 'references');
    if (!heading) return;
    const stopTags = heading.tagName === 'H2' ? ['H2', 'HR'] : ['H2', 'H3', 'HR'];
    const block = doc.createElement('div');
    block.className = 'references';
    let next = heading.nextElementSibling;
    block.append(heading);
    while (next) {
        const current = next;
        next = next.nextElementSibling;
        if (current.classList.contains('footnotes')) continue;
        if (stopTags.includes(current.tagName) || current.classList.contains('kg-signup-card') || current.classList.contains('article-provenance')) break;
        block.append(current);
    }
    content.append(block);
}

/* --- Translation source credit ---
   Legacy translations without #fonte-* end with a divider and a short credit paragraph ("Published in ... on ...").
   Editorial layout places this credit under the byline rather than at the end of the text,
   so it moves to the header and removes the divider. Known limit: without JS, it stays at the end. */
const SOURCE_MAX_CHARS = 280;

function moveSourceCredit(content, doc) {
    const article = content.closest('article[data-translation]');
    const header = article?.querySelector('.article-header');
    if (!article || !header || article.querySelector('.article-source, .article-provenance')) return;
    const children = [...content.children].filter((el) => !el.matches('.footnotes, .references, .footnotes-sep'));
    const hr = children.map((el) => el.tagName).lastIndexOf('HR');
    if (hr < 0) return;
    const credit = children.slice(hr + 1);
    if (!credit.length || !credit.every((el) => el.tagName === 'P')) return;
    const nonEmpty = credit.filter((p) => p.textContent.trim());
    if (!nonEmpty.length) return;
    if (nonEmpty.reduce((n, p) => n + p.textContent.trim().length, 0) >= SOURCE_MAX_CHARS) return;

    const source = doc.createElement('p');
    source.className = 'article-source';
    nonEmpty.forEach((p, i) => {
        if (i) source.append(' ');
        source.append(...p.childNodes); // preserve links and italics
    });
    credit.forEach((p) => p.remove());
    children[hr].remove();
    const byline = header.querySelector('.byline');
    if (byline) byline.after(source);
    else header.append(source);
}

/* --- End mark --- */
/**
 * End mark: decorative, placed after the last body paragraph (before footnotes and references).
 * Clones partials/post/end-mark.hbs from <template id="cisma-end-mark"> scoped to the enclosing <article>.
 * Falls back to the default asterisk glyph when the template is absent; omits the mark if empty.
 */
function addEndMark(container, doc = container?.ownerDocument) {
    if (!container || container.querySelector('.end-mark')) return;
    const last = [...container.querySelectorAll(':scope > p')].reverse().find((p) => p.textContent.trim());
    if (!last) return;
    while (last.lastChild && (last.lastChild.nodeName === 'BR'
        || (last.lastChild.nodeType === Node.TEXT_NODE && !last.lastChild.nodeValue.trim()))) {
        last.lastChild.remove();
    }
    const tpl = container.closest('article')?.querySelector(':scope > template#cisma-end-mark');
    if (tpl?.tagName === 'TEMPLATE' && tpl.content && !tpl.content.children.length && !tpl.content.textContent.trim()) {
        return;
    }
    const mark = doc.createElement('span');
    mark.className = 'end-mark';
    mark.setAttribute('aria-hidden', 'true');
    if (tpl?.tagName === 'TEMPLATE' && tpl.content) {
        mark.appendChild(tpl.content.cloneNode(true));
    } else {
        const glyph = doc.createElement('span');
        glyph.className = 'end-mark__glyph';
        glyph.setAttribute('aria-hidden', 'true');
        glyph.textContent = '∗';
        mark.appendChild(glyph);
    }
    last.appendChild(mark);
}

/* --- Table & code accessibility --- */
let scrollResizeObserver = null;
let scrollResizeCleanup = null;

function syncScrollTabindex(el) {
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth) {
        el.setAttribute('tabindex', '0');
    } else {
        el.removeAttribute('tabindex');
    }
}

/** Wrap content tables in a responsive scroll region, numbering untitled regions and enabling tabindex only on overflow. */
function wrapTables(content, messages, doc) {
    let index = 0;
    const wrappers = [];
    content.querySelectorAll('table').forEach((table) => {
        let wrapper = table.closest('.table-scroll');
        if (!wrapper) {
            wrapper = doc.createElement('div');
            wrapper.className = 'table-scroll';
            wrapper.setAttribute('role', 'region');
            const caption = table.querySelector('caption')?.textContent?.trim();
            if (caption) {
                wrapper.setAttribute('aria-label', caption);
            } else {
                index++;
                wrapper.setAttribute('aria-label', `${messages.tableRegion} ${index}`);
            }
            table.parentNode.insertBefore(wrapper, table);
            wrapper.appendChild(table);
        }
        syncScrollTabindex(wrapper);
        wrappers.push(wrapper);
    });
    return wrappers;
}

/** Make horizontally overflowing code blocks reachable by keyboard without adding dead tab stops. */
function enhanceCodeBlocks(content) {
    const tracked = [];
    content.querySelectorAll('pre').forEach((pre) => {
        if (pre.hasAttribute('tabindex') && !pre.dataset.cismaScrollable) return;
        pre.dataset.cismaScrollable = '1';
        syncScrollTabindex(pre);
        tracked.push(pre);
    });
    return tracked;
}

/** Re-evaluate keyboard scrollability on resize/zoom, disconnecting any observer from the prior Swup page. */
function observeScrollableElements(elements, doc) {
    const win = doc?.defaultView;
    if (!win) return;
    scrollResizeObserver?.disconnect();
    scrollResizeObserver = null;
    scrollResizeCleanup?.();
    scrollResizeCleanup = null;
    if (!elements.length) return;
    const RO = win.ResizeObserver;
    if (typeof RO === 'function') {
        const ro = new RO((entries) => {
            for (const entry of entries) syncScrollTabindex(entry.target);
        });
        elements.forEach((el) => ro.observe(el));
        scrollResizeObserver = ro;
    } else {
        const onResize = () => elements.forEach(syncScrollTabindex);
        win.addEventListener('resize', onResize, { passive: true });
        scrollResizeCleanup = () => win.removeEventListener('resize', onResize);
    }
}

/* --- Pipeline --- */
/**
 * Ordering invariant:
 * 1. removeNotesHeadings clears author-typed headings before generated footnotes emit their own <h2>.
 * 2. extractDefinitions runs before linkReferences so [n] links only to known note IDs.
 * 3. moveSourceCredit runs before renderFootnotes/groupReferences/addEndMark so it sees trailing
 *    <hr> + <p> credit nodes before generated blocks are appended.
 * 4. renderFootnotes precedes groupReferences so .references always lands after .footnotes.
 * 5. wrapTables/enhanceCodeBlocks run after DOM moves so final content elements are wrapped.
 * 6. addEndMark runs last on posts only, after definitions and source credit are stripped.
 */
export function initPostParser(root = document) {
    const content = root.querySelector('.gh-content');
    if (!content || content.dataset.cismaParsed) return; // idempotent (Swup)
    content.dataset.cismaParsed = '1';

    const doc = content.ownerDocument;
    const messages = getMessages(doc);

    removeNotesHeadings(content);
    const notes = extractDefinitions(content, doc);
    linkReferences(content, notes, messages, doc);
    moveSourceCredit(content, doc);
    renderFootnotes(content, notes, messages, doc);
    groupReferences(content, doc);
    const wrappers = wrapTables(content, messages, doc);
    const pres = enhanceCodeBlocks(content);
    observeScrollableElements([...new Set([...wrappers, ...pres])], doc);
    if (doc?.body?.classList.contains('post-template')) addEndMark(content, doc); // posts only; pages get no end mark
}
