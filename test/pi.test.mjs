// The Pi seam, without a browser and without Pi: a fake SDK shows what the app does when
// the student signs in, declines, or is not in Pi Browser at all.
//
//   node --test test/pi.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
};
globalThis.window = {};
Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit PiBrowser/2.0' },
    configurable: true,
    writable: true,
});

const pi = await import('../js/pi.js');

function fakeSdk(behaviour) {
    const calls = { init: [], authenticate: [], callbacks: [] };
    globalThis.window.Pi = {
        init: (options) => calls.init.push(options),
        authenticate: (scopes, onIncomplete) => {
            calls.authenticate.push(scopes);
            calls.callbacks.push(onIncomplete);
            return behaviour(scopes, onIncomplete);
        },
    };
    return calls;
}

test('outside Pi Browser the app says so and stays usable', async () => {
    Object.defineProperty(globalThis, 'navigator', {
        value: { userAgent: 'Mozilla/5.0 (Linux; Android) Chrome/120' },
        configurable: true,
        writable: true,
    });
    const session = await pi.initPi();
    assert.equal(session.state, 'unavailable');
    assert.equal(session.reason, 'not-pi-browser');
    const result = await pi.piSignIn();
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'not-pi-browser');
    assert.equal(pi.isPiBrowser(), false);
});

test('inside Pi Browser, sign-in asks for the username and payments and keeps it', async () => {
    Object.defineProperty(globalThis, 'navigator', {
        value: { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit PiBrowser/2.0' },
        configurable: true,
        writable: true,
    });
    const calls = fakeSdk(async () => ({ user: { username: 'ahmed_pi' }, accessToken: 'token' }));

    const ready = await pi.initPi();
    assert.equal(ready.state, 'idle');
    assert.equal(calls.init.length, 1);
    assert.equal(calls.init[0].sandbox, true, 'the Testnet build runs in the sandbox');

    const result = await pi.piSignIn();
    assert.equal(result.ok, true);
    assert.equal(result.user.username, 'ahmed_pi');
    // 'payments' is what the optional support payment needs, and the callback Pi uses
    // for a payment left unfinished earlier has to be wired.
    assert.deepEqual(calls.authenticate[0], ['username', 'payments']);
    assert.equal(typeof calls.callbacks[0], 'function', 'the unfinished-payment callback is missing');
    assert.equal(pi.piSession().state, 'active');

    // A later visit shows the same state without asking Pi again.
    const again = await pi.initPi();
    assert.equal(again.state, 'active');
    assert.equal(again.reason, 'restored');
    assert.equal(again.user.username, 'ahmed_pi');
});

test('a declined sign-in changes nothing and says so', async () => {
    fakeSdk(async () => {
        throw new Error('User cancelled the authentication');
    });
    await pi.initPi();
    const result = await pi.piSignIn();
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'declined');
    assert.equal(pi.piSession().state, 'declined');
});

test('a failing SDK is a failure, not a decline', async () => {
    fakeSdk(async () => {
        throw new Error('network down');
    });
    await pi.initPi();
    const result = await pi.piSignIn();
    assert.equal(result.reason, 'failed');
});

test('signing out clears the stored username', async () => {
    fakeSdk(async () => ({ user: { username: 'ahmed_pi' } }));
    await pi.initPi();
    await pi.piSignIn();
    pi.piSignOut();
    assert.equal(pi.piSession().state, 'idle');
    assert.equal(store.size, 0);
});

test('a missing SDK leaves the app working', async () => {
    delete globalThis.window.Pi;
    // No document to load the script from in Node, so the loader fails cleanly.
    // A script tag that fails to load: the loader must give up rather than hang.
    globalThis.document = {
        createElement: () => ({ set src(value) {}, set async(value) {}, onload: null, onerror: null }),
        head: {
            append: (script) => {
                if (script.onerror) script.onerror();
            },
        },
    };
    const session = await pi.initPi();
    assert.equal(session.state, 'unavailable');
    assert.ok(['sdk-missing', 'restored', 'not-pi-browser'].includes(session.reason));
});
