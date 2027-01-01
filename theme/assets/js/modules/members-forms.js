/**
 * Signup forms swapped in by Swup (post footer, Ghost signup cards).
 * Portal only binds form[data-members-form] present on initial load; later forms would fall back to
 * a native GET (?email=...). Relay their submission through the persistent footer form (outside #swup)
 * and mirror its state classes (loading, success, error) back to the source form.
 */
let started = false;
let watching = null; // { observer, detach, finish, proxy } for the in-flight submission
let errorIdSeq = 0;
const formStates = new WeakMap();

const STATES = ['loading', 'success', 'error'];
const ALLOWED_FORM_TYPES = new Set(['subscribe', 'signin', 'signup']);
const LOADING_TIMEOUT_MS = 25000;
// Extra fields read synchronously by Portal at submit time alongside email
const EXTRA_FIELDS = 'input[data-members-label]:not(:disabled), input[type=hidden][data-members-newsletter]:not(:disabled), '
    + 'input[type=checkbox][data-members-newsletter]:checked:not(:disabled), input[type=radio][data-members-newsletter]:checked:not(:disabled)';

/* --- DOM-clobber-safe prototype accessors --- */
const NODE_PROTO = Node.prototype;
const ELEMENT_PROTO = Element.prototype;
const HTML_ELEMENT_PROTO = HTMLElement.prototype;
const FORM_PROTO = HTMLFormElement.prototype;

const getIsConnected = Object.getOwnPropertyDescriptor(NODE_PROTO, 'isConnected').get;
const getNodeType = Object.getOwnPropertyDescriptor(NODE_PROTO, 'nodeType').get;
const getClassList = Object.getOwnPropertyDescriptor(ELEMENT_PROTO, 'classList').get;
const getDataset = Object.getOwnPropertyDescriptor(HTML_ELEMENT_PROTO, 'dataset').get;
const noValidateDesc = Object.getOwnPropertyDescriptor(FORM_PROTO, 'noValidate');
const elMatches = ELEMENT_PROTO.matches;
const elClosest = ELEMENT_PROTO.closest;
const elQuery = ELEMENT_PROTO.querySelector;
const elQueryAll = ELEMENT_PROTO.querySelectorAll;
const elHasAttr = ELEMENT_PROTO.hasAttribute;
const elGetAttr = ELEMENT_PROTO.getAttribute;
const elSetAttr = ELEMENT_PROTO.setAttribute;
const elRemoveAttr = ELEMENT_PROTO.removeAttribute;
const elAppend = ELEMENT_PROTO.append;
const formRequestSubmit = FORM_PROTO.requestSubmit;

const classListOf = (el) => getClassList.call(el);
const datasetOf = (el) => getDataset.call(el);
const query = (el, sel) => elQuery.call(el, sel);
const queryAll = (el, sel) => elQueryAll.call(el, sel);
const matchesForm = (node) => node instanceof HTMLFormElement && elMatches.call(node, 'form[data-members-form]');

/* --- Form state & accessibility --- */
/** Toggle aria-busy on the form and its submit button during in-flight requests. */
function setAriaBusy(form, busy) {
    const submitBtn = query(form, 'button[type="submit"]');
    if (busy) {
        elSetAttr.call(form, 'aria-busy', 'true');
        if (submitBtn) elSetAttr.call(submitBtn, 'aria-busy', 'true');
    } else {
        elRemoveAttr.call(form, 'aria-busy');
        if (submitBtn) elRemoveAttr.call(submitBtn, 'aria-busy');
    }
}

function clearNode(el) {
    if (el && el.childNodes.length) el.textContent = '';
}

function getOfflineMessage(form) {
    const direct = elGetAttr.call(form, 'data-offline-msg');
    if (direct) return direct;
    const proxy = proxyForm();
    return proxy ? (elGetAttr.call(proxy, 'data-offline-msg') || '') : '';
}

function setOfflineError(form) {
    const offlineMsg = getOfflineMessage(form);
    const errorEl = query(form, '[data-members-error]') || query(form, '.message-error');
    if (errorEl && offlineMsg) errorEl.textContent = offlineMsg;
    classListOf(form).add('error');
}

function clearEmailInvalid(form, errorWrap) {
    const emailInput = query(form, 'input[data-members-email]');
    if (!emailInput) return;
    elRemoveAttr.call(emailInput, 'aria-invalid');
    if (errorWrap?.id && elGetAttr.call(emailInput, 'aria-describedby') === errorWrap.id) {
        elRemoveAttr.call(emailInput, 'aria-describedby');
    }
}

/** Sync aria-busy, aria-invalid/describedby, live regions, and 25s loading timeout recovery. */
function syncFormState(form, state, { initial = false } = {}) {
    const classes = classListOf(form);
    const isLoading = classes.contains('loading');
    const isSuccess = classes.contains('success');
    const isError = classes.contains('error');
    const successEl = query(form, '.message-success');
    const errorWrap = query(form, '.message-error');
    const errorEl = query(form, '[data-members-error]') || errorWrap;
    const emailInput = query(form, 'input[data-members-email]');

    setAriaBusy(form, isLoading);

    if (state.loadingTimer) {
        clearTimeout(state.loadingTimer);
        state.loadingTimer = 0;
    }
    if (isLoading) {
        state.loadingTimer = setTimeout(() => {
            state.loadingTimer = 0;
            if (!getIsConnected.call(form) || !classListOf(form).contains('loading')) return;
            classListOf(form).remove('loading');
            setOfflineError(form);
        }, LOADING_TIMEOUT_MS);
    }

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

    if (isError) {
        if (emailInput) {
            if (errorWrap && !errorWrap.id) errorWrap.id = `cisma-members-error-${++errorIdSeq}`;
            elSetAttr.call(emailInput, 'aria-invalid', 'true');
            if (errorWrap?.id) elSetAttr.call(emailInput, 'aria-describedby', errorWrap.id);
        }
    } else {
        clearEmailInvalid(form, errorWrap);
    }

    state.wasLoading = isLoading;
    state.wasSuccess = isSuccess;
    state.wasError = isError;
}

function observeFormState(form) {
    if (!matchesForm(form) || formStates.has(form)) return;
    const classes = classListOf(form);
    const successEl = query(form, '.message-success');
    const errorWrap = query(form, '.message-error');
    const errorEl = query(form, '[data-members-error]') || errorWrap;
    // Clone initial feedback markup/text so live regions stay empty while idle and re-announce on transition
    const state = {
        savedSuccess: successEl ? [...successEl.childNodes].map((n) => n.cloneNode(true)) : [],
        savedError: errorEl ? errorEl.textContent.trim() : '',
        wasLoading: classes.contains('loading'),
        wasSuccess: classes.contains('success'),
        wasError: classes.contains('error'),
        loadingTimer: 0,
        observer: null,
    };
    formStates.set(form, state);
    syncFormState(form, state, { initial: true });
    state.observer = new MutationObserver(() => syncFormState(form, state));
    state.observer.observe(form, { attributes: true, attributeFilter: ['class'] });
}

/* --- Proxy relay --- */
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
        const proxyClasses = classListOf(proxy);
        if (activeSource) {
            const sourceClasses = classListOf(activeSource);
            STATES.forEach((c) => sourceClasses.toggle(c, proxyClasses.contains(c)));
            const proxyErr = query(proxy, '[data-members-error]');
            const sourceErr = query(activeSource, '[data-members-error]');
            if (proxyErr && sourceErr && proxyErr.textContent.trim()) {
                sourceErr.textContent = proxyErr.textContent;
            }
        }
        if (proxyClasses.contains('success') || proxyClasses.contains('error')) stopWatching();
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
    elSetAttr.call(copy, attr, '');
    elAppend.call(extras, copy);
}

/** Submit through the footer form using the source form's email, name, type, and extra fields. */
function relay(source, proxy) {
    const proxyClasses = classListOf(proxy);
    // Previous submission still in flight: Portal disables the footer form until response, so re-submitting would trigger native GET
    if (proxyClasses.contains('loading')) return;

    const email = query(proxy, 'input[data-members-email]');
    if (!email) {
        setOfflineError(source);
        return;
    }
    const proxyErr = query(proxy, '[data-members-error]');
    const proxyDs = datasetOf(proxy);
    const sourceDs = datasetOf(source);
    const previous = {
        email: email.value,
        type: proxyDs.membersForm,
        redirect: proxyDs.membersAutoredirect,
        noValidate: noValidateDesc.get.call(proxy),
        states: STATES.filter((c) => proxyClasses.contains(c)),
        errorText: proxyErr ? proxyErr.textContent : '',
    };
    // Clear previous footer state and error text before mirroring starts
    proxyClasses.remove('success', 'error');
    if (proxyErr) proxyErr.textContent = '';
    email.value = query(source, 'input[data-members-email]')?.value ?? '';

    // Portal reads name, type, labels, and newsletters synchronously on submit, so borrowed fields
    // only need to exist during dispatch
    const extras = document.createElement('div');
    extras.hidden = true;
    const name = query(source, 'input[data-members-name]');
    if (name && !name.disabled) appendHidden(extras, 'data-members-name', name.value);
    queryAll(source, EXTRA_FIELDS).forEach((input) => {
        const attr = elHasAttr.call(input, 'data-members-label') ? 'data-members-label' : 'data-members-newsletter';
        appendHidden(extras, attr, input.value);
    });
    const requestedType = sourceDs.membersForm;
    proxyDs.membersForm = ALLOWED_FORM_TYPES.has(requestedType) ? requestedType : 'subscribe';
    const autoredirect = sourceDs.membersAutoredirect;
    if (autoredirect === 'true' || autoredirect === 'false') proxyDs.membersAutoredirect = autoredirect;
    noValidateDesc.set.call(proxy, true); // source form already passed native validation
    elAppend.call(proxy, extras);

    mirror(proxy, source, () => {
        // Restore footer form state once the relayed submission settles
        const restored = classListOf(proxy);
        restored.remove('loading', 'success', 'error');
        previous.states.forEach((c) => restored.add(c));
        email.value = previous.email;
        if (proxyErr) proxyErr.textContent = previous.errorText;
    });
    try {
        if (typeof formRequestSubmit === 'function') formRequestSubmit.call(proxy);
        else proxy.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    } catch (err) {
        stopWatching();
        throw err;
    } finally {
        extras.remove();
        noValidateDesc.set.call(proxy, previous.noValidate);
        proxyDs.membersForm = previous.type;
        if (previous.redirect === undefined) delete proxyDs.membersAutoredirect;
        else proxyDs.membersAutoredirect = previous.redirect;
    }
}

/* --- Event handlers & init --- */
function onSubmit(event) {
    const form = event.target;
    if (!matchesForm(form)) return;
    const isPortalOwned = elHasAttr.call(form, 'data-portal-owned');
    const inSwup = Boolean(elClosest.call(form, '#swup'));
    // Prevent native GET before inspecting mutable form state on #swup forms
    if (!isPortalOwned && inSwup) {
        event.preventDefault();
        event.stopPropagation(); // guard against double submit if Portal did bind this form
    }
    // Prevent duplicate submits while a request is already in flight
    if (classListOf(form).contains('loading')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
    }
    if (isPortalOwned || !inSwup) return;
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
    if (event.defaultPrevented || !matchesForm(form)) return;
    event.preventDefault();
    setOfflineError(form);
}

function onInput(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const form = elClosest.call(target, 'form[data-members-form]');
    if (!matchesForm(form)) return;
    const classes = classListOf(form);
    if (classes.contains('error')) classes.remove('error');
    clearEmailInvalid(form, query(form, '.message-error'));
}

export function initMembersForms() {
    if (started) return;
    started = true;
    // Forms present on initial load are bound directly by Portal on startup
    document.querySelectorAll('form[data-members-form]').forEach((form) => {
        datasetOf(form).portalOwned = '';
        observeFormState(form);
    });
    const swup = document.getElementById('swup');
    if (swup) {
        // Observe forms swapped in by Swup without coupling main.js to this module
        new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                for (const node of mutation.addedNodes) {
                    if (getNodeType.call(node) !== 1) continue;
                    if (elMatches.call(node, 'form[data-members-form]')) observeFormState(node);
                    elQueryAll.call(node, 'form[data-members-form]').forEach(observeFormState);
                }
            }
        }).observe(swup, { childList: true });
    }
    // Capture runs before Portal's listener so duplicate submits are blocked and #swup forms relay first;
    // bubble catches submissions left unhandled when Portal is blocked or offline so emails never leak via GET.
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('submit', onUnhandledSubmit);
    document.addEventListener('input', onInput);
}

/** New Swup visit: detach mirroring from the outgoing source form, keeping footer cleanup if in flight. */
export function resetMembersForms() {
    if (!watching) return;
    if (classListOf(watching.proxy).contains('loading')) watching.detach();
    else stopWatching();
}
