/**
 * ABNT NBR 6023 article citation formatter and clipboard copy control.
 *
 * Plain-text formatting only (no HTML interpolation or innerHTML). Copy uses
 * navigator.clipboard.writeText with a temporary off-screen textarea fallback.
 */

/* --- Formatting helpers --- */
const PT_MONTHS = [
    'jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.',
    'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.',
];

const NAME_SUFFIXES = new Set([
    'jr', 'jr.', 'júnior', 'junior',
    'filho', 'filha',
    'neto', 'neta',
    'sobrinho', 'sobrinha',
    'segundo', 'terceiro',
]);

const DEFAULT_MESSAGES = {
    pt: { copied: 'Copiado', error: 'Não foi possível copiar' },
    en: { copied: 'Copied', error: 'Copy failed' },
};

function getDefaultMessages(doc = document) {
    const lang = (doc?.documentElement?.lang || '').toLowerCase();
    return lang.startsWith('en') ? DEFAULT_MESSAGES.en : DEFAULT_MESSAGES.pt;
}

// Split only on "|" or ";" — never commas, which appear in "Last, First" names and organization titles.
function splitAuthors(value) {
    if (Array.isArray(value)) {
        return value.map((v) => String(v ?? '').trim()).filter(Boolean);
    }
    const raw = String(value ?? '').trim();
    if (!raw) return [];
    const sep = raw.includes('|') ? '|' : raw.includes(';') ? ';' : null;
    if (!sep) return [raw];
    return raw.split(sep).map((part) => part.trim()).filter(Boolean);
}

function formatAuthorName(name) {
    const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '';
    if (parts.length === 1) return parts[0].toLocaleUpperCase('pt-BR');

    const lastLower = parts[parts.length - 1].toLocaleLowerCase('pt-BR');
    // Require 3+ parts so two-word names (e.g. given name + suffix) do not consume the whole name as a surname
    const surnameCount = parts.length >= 3 && NAME_SUFFIXES.has(lastLower) ? 2 : 1;
    const surname = parts.slice(-surnameCount).join(' ').toLocaleUpperCase('pt-BR');
    const given = parts.slice(0, -surnameCount).join(' ');
    return `${surname}, ${given}`;
}

function formatAuthorsEntry(authors) {
    const formatted = splitAuthors(authors).map(formatAuthorName).filter(Boolean);
    if (!formatted.length) return '';
    if (formatted.length >= 4) return `${formatted[0]} et al.`;
    return `${formatted.join('; ')}.`;
}

function formatDateParts(day, monthIndex, year) {
    const dd = String(day).padStart(2, '0');
    return `${dd} ${PT_MONTHS[monthIndex]} ${year}`;
}

// Parse YYYY-MM-DD in UTC with calendar round-trip validation to avoid timezone shifts and overflow dates (e.g. Feb 31).
function formatAbntDate(input, { useLocalFallback = false } = {}) {
    if (input == null || input === '') {
        if (!useLocalFallback) return '';
        const now = new Date();
        return formatDateParts(now.getDate(), now.getMonth(), now.getFullYear());
    }

    if (typeof input === 'string') {
        const trimmed = input.trim();
        const dateOnly = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (dateOnly) {
            const year = Number(dateOnly[1]);
            const month = Number(dateOnly[2]) - 1;
            const day = Number(dateOnly[3]);
            if (month < 0 || month > 11 || day < 1 || day > 31) return '';
            const check = new Date(Date.UTC(0, 0, 1));
            check.setUTCFullYear(year, month, day);
            if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month || check.getUTCDate() !== day) return '';
            return formatDateParts(day, month, year);
        }
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) return '';
        return formatDateParts(parsed.getUTCDate(), parsed.getUTCMonth(), parsed.getUTCFullYear());
    }

    if (input instanceof Date) {
        if (Number.isNaN(input.getTime())) return '';
        return formatDateParts(input.getUTCDate(), input.getUTCMonth(), input.getUTCFullYear());
    }

    return '';
}

function ensureTerminalPeriod(text) {
    const clean = String(text ?? '').trim();
    if (!clean) return '';
    return /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

/**
 * Format article metadata according to ABNT NBR 6023 plain-text conventions.
 * "maio" intentionally omits a trailing period per NBR 6023.
 */
export function formatAbntCitation({
    authors,
    title,
    publication = 'Cisma',
    publishedIso,
    url,
    accessedDate,
    originalAuthor,
    translator,
} = {}) {
    const parts = [];
    const originalAuthors = splitAuthors(originalAuthor);
    const isTranslated = originalAuthors.length > 0;
    const primaryAuthors = isTranslated ? originalAuthors : authors;
    const authorEntry = formatAuthorsEntry(primaryAuthors);
    if (authorEntry) parts.push(authorEntry);

    const titleEntry = ensureTerminalPeriod(title);
    if (titleEntry) parts.push(titleEntry);

    const translatorClean = isTranslated ? splitAuthors(translator).join(', ') : '';
    if (translatorClean) parts.push(`Tradução de ${ensureTerminalPeriod(translatorClean)}`);

    const pubClean = String(publication ?? '').trim();
    const pubDate = formatAbntDate(publishedIso);
    if (pubClean && pubDate) {
        parts.push(`${pubClean}, ${pubDate}.`);
    } else if (pubClean) {
        parts.push(ensureTerminalPeriod(pubClean));
    } else if (pubDate) {
        parts.push(`${pubDate}.`);
    }

    const urlClean = String(url ?? '').trim();
    if (urlClean) parts.push(`Disponível em: <${urlClean}>.`);

    const accessed = formatAbntDate(accessedDate, { useLocalFallback: true });
    if (accessed) parts.push(`Acesso em: ${accessed}.`);

    return parts.join(' ');
}

/* --- Clipboard & DOM binding --- */
function copyWithTextareaFallback(doc, text, restoreFocusTo) {
    const textarea = doc.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    doc.body.append(textarea);
    let ok = false;
    try {
        textarea.select();
        ok = typeof doc.execCommand === 'function' && doc.execCommand('copy');
    } catch {
        ok = false;
    } finally {
        // Restore focus even when execCommand throws or returns false because textarea.select() steals it
        textarea.remove();
        restoreFocusTo?.focus?.({ preventScroll: true });
    }
    return ok;
}

async function copyText(doc, text, restoreFocusTo) {
    const clipboard = doc.defaultView?.navigator?.clipboard;
    if (clipboard && typeof clipboard.writeText === 'function') {
        try {
            await clipboard.writeText(text);
            return true;
        } catch {
            // Fall through to execCommand fallback when Clipboard API is denied.
        }
    }
    return copyWithTextareaFallback(doc, text, restoreFocusTo);
}

/** Bind ABNT citation copy buttons inside root (idempotent across Swup visits). */
export function initCitation(root = document) {
    const containers = root.querySelectorAll('.article-cite');
    for (const container of containers) {
        const button = container.querySelector('[data-cite-copy]');
        const status = container.querySelector('[role="status"]');
        if (!button || button.dataset.cismaCiteBound) continue;
        button.dataset.cismaCiteBound = '1';
        let statusRaf = 0;

        button.addEventListener('click', async () => {
            const doc = container.ownerDocument;
            const defaults = getDefaultMessages(doc);
            const ds = container.dataset;
            // Fallbacks keep initCitation usable on minimal DOM and reuse data-cite-authors as translator
            const citation = formatAbntCitation({
                authors: ds.citeAuthors,
                title: ds.citeTitle,
                publication: ds.citeSite || 'Cisma',
                publishedIso: ds.citeDate,
                url: ds.citeUrl || doc.defaultView?.location?.href || '',
                originalAuthor: ds.citeOriginal,
                translator: ds.citeTranslator || ds.citeAuthors,
            });

            const copied = await copyText(doc, citation, button);
            const state = copied ? 'copied' : 'error';
            const message = copied
                ? (ds.citeCopied || defaults.copied)
                : (ds.citeError || defaults.error);

            button.dataset.state = state;
            if (status) {
                status.dataset.state = state;
                status.textContent = '';
                const win = doc.defaultView;
                if (typeof win?.requestAnimationFrame === 'function') {
                    win.cancelAnimationFrame?.(statusRaf);
                    statusRaf = win.requestAnimationFrame(() => {
                        statusRaf = 0;
                        status.textContent = message;
                    });
                } else {
                    status.textContent = message;
                }
            }
        });
    }
}
