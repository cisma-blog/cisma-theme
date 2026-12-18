/**
 * Painel aberto por um botão: aria-expanded, clique fora e Esc fecham.
 * Entra e sai com a animação leve da gaveta: data-open muda na hora; hidden só vem depois da saída
 * (transitionend, com um tempo de reserva). Devolve close() para fechar de fora (ex.: ao navegar pelo Swup).
 */
const durationMs = (el) => Math.max(...getComputedStyle(el).transitionDuration.split(',')
    .map((d) => parseFloat(d) * (d.includes('ms') ? 1 : 1000)));

export function bindPopover(toggle, panel, { onOpen } = {}) {
    let hideTimer;
    const isOpen = () => panel.dataset.open === 'true';

    const hideNow = () => {
        clearTimeout(hideTimer);
        if (!isOpen()) panel.hidden = true; // reaberto durante a saída: fica
    };

    const setOpen = (open) => {
        clearTimeout(hideTimer);
        toggle.setAttribute('aria-expanded', String(open));
        panel.inert = !open; // fechando, sai do teclado e dos leitores de tela na hora, mesmo enquanto ainda some
        if (open) {
            panel.hidden = false;
            panel.getBoundingClientRect(); // o estado fechado é pintado antes, para haver transição
            panel.dataset.open = 'true';
            onOpen?.();
            return;
        }
        panel.dataset.open = 'false';
        const ms = durationMs(panel);
        if (!ms) hideNow();
        else hideTimer = setTimeout(hideNow, ms + 50);
    };

    panel.addEventListener('transitionend', (e) => {
        if (e.target === panel && !isOpen()) hideNow();
    });

    toggle.addEventListener('click', () => setOpen(!isOpen()));

    document.addEventListener('click', (e) => {
        if (isOpen() && !panel.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && isOpen()) { setOpen(false); toggle.focus(); }
    });

    return { close: () => { if (isOpen()) setOpen(false); } };
}
