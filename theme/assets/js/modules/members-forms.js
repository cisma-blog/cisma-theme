/**
 * Formulários de inscrição que chegam pelo Swup (fim do post, cards de inscrição do Ghost).
 * O Portal só liga os form[data-members-form] do carregamento inicial; os que vêm depois fariam um GET
 * nativo (?email=...). Aqui eles repassam o envio ao formulário do rodapé, fora de #swup e sempre ligado
 * pelo Portal, e espelham de volta o estado dele (loading, success, error).
 */
let started = false;
let watching = null; // { observer, finish } do envio em andamento

const STATES = ['loading', 'success', 'error'];
// Campos que o Portal lê no momento do envio, além do e-mail
const EXTRA_FIELDS = 'input[data-members-label], input[type=hidden][data-members-newsletter], '
    + 'input[type=checkbox][data-members-newsletter]:checked, input[type=radio][data-members-newsletter]:checked';

/** Formulário do rodapé: o único sempre ligado pelo Portal, porque nunca sai da página. */
const proxyForm = () => document.querySelector('.site-footer form[data-members-form][data-portal-owned]');

function stopWatching() {
    watching?.finish();
    watching = null;
}

/** Repete no formulário de origem as classes de estado do rodapé até o envio terminar. */
function mirror(proxy, source, restore) {
    stopWatching();
    const sync = () => {
        STATES.forEach((c) => source.classList.toggle(c, proxy.classList.contains(c)));
        if (proxy.classList.contains('success') || proxy.classList.contains('error')) stopWatching();
    };
    const observer = new MutationObserver(sync);
    observer.observe(proxy, { attributes: true, attributeFilter: ['class'] });
    watching = {
        observer,
        finish: () => {
            observer.disconnect();
            restore();
        },
    };
    sync();
}

/** Envia pelo formulário do rodapé com o e-mail, o nome, o tipo e os campos extras do formulário de origem. */
function relay(source, proxy) {
    // Envio anterior ainda em curso: o Portal desligou o rodapé até a resposta, um novo envio seria GET nativo
    if (proxy.classList.contains('loading')) return;

    const email = proxy.querySelector('input[data-members-email]');
    const previous = { email: email.value, type: proxy.dataset.membersForm, redirect: proxy.dataset.membersAutoredirect };
    email.value = source.querySelector('input[data-members-email]')?.value ?? '';

    // O Portal lê nome, tipo, etiquetas e newsletters de forma síncrona no submit: os campos emprestados
    // só precisam existir durante o requestSubmit()
    const extras = document.createElement('div');
    extras.hidden = true;
    const name = source.querySelector('input[data-members-name]');
    if (name) extras.append(Object.assign(name.cloneNode(), { value: name.value }));
    source.querySelectorAll(EXTRA_FIELDS).forEach((input) => {
        const copy = document.createElement('input');
        copy.type = 'hidden';
        copy.value = input.value;
        if (input.hasAttribute('data-members-label')) copy.setAttribute('data-members-label', '');
        else copy.setAttribute('data-members-newsletter', '');
        extras.append(copy);
    });
    proxy.dataset.membersForm = source.dataset.membersForm || 'subscribe';
    if (source.dataset.membersAutoredirect) proxy.dataset.membersAutoredirect = source.dataset.membersAutoredirect;
    proxy.append(extras);

    mirror(proxy, source, () => {
        // Terminado o envio, o rodapé volta a ser o formulário que era
        proxy.classList.remove('success', 'error');
        email.value = previous.email;
    });
    source.dataset.relayed = '';
    try {
        proxy.requestSubmit();
    } finally {
        delete source.dataset.relayed;
        extras.remove();
        proxy.dataset.membersForm = previous.type;
        if (previous.redirect === undefined) delete proxy.dataset.membersAutoredirect;
        else proxy.dataset.membersAutoredirect = previous.redirect;
    }
}

function onSubmit(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('form[data-members-form]:not([data-portal-owned])')) return;
    if (!form.closest('#swup')) return;
    // Sem o Portal neste formulário: nada de GET nativo; o envio vai pelo rodapé
    event.preventDefault();
    event.stopPropagation(); // se o Portal tiver chegado a ligar este formulário, ele não envia uma segunda vez
    const proxy = proxyForm();
    if (proxy) {
        relay(form, proxy);
        return;
    }
    // Sem rodapé (não acontece no default.hbs): abre a inscrição do Portal.
    // Limite conhecido: o Portal 2.x não aceita e-mail preenchido pela URL.
    window.location.hash = '#/portal/signup';
}

/** Envio repassado que nenhum listener do Portal tratou (Portal fora do ar): nada de GET nativo. */
function onUnhandledProxySubmit(event) {
    const form = event.target;
    if (event.defaultPrevented || !(form instanceof HTMLFormElement) || !form.matches('form[data-portal-owned]')) return;
    if (!document.querySelector('form[data-relayed]')) return;
    event.preventDefault();
    form.classList.add('error');
}

export function initMembersForms() {
    if (started) return;
    started = true;
    // Os do primeiro carregamento são do Portal (ele os liga quando inicia)
    document.querySelectorAll('form[data-members-form]').forEach((form) => { form.dataset.portalOwned = ''; });
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('submit', onUnhandledProxySubmit);
}

/** Nova visita do Swup: o formulário de origem sai da página, o espelhamento para. */
export function resetMembersForms() {
    stopWatching();
}
