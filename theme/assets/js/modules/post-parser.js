/**
 * Hand-authored footnotes and references written in the Ghost editor.
 *
 *   Body text with marker[1] or[^1].     → <sup><a href="#fn-1">1</a></sup>
 *   [1]: definition (paragraph or item)  → .footnotes list at the end of the post
 *   ## Referências / Bibliografia / References → .references block after footnotes
 *
 * Also hoists translation source credits into the article header and appends the end mark
 * (the logo's "c" cut) to the final body paragraph of posts.
 *
 * Known limit: a literal "[n]" outside a note is also linked if note n exists.
 */

const DEFINITION = /^\s*\[\^?(\d+)\]:\s*/;
const REFERENCE = /\[\^?(\d+)\]/g;
const NOTES_HEADINGS = ['notas', 'notes'];
const REFERENCES_HEADINGS = ['referências', 'bibliografia', 'references'];
const SKIP_REF_ANCESTORS = 'a, code, pre, script, style, textarea, svg, noscript, .footnotes, .references, sup.footnote-ref';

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

const headingText = (h) => h.textContent.trim().toLowerCase();

/** Remove hand-typed "Notas"/"Notes" headings: the generated list renders its own <h2>. */
function removeNotesHeadings(content) {
    content.querySelectorAll(':scope > h2, :scope > h3').forEach((h) => {
        if (NOTES_HEADINGS.includes(headingText(h))) h.remove();
    });
}

/** Strip the leading "[n]: " prefix from initial text nodes while preserving inner DOM structure. */
function stripDefinitionPrefix(el, prefixLength) {
    let remaining = prefixLength;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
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
function extractDefinitions(content) {
    const notes = new Map();
    const candidates = [...content.querySelectorAll('p, li')];
    for (const el of candidates) {
        if (!el.isConnected) continue;
        if (el.tagName === 'P' && el.closest('li')) continue;
        const match = el.textContent.match(DEFINITION);
        if (!match) continue;
        stripDefinitionPrefix(el, match[0].length);
        const parent = el.parentElement;
        if (el.textContent.trim()) {
            const frag = document.createDocumentFragment();
            frag.append(...el.childNodes);
            notes.set(match[1], frag);
        }
        el.remove();
        if (parent && (parent.tagName === 'UL' || parent.tagName === 'OL') && !parent.children.length) {
            parent.remove();
        }
    }
    return notes;
}

/** Replace [n] markers only inside safe text nodes (never in attributes, <code>, <script>, or <a>). */
function linkReferences(content, notes, messages) {
    if (!notes.size) return;
    const seen = new Map();
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    for (let node; (node = walker.nextNode()); ) {
        if (node.parentElement?.closest(SKIP_REF_ANCESTORS)) continue;
        if (REFERENCE.test(node.nodeValue)) textNodes.push(node);
        REFERENCE.lastIndex = 0;
    }
    for (const node of textNodes) {
        const text = node.nodeValue;
        const frag = document.createDocumentFragment();
        let last = 0;
        let changed = false;
        for (const match of text.matchAll(REFERENCE)) {
            const id = match[1];
            if (!notes.has(id)) continue;
            changed = true;
            if (match.index > last) frag.append(text.slice(last, match.index));
            const count = (seen.get(id) ?? 0) + 1;
            seen.set(id, count);
            const sup = document.createElement('sup');
            sup.className = 'footnote-ref';
            const a = document.createElement('a');
            a.href = `#fn-${id}`;
            a.id = count === 1 ? `ref-${id}` : `ref-${id}-${count}`;
            a.dataset.footnoteId = id;
            a.setAttribute('aria-label', messages.noteLabel(id));
            a.textContent = id;
            sup.append(a);
            frag.append(sup);
            last = match.index + match[0].length;
        }
        if (changed) {
            if (last < text.length) frag.append(text.slice(last));
            node.replaceWith(frag);
        }
    }
}

function createNotesHeading(messages) {
    const heading = document.createElement('h2');
    heading.className = 'footnotes__title';
    heading.textContent = messages.notesHeading;
    return heading;
}

function renderFootnotes(content, notes, messages) {
    const ids = [...notes.keys()].sort((a, b) => Number(a) - Number(b));
    if (!ids.length) {
        // Native Ghost footnotes: ensure a semantic <h2> heading and data-footnote-id hooks
        content.querySelectorAll('.footnotes').forEach((section) => {
            if (!section.querySelector('.footnotes__title, h2, h3')) {
                section.prepend(createNotesHeading(messages));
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
    const list = document.createElement('ol');
    list.className = 'footnotes-list';
    for (const id of ids) {
        const li = document.createElement('li');
        li.id = `fn-${id}`;
        li.dataset.footnoteId = id;
        li.append(notes.get(id), ' ');
        const back = document.createElement('a');
        back.href = `#ref-${id}`;
        back.className = 'footnote-backref';
        back.setAttribute('aria-label', messages.backrefLabel(id));
        back.textContent = '↩';
        li.append(back);
        list.append(li);
    }
    const wrapper = document.createElement('div');
    wrapper.className = 'footnotes';
    wrapper.append(createNotesHeading(messages), list);
    content.append(wrapper);
}

/** Group the last top-level references heading and its following items into a trailing .references block. */
function groupReferences(content) {
    const heading = [...content.querySelectorAll(':scope > h2, :scope > h3')].reverse()
        .find((h) => REFERENCES_HEADINGS.includes(headingText(h)));
    if (!heading) return;
    const stopTags = heading.tagName === 'H2' ? ['H2', 'HR'] : ['H2', 'H3', 'HR'];
    const block = document.createElement('div');
    block.className = 'references';
    let next = heading.nextElementSibling;
    block.append(heading);
    while (next) {
        const current = next;
        next = next.nextElementSibling;
        if (current.classList.contains('footnotes')) continue;
        if (stopTags.includes(current.tagName) || current.classList.contains('kg-signup-card')) break;
        block.append(current);
    }
    content.append(block);
}

/* --- Translation source credit ---
   Translations end with a divider and a short credit paragraph ("Publicado em … no dia …").
   Editorial layout places this credit under the byline rather than at the end of the text,
   so it moves to the header and removes the divider. Known limit: without JS, it stays at the end. */
const SOURCE_MAX_CHARS = 280;

function moveSourceCredit(content) {
    const header = content.closest('article[data-translation]')?.querySelector('.article-header');
    if (!header || header.querySelector('.article-source')) return;
    const children = [...content.children].filter((el) => !el.matches('.footnotes, .references, .footnotes-sep'));
    const hr = children.map((el) => el.tagName).lastIndexOf('HR');
    if (hr < 0) return;
    const credit = children.slice(hr + 1);
    if (!credit.length || !credit.every((el) => el.tagName === 'P')) return;
    const nonEmpty = credit.filter((p) => p.textContent.trim());
    if (!nonEmpty.length) return;
    if (nonEmpty.reduce((n, p) => n + p.textContent.trim().length, 0) >= SOURCE_MAX_CHARS) return;

    const source = document.createElement('p');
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

const END_MARK_GLYPH = '∗';

/**
 * End mark: decorative, placed after the last body paragraph (before footnotes and references).
 * Idempotent: Swup may invoke initPage again on the same content.
 */
function addEndMark(container) {
    if (!container || container.querySelector('.end-mark')) return;
    const last = [...container.querySelectorAll(':scope > p')].reverse().find((p) => p.textContent.trim());
    if (!last) return;
    while (last.lastChild && (last.lastChild.nodeName === 'BR'
        || (last.lastChild.nodeType === Node.TEXT_NODE && !last.lastChild.nodeValue.trim()))) {
        last.lastChild.remove();
    }
    const mark = document.createElement('span');
    mark.className = 'end-mark';
    mark.setAttribute('aria-hidden', 'true');
    const glyph = document.createElement('span');
    glyph.className = 'end-mark__glyph';
    glyph.textContent = END_MARK_GLYPH;
    mark.appendChild(glyph);
    last.appendChild(mark);
}

/** Wrap content tables in a keyboard-scrollable region while keeping table display semantics. */
function wrapTables(content, messages) {
    content.querySelectorAll('table').forEach((table) => {
        if (table.closest('.table-scroll')) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'table-scroll';
        wrapper.setAttribute('tabindex', '0');
        wrapper.setAttribute('role', 'region');
        const caption = table.querySelector('caption')?.textContent?.trim();
        wrapper.setAttribute('aria-label', caption || messages.tableRegion);
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
    });
}

/** Make scrollable code blocks reachable by keyboard. */
function enhanceCodeBlocks(content) {
    content.querySelectorAll('pre').forEach((pre) => {
        if (!pre.hasAttribute('tabindex')) pre.setAttribute('tabindex', '0');
    });
}

export function initPostParser(root = document) {
    const content = root.querySelector('.gh-content');
    if (!content || content.dataset.cismaParsed) return; // idempotent (Swup)
    content.dataset.cismaParsed = '1';

    const doc = content.ownerDocument;
    const messages = getMessages(doc);

    removeNotesHeadings(content);
    const notes = extractDefinitions(content);
    linkReferences(content, notes, messages);
    moveSourceCredit(content); // before groupReferences and end mark
    renderFootnotes(content, notes, messages);
    groupReferences(content);
    wrapTables(content, messages);
    enhanceCodeBlocks(content);
    if (doc?.body?.classList.contains('post-template')) addEndMark(content); // posts only; pages get no end mark
}
