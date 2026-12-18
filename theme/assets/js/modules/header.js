/**
 * Cabeçalho único: modo por página, progresso --p (0 = capa, 1 = compacto) e editoria atual.
 * Fica fora de #swup: initHeader() roda uma vez; refreshHeader() a cada página.
 */

const root = document.documentElement;
const NAV_LINKS = '.hd__sections a, .drawer__nav a, .site-footer__nav a';
// Páginas com capa. A home paginada (/page/2/) recebe só "paged", sem classe de template.
const MASTHEAD_CLASSES = ['home-template', 'tag-template', 'page-sobre'];
const DATE_FORMAT = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

let started = false;
let row = null;
let sections = null;
let travel = 0;
let queued = false;

/* --- Modo --- */
function isMastheadPage() {
    const classes = [...document.body.classList];
    if (MASTHEAD_CLASSES.some((c) => classes.includes(c))) return true;
    // O arquivo (/textos/) não ganha classe de template no body: reconhecido pelo cabeçalho do arquivo
    if (document.querySelector('#swup .archive-header')) return true;
    return classes.includes('paged') && !classes.some((c) => c.endsWith('-template'));
}

/* --- Progresso --- */
function measure() {
    travel = sections.offsetTop - row.offsetHeight;
}

function progress() {
    if (root.dataset.header !== 'masthead' || travel <= 0) return 1;
    return Math.min(1, Math.max(0, window.scrollY / travel));
}

function update() {
    queued = false;
    root.style.setProperty('--p', progress().toFixed(4));
}

function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
}

function onResize() {
    measure();
    schedule();
}

/* --- Editoria atual --- */
const pathOf = (href) => new URL(href, window.location.href).pathname.replace(/\/?$/, '/');

/** Editoria da página: a do post (data-editoria) ou, numa editoria paginada, a da classe tag-<slug>. */
function currentEditoria() {
    const fromPost = document.querySelector('#swup article[data-editoria]')?.dataset.editoria;
    if (fromPost) return fromPost;
    const classes = [...document.body.classList];
    if (!classes.includes('tag-template')) return null;
    return classes.find((c) => c.startsWith('tag-') && c !== 'tag-template')?.slice(4) ?? null;
}

/** Marca o link da página atual (aria-current) e o da editoria da página (.is-editoria). */
export function markEditoria() {
    const here = pathOf(window.location.href);
    const editoria = currentEditoria();
    const editoriaPath = editoria ? `/categoria/${editoria}/` : null;
    document.querySelectorAll(NAV_LINKS).forEach((link) => {
        const path = pathOf(link.href);
        if (path === here) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
        link.classList.toggle('is-editoria', path === editoriaPath);
    });
}

/* --- Data: escrita no cliente, porque a página fica em cache --- */
function writeDate() {
    const el = document.querySelector('.hd__date');
    if (!el) return;
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    el.dateTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    el.textContent = DATE_FORMAT.format(now);
}

/** A cada página: modo do template, distância até compactar, --p e editoria atual. */
export function refreshHeader() {
    if (!started) return;
    root.dataset.header = isMastheadPage() ? 'masthead' : 'reading';
    writeDate(); // a aba pode ficar aberta depois da meia-noite
    measure();
    update();
    markEditoria();
}

export function initHeader() {
    if (started) return;
    row = document.querySelector('#site-header .hd__row');
    sections = document.querySelector('#site-header .hd__sections');
    if (!row || !sections) return;
    started = true;
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
}
