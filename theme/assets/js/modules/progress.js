/**
 * Barra de progresso de leitura (#reading-progress, fora de #swup).
 * Visível só quando a página tem .article-content (posts).
 */

let bar = null;
let article = null;
let resizeObserver = null;
let ticking = false;

function update() {
    ticking = false;
    if (!bar || !article) return;
    const rect = article.getBoundingClientRect();
    const winH = window.innerHeight;
    const top = rect.top + window.scrollY;
    const start = Math.max(0, top - winH);
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - winH);
    const end = Math.min(maxScroll, top + rect.height - winH);
    const p = end > start ? (window.scrollY - start) / (end - start) : 0;
    bar.style.transform = `scaleX(${Math.max(0, Math.min(1, p))})`;
}

function schedule() {
    if (!article || ticking) return;
    ticking = true;
    requestAnimationFrame(update);
}

export function initProgress() {
    if (bar) return;
    bar = document.getElementById('reading-progress');
    if (!bar) return;
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
}

/** Chamado a cada página: aponta para o novo artigo (ou esconde a barra). */
export function refreshProgress() {
    if (!bar) return;
    resizeObserver?.disconnect();
    resizeObserver = null;
    article = document.querySelector('body.post-template .article-content');
    bar.hidden = !article;
    bar.style.transform = 'scaleX(0)';
    if (article && typeof ResizeObserver === 'function') {
        resizeObserver = new ResizeObserver(schedule);
        resizeObserver.observe(article);
    }
    schedule();
}
