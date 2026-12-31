/**
 * Signup forms swapped in by Swup (post footer, Ghost signup cards).
 * Portal only binds form[data-members-form] present on initial load; later forms would fall back to
 * a native GET (?email=...). Relay their submission through the persistent footer form (outside #swup)
 * and mirror its state classes (loading, success, error) back to the source form.
 */
let started = false;
let watching = null; // { observer, detach, finish, proxy } for the in-flight submission
const formStates = new WeakMap();

const STATES = ['loading', 'success', 'error'];
// Extra fields read synchronously by Portal at submit time alongside email
const EXTRA_FIELDS = 'input[data-members-label], input[type=hidden][data-members-newsletter], '
    + 'input[type=checkbox][data-members-newsletter]:checked, input[type=radio][data-members-newsletter]:checked';

/** Toggle aria-busy on the form and its submit button during in-flight requests. */
function setAriaBusy(form, busy) {
    const submitBtn = form.querySelector('button[type="submit"]');
    if (busy) {
        form.setAttribute('aria-busy', 'true');
        submitBtn?.setAttribute('aria-busy', 'true');
    } else {
        form.removeAttribute('aria-busy');
        submitBtn?.removeAttribute('aria-busy');
    }
}

function clearNode(el) {
    if (el && el.childNodes.length) el.textContent = '';
}

/** Sync aria-busy on the form/button and populate live regions only on state transitions. */
function syncFormState(form, state, { initial = false } = {}) {
    const isLoading = form.classList.contains('loading');
    const isSuccess = form.classList.contains('success');
    const isError = form.classList.contains('error');
    const successEl = form.querySelector('.message-success');
    const errorWrap = form.querySelector('.message-error');
    const errorEl = form.querySelector('[data-members-error]') || errorWrap;

    setAriaBusy(form, isLoading);

    const enteringLoading = isLoading && !state.wasLoading;
    const leftSuccess = !isSuccess && state.wasSuccess && !isLoading;
    const leftError = !isError && state.wasError && !isLoading;

    if (successEl) {
        if (isSuccess) {
            if (!state.wasSuccess || !successEl.textContent.trim()) {
                successEl.replaceChildren(...state.savedSuccess.map((n) => n.cloneNode(true)));
            }
        } else if (initial || enteringLoading || leftSuccess || isError) {
            clearNode(successEl);
        }
    }

    if (errorEl) {
        if (isError) {
            if (!errorEl.textContent.trim() && state.savedError) {
                errorEl.textContent = state.savedError;
            }
        } else if (initial || enteringLoading || leftError || isSuccess) {
            clearNode(errorEl);
        }
    }

    state.wasLoading = isLoading;
    state.wasSuccess = isSuccess;
    state.wasError = isError;
}

function observeFormState(form) {
    if (!(form instanceof HTMLFormElement) || formStates.has(form)) return;
    const successEl = form.querySelector('.message-success');
    const errorWrap = form.querySelector('.message-error');
    const errorEl = form.querySelector('[data-members-error]') || errorWrap;
    // Clone initial feedback markup/text so live regions stay empty while idle and re-announce on transition
    const state = {
        savedSuccess: successEl ? [...successEl.childNodes].map((n) => n.cloneNode(true)) : [],
        savedError: errorEl ? errorEl.textContent.trim() : '',
        wasLoading: form.classList.contains('loading'),
        wasSuccess: form.classList.contains('success'),
        wasError: form.classList.contains('error'),
        observer: null,
    };
    formStates.set(form, state);
    syncFormState(form, state, { initial: true });
    state.observer = new MutationObserver(() => syncFormState(form, state));
    state.observer.observe(form, { attributes: true, attributeFilter: ['class'] });
}

/** Footer form: the only form permanently bound by Portal because it never leaves the page. */
const proxyForm = () => document.querySelector('.site-footer form[data-members-form][data-portal-owned]');

function stopWatching() {
    watching?.finish();
    watching = null;
}

/** Mirror the footer form's state classes onto the source form until submission finishes. */
function mirror(proxy, source, restore) {
    stopWatching();
    let activeSource = source;
    const sync = () => {
        if (activeSource) {
            STATES.forEach((c) => activeSource.classList.toggle(c, proxy.classList.contains(c)));
            const proxyErr = proxy.querySelector('[data-members-error]');
            const sourceErr = activeSource.querySelector('[data-members-error]');
            if (proxyErr && sourceErr && proxyErr.textContent.trim()) {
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
        // Stop mirroring into an outgoing #swup form without cancelling proxy restore() for the in-flight request
        detach: () => { activeSource = null; },
        finish: () => {
            observer.disconnect();
            restore();
        },
    };
}

function appendHidden(extras, attr, value) {
    const copy = document.createElement('input');
    copy.type = 'hidden';
    copy.value = value;
    copy.setAttribute(attr, '');
    extras.append(copy);
}

/** Submit through the footer form using the source form's email, name, type, and extra fields. */
function relay(source, proxy) {
    // Previous submission still in flight: Portal disables the footer form until response, so re-submitting would trigger native GET
    if (proxy.classList.contains('loading')) return;

    const email = proxy.querySelector('input[data-members-email]');
    if (!email) return;
    const proxyErr = proxy.querySelector('[data-members-error]');
    const previous = {
        email: email.value,
        type: proxy.dataset.membersForm,
        redirect: proxy.dataset.membersAutoredirect,
        noValidate: proxy.noValidate,
        states: STATES.filter((c) => proxy.classList.contains(c)),
        errorText: proxyErr ? proxyErr.textContent : '',
    };
    // Clear previous footer state and error text before mirroring starts
    proxy.classList.remove('success', 'error');
    if (proxyErr) proxyErr.textContent = '';
    email.value = source.querySelector('input[data-members-email]')?.value ?? '';

    // Portal reads name, type, labels, and newsletters synchronously on submit, so borrowed fields
    // only need to exist during dispatch
    const extras = document.createElement('div');
    extras.hidden = true;
    const name = source.querySelector('input[data-members-name]');
    if (name) appendHidden(extras, 'data-members-name', name.value);
    source.querySelectorAll(EXTRA_FIELDS).forEach((input) => {
        const attr = input.hasAttribute('data-members-label') ? 'data-members-label' : 'data-members-newsletter';
        appendHidden(extras, attr, input.value);
    });
    proxy.dataset.membersForm = source.dataset.membersForm || 'subscribe';
    const autoredirect = source.dataset.membersAutoredirect;
    if (autoredirect === 'true' || autoredirect === 'false') proxy.dataset.membersAutoredirect = autoredirect;
    proxy.noValidate = true; // source form already passed native validation
    proxy.append(extras);

    mirror(proxy, source, () => {
        // Restore footer form state once the relayed submission settles
        proxy.classList.remove('loading', 'success', 'error');
        previous.states.forEach((c) => proxy.classList.add(c));
        email.value = previous.email;
        if (proxyErr) proxyErr.textContent = previous.errorText;
    });
    try {
        if (typeof proxy.requestSubmit === 'function') proxy.requestSubmit();
        else proxy.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    } catch (err) {
        stopWatching();
        throw err;
    } finally {
        extras.remove();
        proxy.noValidate = previous.noValidate;
        proxy.dataset.membersForm = previous.type;
        if (previous.redirect === undefined) delete proxy.dataset.membersAutoredirect;
        else proxy.dataset.membersAutoredirect = previous.redirect;
    }
}

function onSubmit(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('form[data-members-form]')) return;
    // Prevent duplicate submits while a request is already in flight
    if (form.classList.contains('loading')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
    }
    if (form.hasAttribute('data-portal-owned') || !form.closest('#swup')) return;
    // Portal is not bound to this form: prevent native GET and relay through the footer form
    event.preventDefault();
    event.stopPropagation(); // guard against double submit if Portal did bind this form
    const proxy = proxyForm();
    if (proxy) {
        relay(form, proxy);
        return;
    }
    // No footer form (never happens in default.hbs): fall back to Portal signup modal.
    // Known limit: Portal 2.x does not accept a pre-filled email via URL.
    window.location.hash = '#/portal/signup';
}

/** Any form[data-members-form] submission unhandled by Portal (blocked/offline): never leak email via GET. */
function onUnhandledSubmit(event) {
    const form = event.target;
    if (event.defaultPrevented || !(form instanceof HTMLFormElement) || !form.matches('form[data-members-form]')) return;
    event.preventDefault();
    form.classList.add('error');
}

export function initMembersForms() {
    if (started) return;
    started = true;
    // Forms present on initial load are bound directly by Portal on startup
    document.querySelectorAll('form[data-members-form]').forEach((form) => {
        form.dataset.portalOwned = '';
        observeFormState(form);
    });
    const swup = document.getElementById('swup');
    if (swup) {
        // Observe forms swapped in by Swup without coupling main.js to this module
        new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                for (const node of mutation.addedNodes) {
                    if (node.nodeType !== 1) continue;
                    if (node.matches('form[data-members-form]')) observeFormState(node);
                    node.querySelectorAll('form[data-members-form]').forEach(observeFormState);
                }
            }
        }).observe(swup, { childList: true });
    }
    // Capture runs before Portal's listener so duplicate submits are blocked and #swup forms relay first;
    // bubble catches submissions left unhandled when Portal is blocked or offline so emails never leak via GET.
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('submit', onUnhandledSubmit);
}

/** New Swup visit: detach mirroring from the outgoing source form, keeping footer cleanup if in flight. */
export function resetMembersForms() {
    if (!watching) return;
    if (watching.proxy.classList.contains('loading')) watching.detach();
    else stopWatching();
}
