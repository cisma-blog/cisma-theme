/**
 * Formulários de inscrição que chegam pelo Swup (fim do post, cards de inscrição do Ghost).
 * O Portal só liga os form[data-members-form] do carregamento inicial; os que vêm depois fariam um GET
 * nativo (?email=...). Aqui eles repassam o envio ao formulário do rodapé, fora de #swup e sempre ligado
 * pelo Portal, e espelham de volta o estado dele (loading, success, error).
 */
let started = false;
let watching = null; // { observer, detach, finish, proxy } do envio em andamento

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
    let activeSource = source;
    const sync = () => {
        if (activeSource) {
            STATES.forEach((c) => activeSource.classList.toggle(c, proxy.classList.contains(c)));
            const proxyErr = proxy.querySelector('[data-members-error]');
            const sourceErr = activeSource.querySelector('[data-members-error]');
            if (proxyErr && sourceErr && proxyErr.textContent) {
                sourceErr.textContent = proxyErr.textContent;
            }
        }
        if (proxy.classList.contains('success') || proxy.classList.contains('error')) stopWatching();
    };
    const observer = new MutationObserver(sync);
    observer.observe(proxy, { attributes: true, attributeFilter: ['class'] });
    watching = {
        observer,
        proxy,
        detach: () => { activeSource = null; },
        finish: () => {
            observer.disconnect();
            restore();
        },
    };
}

/** Envia pelo formulário do rodapé com o e-mail, o nome, o tipo e os campos extras do formulário de origem. */
function relay(source, proxy) {
    // Envio anterior ainda em curso: o Portal desligou o rodapé até a resposta, um novo envio seria GET nativo
    if (proxy.classList.contains('loading')) return;

    const email = proxy.querySelector('input[data-members-email]');
    if (!email) return;
    const previous = {
        email: email.value,
        type: proxy.dataset.membersForm,
        redirect: proxy.dataset.membersAutoredirect,
        noValidate: proxy.noValidate,
        states: STATES.filter((c) => proxy.classList.contains(c)),
    };
    // Limpa estado anterior do rodapé antes de iniciar o espelhamento
    proxy.classList.remove('success', 'error');
    email.value = source.querySelector('input[data-members-email]')?.value ?? '';

    // O Portal lê nome, tipo, etiquetas e newsletters de forma síncrona no submit: os campos emprestados
    // só precisam existir durante o envio
    const extras = document.createElement('div');
    extras.hidden = true;
    const name = source.querySelector('input[data-members-name]');
    if (name) {
        const copy = document.createElement('input');
        copy.type = 'hidden';
        copy.value = name.value;
        copy.setAttribute('data-members-name', '');
        extras.append(copy);
    }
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
    proxy.noValidate = true; // o formulário de origem já passou pela validação nativa
    proxy.append(extras);

    mirror(proxy, source, () => {
        // Terminado o envio, o rodapé volta a ser o formulário que era
        proxy.classList.remove('loading', 'success', 'error');
        previous.states.forEach((c) => proxy.classList.add(c));
        email.value = previous.email;
    });
    source.dataset.relayed = '';
    try {
        if (typeof proxy.requestSubmit === 'function') proxy.requestSubmit();
        else proxy.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    } catch (err) {
        stopWatching();
        throw err;
    } finally {
        delete source.dataset.relayed;
        extras.remove();
        proxy.noValidate = previous.noValidate;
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

/** Qualquer envio em form[data-members-form] não tratado pelo Portal (bloqueado/offline): nunca vaza e-mail via GET. */
function onUnhandledSubmit(event) {
    const form = event.target;
    if (event.defaultPrevented || !(form instanceof HTMLFormElement) || !form.matches('form[data-members-form]')) return;
    event.preventDefault();
    form.classList.add('error');
}

export function initMembersForms() {
    if (started) return;
    started = true;
    // Os do primeiro carregamento são do Portal (ele os liga quando inicia)
    document.querySelectorAll('form[data-members-form]').forEach((form) => { form.dataset.portalOwned = ''; });
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('submit', onUnhandledSubmit);
}

/** Nova visita do Swup: desliga o espelhamento no formulário de origem, mas mantém cleanup do rodapé se em curso. */
export function resetMembersForms() {
    if (!watching) return;
    if (watching.proxy.classList.contains('loading')) watching.detach();
    else stopWatching();
}
