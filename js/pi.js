// The one place Pi Network is touched. Stage 1 leaves it switched off: config.pi.enabled
// is false, index.html carries no Pi SDK script, and every call here returns "not yet".
//
// Stage 2 fills in these three functions and nothing else in the app changes:
//   initPi()   - load the SDK, then Pi.authenticate(['username', 'payments'], onIncompletePaymentFound)
//   piSignIn() - hand the returned access token to the server, which verifies it
//   piPay()    - Pi.createPayment(...) with server-side approval and completion callbacks
import { config } from './config.js';

let session = { active: false, user: null, reason: 'disabled' };

export function isPiBrowser() {
    return /PiBrowser/i.test(navigator.userAgent || '');
}

export async function initPi() {
    if (!config.pi.enabled) {
        session = { active: false, user: null, reason: 'disabled' };
        return session;
    }
    // Stage 2: the SDK arrives as a script tag in index.html. Without it, stay inactive.
    if (typeof window.Pi === 'undefined') {
        session = { active: false, user: null, reason: 'sdk-missing' };
        return session;
    }
    session = { active: false, user: null, reason: 'not-implemented' };
    return session;
}

export function piSession() {
    return session;
}

export async function piSignIn() {
    return { ok: false, reason: 'not-implemented' };
}

export async function piPay() {
    return { ok: false, reason: 'not-implemented' };
}
