/**
 * Cisma — main entry point (bundled to assets/built/main.js by esbuild).
 *
 * initOnce(): global listeners (scroll, overlays, prefs, signup) on persistent elements outside #swup.
 * initPage(): per-page behavior inside #swup, run on initial load and after every Swup content:replace.
 */
import { initHeader, refreshHeader } from './modules/header.js';
import { initOverlays, closeOverlays } from './modules/overlay.js';
import { initProgress, refreshProgress } from './modules/progress.js';
import { initPostParser } from './modules/post-parser.js';
import { initFootnotesUI, closeFootnotePopover } from './modules/footnotes-ui.js';
import { initCitation } from './modules/citation.js';
import { initPrefsUI, refreshPrefsUI } from './modules/prefs-ui.js';
import { initSwup } from './modules/swup-controller.js';
import { initMembersForms, resetMembersForms } from './modules/members-forms.js';

function safe(name, fn) {
    try { fn(); } catch (e) { console.warn(`[cisma] ${name}:`, e); }
}

function initOnce() {
    safe('header', initHeader);
    safe('overlays', () => initOverlays({ onReadingOpen: () => refreshPrefsUI() }));
    safe('progress', initProgress);
    safe('preferences', initPrefsUI);
    safe('signup', initMembersForms);
}

function initPage() {
    safe('header', refreshHeader);
    safe('notes', initPostParser);
    safe('footnotes', initFootnotesUI);
    safe('citation', initCitation);
    safe('progress', refreshProgress);
}

function start() {
    initOnce();
    initPage();
    safe('swup', () => initSwup({
        onVisitStart: () => {
            safe('overlays', closeOverlays);
            safe('footnotes', closeFootnotePopover);
            safe('signup', resetMembersForms);
        },
        onContentReplace: initPage,
    }));
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
    start();
}
