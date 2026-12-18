/**
 * Cisma — ponto de entrada (empacotado em assets/built/main.js pelo esbuild).
 *
 * initOnce(): listeners globais (scroll, gaveta) em elementos que ficam fora do
 *             container do Swup. Roda uma única vez por carregamento real.
 * initPage(): tudo que depende do conteúdo de #swup. Roda no carregamento
 *             e a cada navegação do Swup (hook content:replace).
 */
import { initHeader, refreshHeader } from './modules/header.js';
import { initNavigation, closeMenu } from './modules/navigation.js';
import { initProgress, refreshProgress } from './modules/progress.js';
import { initPostParser } from './modules/post-parser.js';
import { initPrefsUI, closePopovers } from './modules/prefs-ui.js';
import { initSwup } from './modules/swup-controller.js';
import { initMembersForms, resetMembersForms } from './modules/members-forms.js';

function safe(name, fn) {
    try { fn(); } catch (e) { console.warn(`[cisma] ${name}:`, e); }
}

function initOnce() {
    safe('cabeçalho', initHeader);
    safe('menu', initNavigation);
    safe('progresso', initProgress);
    safe('preferências', initPrefsUI);
    safe('inscrição', initMembersForms);
}

function initPage() {
    safe('cabeçalho', refreshHeader); // inclui a editoria atual (markEditoria)
    safe('notas', initPostParser);
    safe('progresso', refreshProgress);
}

function start() {
    initOnce();
    initPage();
    safe('swup', () => initSwup({
        onVisitStart: () => {
            safe('menu', closeMenu);
            safe('preferências', closePopovers);
            safe('inscrição', resetMembersForms);
        },
        onContentReplace: initPage,
    }));
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
    start();
}
