// The one place Pi Network is touched for sign-in.
//
// Sign-in and the SDK itself: the payment flow lives in js/payments.js, and this file
// only asks for the scopes it needs and hands Pi's "unfinished payment" callback over
// to it. There is no wallet access and no token kept. The SDK is loaded from Pi's own
// host, and only inside Pi Browser, so a normal browser never fetches it. Everything
// here fails soft: if the SDK is missing, the user declines, or Pi is not there, the
// app keeps working and the settings screen says what happened.
import { config } from './config.js';
import { completeUnfinished } from './payments.js';

// state: idle | working | active | unavailable | failed | declined
let session = { state: 'idle', user: null, reason: '' };
let sdkPromise = null;

export function isPiBrowser() {
    return /PiBrowser/i.test(navigator.userAgent || '');
}

export function piSession() {
    return session;
}

function set(state, user, reason) {
    session = { state, user: user || null, reason: reason || '' };
    return session;
}

function sdk() {
    return typeof window !== 'undefined' ? window.Pi : undefined;
}

// Only what is needed to show the signed-in state survives a reload: the username.
// No access token is kept, because nothing on the server verifies one.
function readStored() {
    try {
        const raw = localStorage.getItem(config.pi.storageKey);
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed && typeof parsed.username === 'string' && parsed.username ? { username: parsed.username } : null;
    } catch {
        return null;
    }
}

function writeStored(user) {
    try {
        localStorage.setItem(config.pi.storageKey, JSON.stringify({ username: user.username }));
    } catch {
        // Storage can be blocked; the session still works for this visit.
    }
}

function clearStored() {
    try {
        localStorage.removeItem(config.pi.storageKey);
    } catch {
        // Nothing to do.
    }
}

function loadSdk() {
    if (sdk()) return Promise.resolve(true);
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = config.pi.sdkUrl;
        script.async = true;
        script.onload = () => resolve(Boolean(sdk()));
        script.onerror = () => resolve(false);
        document.head.append(script);
    });
    return sdkPromise;
}

export async function initPi() {
    if (!config.pi.enabled) return set('unavailable', null, 'disabled');
    if (!isPiBrowser()) return set('unavailable', null, 'not-pi-browser');

    const stored = readStored();
    const loaded = await loadSdk();
    if (!loaded) return set('unavailable', stored, 'sdk-missing');

    try {
        sdk().init({ version: config.pi.version, sandbox: config.pi.sandbox });
    } catch {
        return set('unavailable', stored, 'init-failed');
    }

    // A username from an earlier visit is shown straight away; Pi is only asked to
    // authenticate when the student taps the button.
    return stored ? set('active', stored, 'restored') : set('idle', null, '');
}

export async function piSignIn() {
    if (!isPiBrowser()) return { ok: false, reason: 'not-pi-browser' };
    const loaded = await loadSdk();
    if (!loaded) return { ok: false, reason: 'sdk-missing' };

    set('working', null, '');
    try {
        // 'payments' is what the support payment needs; the callback is Pi telling us
        // about a payment from an earlier visit that was never completed. Completing it
        // is the developer's job, and it is also what lets a new payment start at all.
        const auth = await sdk().authenticate(['username', 'payments'], (payment) => {
            completeUnfinished(payment);
        });
        const username = auth && auth.user && typeof auth.user.username === 'string' ? auth.user.username : '';
        if (!username) throw new Error('no username');
        const user = { username };
        writeStored(user);
        set('active', user, '');
        return { ok: true, user };
    } catch (error) {
        const message = String((error && error.message) || error || '');
        const declined = /cancel|denied|closed|reject/i.test(message);
        set(declined ? 'declined' : 'failed', null, '');
        return { ok: false, reason: declined ? 'declined' : 'failed' };
    }
}

export function piSignOut() {
    clearStored();
    return set('idle', null, '');
}
