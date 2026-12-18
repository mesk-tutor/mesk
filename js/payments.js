// Pi payments, app side: one voluntary support payment, approved and completed by the
// app's own server.
//
// The student's browser never decides that a payment happened. The Pi SDK opens the
// payment flow, our server approves it, and only when our server has completed it with
// Pi does this module report success. A cancel, an error or a refused approval is
// reported as it is: nothing here ever pretends a payment went through.
//
// Payments need Pi Browser, the Pi SDK and a server with PI_API_KEY set. Outside those,
// the screen says payments are unavailable and the rest of the app is untouched.
import { config } from './config.js';
import { isPiBrowser } from './pi.js';
import { state } from './state.js';

// What the server says about payments: whether they are set up, and the amount it will
// actually check. Until it answers, payments are treated as unavailable.
let info = { checked: false, enabled: false, amount: config.payments.amount, network: '', reason: '' };

// A page opened from a file has no server behind it, so there is nothing to ask and
// nothing to fetch: payments are simply not available there.
function servedByServer() {
    return typeof location === 'undefined' || /^https?:$/.test(location.protocol);
}

export function paymentsInfo() {
    return info;
}

export async function checkPayments(force) {
    if (info.checked && !force) return info;
    if (!servedByServer()) {
        info = { checked: true, enabled: false, amount: config.payments.amount, network: '', reason: 'no-server' };
        return info;
    }
    try {
        const response = await fetch(config.payments.endpoint, {
            method: 'GET',
            headers: { 'x-device-id': state.deviceId() },
            cache: 'no-store',
        });
        if (!response.ok) throw new Error('bad status');
        const data = await response.json();
        const amount = Number(data && data.amount);
        info = {
            checked: true,
            enabled: Boolean(data && data.enabled),
            // The server's amount wins: it is the number the server checks, so the
            // number on screen is always the number that will be verified.
            amount: Number.isFinite(amount) && amount > 0 ? amount : config.payments.amount,
            network: (data && data.network) || '',
            reason: data && data.enabled ? '' : 'not-configured',
        };
    } catch {
        info = { checked: true, enabled: false, amount: config.payments.amount, network: '', reason: 'no-server' };
    }
    return info;
}

async function send(payload) {
    try {
        const response = await fetch(config.payments.endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-device-id': state.deviceId() },
            body: JSON.stringify(payload),
        });
        const data = await response.json().catch(() => null);
        if (response.ok && data && data.ok) return { ok: true };
        return { ok: false, code: (data && data.error && data.error.code) || 'server_error' };
    } catch {
        return { ok: false, code: 'network' };
    }
}

// A payment Pi found unfinished from an earlier visit. Completing it is the developer's
// job, and it is what lets the student start a new payment at all.
export function completeUnfinished(payment) {
    if (!payment || !payment.identifier) return Promise.resolve({ ok: false, code: 'bad_request' });
    const txid = payment.transaction && payment.transaction.txid ? String(payment.transaction.txid) : '';
    if (!txid) return Promise.resolve({ ok: false, code: 'not_verified' });
    return send({ action: 'complete', paymentId: String(payment.identifier), txid });
}

// The states this module reports. Nothing else is a success.
//   paid        Pi confirmed the payment and our server completed it
//   cancelled   the student closed the payment screen, or Pi cancelled the payment
//   failed      something went wrong; no payment was taken as far as we know
//   unavailable payments cannot be made here (no Pi Browser, no SDK, no key on server)
export function payWithPi({ memo }) {
    return new Promise((resolve) => {
        let settled = false;
        const finish = (state, reason) => {
            if (settled) return;
            settled = true;
            resolve({ state, reason: reason || '' });
        };

        if (!config.payments.enabled) return finish('unavailable', 'disabled');
        if (!isPiBrowser()) return finish('unavailable', 'not-pi-browser');
        const pi = typeof window !== 'undefined' ? window.Pi : undefined;
        if (!pi || typeof pi.createPayment !== 'function') return finish('unavailable', 'sdk-missing');
        if (!info.checked) return finish('unavailable', 'not-checked');
        if (!info.enabled) return finish('unavailable', info.reason || 'not-configured');

        const amount = info.amount;
        try {
            pi.createPayment(
                {
                    amount,
                    memo,
                    metadata: Object.assign({}, config.payments.metadata, { amount }),
                },
                {
                    // Phase I: our server approves, which is what lets the student pay.
                    onReadyForServerApproval: (paymentId) => {
                        // Pi calls this again every few seconds if it fails; one attempt
                        // is enough, and a payment already settled is not retried.
                        if (settled) return;
                        send({ action: 'approve', paymentId: String(paymentId) }).then((result) => {
                            if (!result.ok) finish('failed', result.code);
                        });
                    },
                    // Phase III: our server completes. Only a 200 here means paid.
                    onReadyForServerCompletion: (paymentId, txid) => {
                        if (settled) return;
                        send({ action: 'complete', paymentId: String(paymentId), txid: String(txid) }).then((result) => {
                            if (result.ok) finish('paid', '');
                            else finish('failed', result.code);
                        });
                    },
                    onCancel: () => finish('cancelled', ''),
                    onError: () => finish('failed', 'error'),
                },
            );
        } catch {
            finish('failed', 'error');
        }
    });
}
