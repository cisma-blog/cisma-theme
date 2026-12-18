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

const headingText = (h) => h.textContent.trim().toLowerCase();

/** Remove títulos "Notas" digitados à mão: a lista gerada já é a seção de notas. */
function removeNotesHeadings(content) {
    content.querySelectorAll('h2, h3').forEach((h) => {
        if (NOTES_HEADINGS.includes(headingText(h))) h.remove();
    });
}

/** Tira os parágrafos "[n]: ..." do texto e devolve { n: html }. */
function extractDefinitions(content) {
    const notes = {};
    content.querySelectorAll('p, li').forEach((el) => {
        const match = el.textContent.match(DEFINITION);
        if (!match) return;
        notes[match[1]] = el.innerHTML.replace(DEFINITION, ''); // innerHTML preserva links e itálico
        el.remove();
    });
    return notes;
}

function linkReferences(content, notes) {
    const html = content.innerHTML.replace(REFERENCE, (marker, id) => (notes[id]
        ? `<sup class="footnote-ref"><a href="#fn-${id}" id="ref-${id}">${id}</a></sup>`
        : marker));
    if (html !== content.innerHTML) content.innerHTML = html;
}

function renderFootnotes(content, notes) {
    const ids = Object.keys(notes).sort((a, b) => a - b);
    if (!ids.length) return;
    const list = document.createElement('ol');
    list.className = 'footnotes-list';
    for (const id of ids) {
        const li = document.createElement('li');
        li.id = `fn-${id}`;
        li.innerHTML = `${notes[id]} <a href="#ref-${id}" class="footnote-backref" aria-label="Voltar ao texto">↩</a>`;
        list.appendChild(li);
    }
    const wrapper = document.createElement('div');
    wrapper.className = 'footnotes';
    wrapper.appendChild(list);
    content.appendChild(wrapper);
}

/** Move o título de referências e tudo que vem depois (menos as notas) para o fim. */
function groupReferences(content) {
    const heading = [...content.querySelectorAll('h2, h3')].reverse()
        .find((h) => REFERENCES_HEADINGS.includes(headingText(h)));
    if (!heading) return;
    const block = document.createElement('div');
    block.className = 'references';
    let next = heading.nextElementSibling;
    block.appendChild(heading);
    while (next) {
        const current = next;
        next = next.nextElementSibling;
        if (!current.classList.contains('footnotes')) block.appendChild(current);
    }
    content.appendChild(block);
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
    if (credit.reduce((n, p) => n + p.textContent.trim().length, 0) >= SOURCE_MAX_CHARS) return;

    const source = document.createElement('p');
    source.className = 'article-source';
    credit.forEach((p, i) => {
        if (i) source.append(' ');
        source.append(...p.childNodes); // mantém links e itálico
        p.remove();
    });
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
export function addEndMark(container) {
    if (!container || container.querySelector('.end-mark')) return;
    const last = [...container.querySelectorAll(':scope > p')].reverse().find((p) => p.textContent.trim());
    if (!last) return;
    const mark = document.createElement('span');
    mark.className = 'end-mark';
    mark.setAttribute('aria-hidden', 'true');
    const glyph = document.createElement('span');
    glyph.className = 'end-mark__glyph';
    glyph.textContent = END_MARK_GLYPH;
    mark.appendChild(glyph);
    last.appendChild(mark);
}

export function initPostParser() {
    const content = document.querySelector('.gh-content');
    if (!content || content.dataset.cismaParsed) return; // idempotente (Swup)
    content.dataset.cismaParsed = '1';

    removeNotesHeadings(content);
    const notes = extractDefinitions(content);
    linkReferences(content, notes);
    renderFootnotes(content, notes);
    groupReferences(content);
    moveSourceCredit(content); // antes da marca de fim, para ela fechar o texto e não o crédito
    if (content.closest('article[data-editoria]')) addEndMark(content); // só post.hbs tem data-editoria; páginas não levam marca
}
