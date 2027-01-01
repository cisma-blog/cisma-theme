/**
 * Reading progress bar (#reading-progress, outside #swup).
 * Visible only when the page renders a post's .article-content.
 */

let bar = null;
let article = null;
let resizeObserver = null;
let ticking = false;
let metrics = null;

/** Compute clamped [0, 1] reading progress for an article relative to viewport and document scroll bounds. */
export function computeArticleProgress({ articleTop, articleHeight, viewportHeight, scrollHeight, scrollY }) {
    const start = Math.max(0, articleTop - viewportHeight);
    const maxScroll = Math.max(0, scrollHeight - viewportHeight);
    const end = Math.min(maxScroll, articleTop + articleHeight - viewportHeight);
    if (end <= start) return 0;
    const p = (scrollY - start) / (end - start);
    return Math.max(0, Math.min(1, p));
}

function measure() {
    if (!article) {
        metrics = null;
        return;
    }
    const rect = article.getBoundingClientRect();
    metrics = {
        articleTop: rect.top + window.scrollY,
        articleHeight: rect.height,
        viewportHeight: window.innerHeight,
        scrollHeight: document.documentElement.scrollHeight,
    };
}

// Start filling as the article enters the viewport; finish when its bottom or document end is reached (scaleX only)
function update() {
    ticking = false;
    if (!bar || !article || !metrics) return;
    const p = computeArticleProgress({
        ...metrics,
        scrollY: window.scrollY,
    });
    bar.style.transform = `scaleX(${p})`;
}

function schedule() {
    if (!article || ticking) return;
    ticking = true;
    requestAnimationFrame(update);
}

function onMeasure() {
    measure();
    schedule();
}

export function initProgress() {
    if (bar) return;
    bar = document.getElementById('reading-progress');
    if (!bar) return;
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', onMeasure, { passive: true });
}

/** Called per page: observe the article and document.body (or hide the bar) so lazy media/font/chrome changes recompute cached metrics. */
export function refreshProgress() {
    if (!bar) return;
    resizeObserver?.disconnect();
    resizeObserver = null;
    article = document.querySelector('body.post-template .article-content');
    bar.hidden = !article;
    bar.style.transform = 'scaleX(0)';
    measure();
    if (article && typeof ResizeObserver === 'function') {
        resizeObserver = new ResizeObserver(onMeasure);
        resizeObserver.observe(article);
        if (document.body) resizeObserver.observe(document.body);
    }
    schedule();
}
