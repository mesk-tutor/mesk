// دعم التطبيق: one voluntary support payment, in Pi.
//
// The screen says exactly what the money is for before anything is tapped: a one-off
// payment the student chooses to make, not a subscription and not a purchase. The
// amount shown is the amount the server checks. Nothing on this screen ever claims a
// payment that did not happen: a cancel, a failure and a missing Pi Browser each have
// their own plain message.
import { el, clear, append } from '../dom.js';
import { checkPayments, paymentsInfo, payWithPi } from '../payments.js';
import { initPi, isPiBrowser } from '../pi.js';
import { config } from '../config.js';

// A Pi amount keeps Latin digits whatever the interface language is: the wallet shows
// the same number, and a student comparing the two must see the same thing.
export function formatAmount(amount) {
    return `${amount} π`;
}

export function mountSupport(root, ctx) {
    const { t, go } = ctx;
    let status = 'idle';
    let reason = '';
    let info = paymentsInfo();

    function message() {
        if (status === 'working') return t('pay.working');
        if (status === 'paid') return t('pay.success');
        if (status === 'cancelled') return t('pay.cancelled');
        if (status === 'failed') return t('pay.failed');
        if (status === 'unavailable') {
            return reason === 'not-configured' ? t('pay.notConfigured') : t('pay.unavailable');
        }
        // Before anything is tapped: say why the button is off, if it is.
        if (!info.enabled) return info.reason === 'not-configured' ? t('pay.notConfigured') : t('pay.unavailable');
        if (!isPiBrowser()) return t('pay.unavailable');
        return '';
    }

    async function pay() {
        status = 'working';
        reason = '';
        paint();
        // The SDK is loaded and initialised here too, so the screen works when it is
        // opened directly rather than through settings.
        await initPi();
        const result = await payWithPi({ memo: t('pay.memo') });
        status = result.state;
        reason = result.reason;
        paint();
    }

    function paint() {
        clear(root);
        const block = el('div', { class: 'ml-block' });
        block.append(el('h2', { class: 'ml-h2', text: t('pay.title') }));
        block.append(el('p', { class: 'ml-p', text: t('pay.intro') }));
        block.append(el('p', { class: 'ml-p', text: t('pay.notSubscription') }));

        if (info.enabled) {
            block.append(
                el(
                    'p',
                    { class: 'ml-amount' },
                    t('pay.amountLabel'),
                    ' ',
                    el('span', { class: 'ml-amount-value', dir: 'ltr', text: formatAmount(info.amount) }),
                ),
            );
        }

        const note = message();
        if (note) block.append(el('p', { class: status === 'paid' ? 'ml-callout-title' : 'ml-hint', text: note }));

        // One payment at a time, and no second button after a payment went through.
        if (status !== 'paid') {
            const ready = info.enabled && isPiBrowser() && status !== 'working';
            block.append(
                el(
                    'div',
                    { class: 'ml-actions' },
                    el('button', {
                        type: 'button',
                        class: 'ml-btn is-primary',
                        text: t('pay.button'),
                        disabled: !ready,
                        onClick: () => {
                            if (ready) pay();
                        },
                    }),
                ),
            );
        }

        if (config.pi.sandbox) {
            block.append(el('p', { class: 'ml-hint', text: t('pay.testnet') }));
        }

        block.append(
            el(
                'div',
                { class: 'ml-actions' },
                el('button', { type: 'button', class: 'ml-btn', text: t('pay.backToApp'), onClick: () => go('/settings') }),
            ),
        );

        append(root, [block]);
    }

    paint();
    // Ask the server whether payments are set up, then paint again with the answer.
    checkPayments(true).then((answer) => {
        info = answer;
        if (status === 'idle') paint();
    });
}
