/**
 * Gaveta ☰: abre pelo #menu-toggle; fecha com Esc, no fundo, no ✕ e ao navegar. Entra e sai com transição
 * (components/drawer.css): ao fechar, hidden só vem depois da saída.
 * Aberta, o resto da página fica inert (o foco não escapa) e, ao fechar, o foco volta ao ☰.
 * Listeners registrados uma vez: a gaveta e o cabeçalho ficam fora de #swup.
 * Limite conhecido: com a gaveta aberta, a página ao fundo ainda rola (sem trava de rolagem).
 */
let started = false;
let toggle = null;
let drawer = null;
let hideTimer = 0;

// Aberta = data-open="true". Fechando, a gaveta continua visível até a saída terminar; só então ganha hidden
const isOpen = () => drawer?.dataset.open === 'true';

/** Tudo o que fica ao lado da gaveta: cabeçalho, conteúdo, rodapé, botão "Aa". */
const siblings = () => [...drawer.parentElement.children].filter((el) => el !== drawer);

/** Maior duração de transição do painel e do fundo, em ms (0 com movimento reduzido). */
function exitMs() {
    return Math.max(...['.drawer__panel', '.drawer__scrim'].map((sel) => {
        const el = drawer.querySelector(sel);
        return el ? Math.max(...getComputedStyle(el).transitionDuration.split(',').map((d) => parseFloat(d) * (d.includes('ms') ? 1 : 1000))) : 0;
    }));
}

function hideNow() {
    clearTimeout(hideTimer);
    if (!isOpen()) drawer.hidden = true; // reaberta durante a saída: fica
}

function setOpen(open) {
    toggle.setAttribute('aria-expanded', String(open));
    siblings().forEach((el) => { el.inert = open; });
    clearTimeout(hideTimer);
    // Fechando, sai do teclado e dos leitores de tela na hora, mesmo enquanto ainda desliza
    drawer.inert = !open;
    if (open) {
        drawer.hidden = false;
        // Pinta o estado fechado antes de abrir, para a transição partir dele (sem isso o painel surge pronto)
        drawer.getBoundingClientRect();
        drawer.dataset.open = 'true';
        return;
    }
    drawer.dataset.open = 'false';
    const ms = exitMs();
    if (!ms) { hideNow(); return; }
    // transitionend do painel; o tempo de reserva cobre uma transição que não chegue a acontecer
    hideTimer = setTimeout(hideNow, ms + 50);
}

function openMenu() {
    setOpen(true);
    drawer.querySelector('.drawer__close')?.focus();
}

export function closeMenu() {
    if (!isOpen()) return;
    setOpen(false);
    toggle.focus();
}

export function initNavigation() {
    if (started) return;
    toggle = document.getElementById('menu-toggle');
    drawer = document.getElementById('drawer');
    if (!toggle || !drawer) return;
    started = true;

    toggle.addEventListener('click', () => (isOpen() ? closeMenu() : openMenu()));

    drawer.querySelector('.drawer__panel')?.addEventListener('transitionend', (e) => {
        if (e.target === e.currentTarget && e.propertyName === 'transform' && !isOpen()) hideNow();
    });

    // Fundo, ✕ e qualquer link: o Swup não dispara visit:start para a própria página atual
    drawer.addEventListener('click', (e) => {
        if (e.target.closest('[data-drawer-close], a[href]')) closeMenu();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && isOpen()) closeMenu();
    });
}
