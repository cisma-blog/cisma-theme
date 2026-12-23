/**
 * Notas e referências escritas à mão no editor do Ghost.
 *
 *   Texto com marcador[1] ou[^1].      → <sup><a href="#fn-1">1</a></sup>
 *   [1]: definição (parágrafo ou item)  → lista .footnotes no fim do post
 *   ## Referências / Bibliografia       → bloco .references depois das notas
 *
 * Também sobe o crédito da fonte das traduções para o cabeçalho e põe a marca de fim
 * (a barra do logo) no último parágrafo do texto de um post.
 *
 * Limite conhecido: um "[n]" literal fora de nota também vira link se existir a nota n.
 */

const DEFINITION = /^\s*\[\^?(\d+)\]:\s*/;
const REFERENCE = /\[\^?(\d+)\]/g;
const NOTES_HEADINGS = ['notas', 'notes'];
const REFERENCES_HEADINGS = ['referências', 'bibliografia', 'references'];
const SKIP_REF_ANCESTORS = 'a, code, pre, script, style, textarea, svg, noscript, .footnotes, .references, sup.footnote-ref';

const headingText = (h) => h.textContent.trim().toLowerCase();

/** Remove títulos "Notas" digitados à mão: a lista gerada já inclui seu próprio <h2>. */
function removeNotesHeadings(content) {
    content.querySelectorAll(':scope > h2, :scope > h3').forEach((h) => {
        if (NOTES_HEADINGS.includes(headingText(h))) h.remove();
    });
}

/** Remove o prefixo "[n]: " dos nós de texto iniciais preservando a árvore DOM interna. */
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

/** Tira os parágrafos/itens "[n]: ..." do texto e devolve Map<id, DocumentFragment>. */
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

/** Substitui marcadores [n] apenas em nós de texto seguros (nunca em atributos, <code>, <script> ou <a>). */
function linkReferences(content, notes) {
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
            a.setAttribute('aria-label', `Nota ${id}`);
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

function createNotesHeading() {
    const heading = document.createElement('h2');
    heading.className = 'footnotes__title';
    heading.textContent = 'Notas';
    return heading;
}

function renderFootnotes(content, notes) {
    const ids = [...notes.keys()].sort((a, b) => Number(a) - Number(b));
    if (!ids.length) {
        // Notas nativas do Ghost: garante título semântico <h2>
        content.querySelectorAll('.footnotes').forEach((section) => {
            if (!section.querySelector('.footnotes__title, h2, h3')) {
                section.prepend(createNotesHeading());
            }
        });
        return;
    }
    const list = document.createElement('ol');
    list.className = 'footnotes-list';
    for (const id of ids) {
        const li = document.createElement('li');
        li.id = `fn-${id}`;
        li.append(notes.get(id), ' ');
        const back = document.createElement('a');
        back.href = `#ref-${id}`;
        back.className = 'footnote-backref';
        back.setAttribute('aria-label', `Voltar à nota ${id} no texto`);
        back.textContent = '↩';
        li.append(back);
        list.append(li);
    }
    const wrapper = document.createElement('div');
    wrapper.className = 'footnotes';
    wrapper.append(createNotesHeading(), list);
    content.append(wrapper);
}

/** Move o título de referências de topo e seus itens seguintes para o bloco .references no fim. */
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

/* --- Crédito da fonte nas traduções ---
   As traduções terminam com uma divisória e um parágrafo curto ("Publicado em … no dia …").
   O editor quer esse crédito no começo, junto da autoria, e não como fim do texto: ele sobe
   para o cabeçalho e a divisória sai. Limite conhecido: sem JS, o crédito fica no fim do texto. */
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
        source.append(...p.childNodes); // mantém links e itálico
    });
    credit.forEach((p) => p.remove());
    children[hr].remove();
    const byline = header.querySelector('.byline');
    if (byline) byline.after(source);
    else header.append(source);
}

const END_MARK_GLYPH = '∗';

/**
 * Marca de fim: decorativa, no fim do último parágrafo de texto, antes das notas e referências
 * (que ficam em blocos próprios). Idempotente: o Swup pode rodar initPage de novo no mesmo conteúdo.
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

export function initPostParser(root = document) {
    const content = root.querySelector('.gh-content');
    if (!content || content.dataset.cismaParsed) return; // idempotent (Swup)
    content.dataset.cismaParsed = '1';

    removeNotesHeadings(content);
    const notes = extractDefinitions(content);
    linkReferences(content, notes);
    moveSourceCredit(content); // before groupReferences and end mark
    renderFootnotes(content, notes);
    groupReferences(content);
    const doc = content.ownerDocument;
    if (doc?.body?.classList.contains('post-template')) addEndMark(content); // posts only; pages get no end mark
}
