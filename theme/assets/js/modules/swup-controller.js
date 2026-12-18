/**
 * Swup (navegação sem recarregar a página).
 *
 * - Head plugin: sincroniza <head> (title, meta, canonical, JSON-LD, CSS novo)
 * - Body class plugin: mantém {{body_class}} certo (post-template, tag-template...)
 * - Deploy novo: se o ?v= dos assets da página de destino for diferente do
 *   atual, faz um carregamento completo, para não misturar CSS/JS de versões.
 * - Scripts dentro do conteúdo (embeds, cards HTML) são reexecutados; o
 *   cards.min.js do Ghost é reinjetado quando há cards que dependem dele.
 */
import Swup from 'swup';
import SwupHeadPlugin from '@swup/head-plugin';
import SwupBodyClassPlugin from '@swup/body-class-plugin';

const CARD_JS_SELECTOR = '.kg-toggle-card, .kg-audio-card, .kg-video-card, .kg-product-card, .kg-gallery-card';

/** Versão dos assets do tema (?v= do built/screen.css) num documento. */
export function assetVersion(doc) {
    const link = doc.querySelector('link[rel="stylesheet"][href*="/built/screen.css"]');
    if (!link) return null;
    try {
        return new URL(link.getAttribute('href'), window.location.href).searchParams.get('v');
    } catch {
        return null;
    }
}

function rerunScripts(container) {
    container.querySelectorAll('script').forEach((old) => {
        const type = (old.getAttribute('type') || '').trim();
        if (type && !/^(text\/javascript|module|application\/javascript)$/i.test(type)) return; // JSON-LD etc.
        const s = document.createElement('script');
        for (const { name, value } of old.attributes) s.setAttribute(name, value);
        s.textContent = old.textContent;
        old.replaceWith(s);
    });
}

function reinitGhostCards(container) {
    if (!container.querySelector(CARD_JS_SELECTOR)) return;
    const current = document.querySelector('script[src*="/public/cards.min.js"]');
    if (!current) return;
    const s = document.createElement('script');
    s.src = current.src;
    s.dataset.cismaReinit = '';
    document.querySelectorAll('script[data-cisma-reinit]').forEach((el) => el.remove());
    document.body.appendChild(s);
}

export function initSwup({ onVisitStart, onContentReplace } = {}) {
    const loadedVersion = assetVersion(document);

    const swup = new Swup({
        containers: ['#swup'],
        animationSelector: '[class*="transition-"]',
        ignoreVisit: (url, { el } = {}) =>
            Boolean(el?.closest('[data-no-swup]')) ||
            url.includes('#') ||
            url.includes('/portal') ||
            url.includes('/ghost/') ||
            /\.(rss|xml|json|zip|pdf)(\?|$)/.test(url),
        plugins: [
            new SwupHeadPlugin({ persistAssets: true, awaitAssets: true }),
            new SwupBodyClassPlugin(),
        ],
    });

    swup.hooks.on('visit:start', () => onVisitStart?.());

    // Tema atualizado no servidor desde que esta aba abriu → recarregar de verdade
    swup.hooks.on('page:load', (visit, { page }) => {
        if (!loadedVersion || !page?.html) return;
        const next = assetVersion(new DOMParser().parseFromString(page.html, 'text/html'));
        if (next && next !== loadedVersion) {
            window.location.assign(visit.to.url);
            return new Promise(() => {}); // segura o Swup enquanto o navegador navega
        }
    });

    swup.hooks.on('content:replace', () => {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        const container = document.getElementById('swup');
        if (container) {
            onContentReplace?.();
            rerunScripts(container);
            reinitGhostCards(container);
        }
    });

    return swup;
}
