// The payment flow as the app runs it, with a fake Pi SDK and a fake server.
//
// The rule these tests protect: the app never reports a payment that the server did not
// complete, and outside Pi Browser it never starts one at all.
//
//   node --test test/pay.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
};
globalThis.window = {};
const setBrowser = (isPi) => {
    Object.defineProperty(globalThis, 'navigator', {
        value: { userAgent: isPi ? 'Mozilla/5.0 (iPhone) AppleWebKit PiBrowser/2.0' : 'Mozilla/5.0 (Linux) Chrome/120' },
        configurable: true,
        writable: true,
    });
};
setBrowser(true);

// The server's answers, and everything the app sent it.
let serverInfo = { enabled: true, amount: 0.1, network: 'testnet' };
let approveAnswer = { ok: true };
let completeAnswer = { ok: true };
let requests = [];

function answer(body, status) {
    return { ok: status < 400, status, json: async () => body };
}

const realFetch = async (url, options) => {
    const method = (options && options.method) || 'GET';
    const body = options && options.body ? JSON.parse(options.body) : null;
    requests.push({ method, url: String(url), body });
    if (method === 'GET') return answer(serverInfo, 200);
    if (body && body.action === 'approve') {
        return approveAnswer.ok ? answer({ ok: true }, 200) : answer({ error: { code: approveAnswer.code } }, 409);
    }
    return completeAnswer.ok ? answer({ ok: true }, 200) : answer({ error: { code: completeAnswer.code } }, 409);
};
globalThis.fetch = realFetch;

// A fake Pi SDK that records the payment and lets the test drive its callbacks.
let created = [];
globalThis.window.Pi = {
    init: () => {},
    createPayment: (data, callbacks) => {
        created.push({ data, callbacks });
    },
};

const pay = await import('../js/payments.js');
const { config } = await import('../js/config.js');

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function reset() {
    serverInfo = { enabled: true, amount: 0.1, network: 'testnet' };
    approveAnswer = { ok: true };
    completeAnswer = { ok: true };
    requests = [];
    created = [];
    globalThis.fetch = realFetch;
    setBrowser(true);
}

test('the payment carries the amount the server will check, and the app marker', async () => {
    reset();
    serverInfo = { enabled: true, amount: 0.25, network: 'testnet' };
    await pay.checkPayments(true);
    assert.equal(pay.paymentsInfo().amount, 0.25, "the server's amount wins over the app's default");

    const running = pay.payWithPi({ memo: 'Support for the mesk tutor' });
    assert.equal(created.length, 1);
    assert.equal(created[0].data.amount, 0.25);
    assert.equal(created[0].data.memo, 'Support for the mesk tutor');
    assert.equal(created[0].data.metadata.app, config.payments.metadata.app);
    assert.equal(created[0].data.metadata.kind, config.payments.metadata.kind);

    created[0].callbacks.onCancel('payId1');
    assert.equal((await running).state, 'cancelled');
});

test('a payment counts only after the server completes it', async () => {
    reset();
    await pay.checkPayments(true);
    const running = pay.payWithPi({ memo: 'm' });

    created[0].callbacks.onReadyForServerApproval('payId1');
    await settle();
    // One read of the settings, then the approval.
    let posted = requests.filter((request) => request.method === 'POST');
    assert.equal(posted.length, 1);
    assert.deepEqual(posted[0].body, { action: 'approve', paymentId: 'payId1' });

    created[0].callbacks.onReadyForServerCompletion('payId1', 'a'.repeat(64));
    await settle();
    const result = await running;
    assert.equal(result.state, 'paid');
    posted = requests.filter((request) => request.method === 'POST');
    assert.equal(posted.length, 2);
    assert.deepEqual(posted[1].body, { action: 'complete', paymentId: 'payId1', txid: 'a'.repeat(64) });
});

test('a refused approval is a failure, and nothing is completed', async () => {
    reset();
    approveAnswer = { ok: false, code: 'amount_mismatch' };
    await pay.checkPayments(true);
    const running = pay.payWithPi({ memo: 'm' });

    created[0].callbacks.onReadyForServerApproval('payId1');
    await settle();
    const result = await running;
    assert.equal(result.state, 'failed');
    assert.equal(result.reason, 'amount_mismatch');

    // Even if Pi goes on to say the transaction exists, this payment is not completed.
    created[0].callbacks.onReadyForServerCompletion('payId1', 'b'.repeat(64));
    await settle();
    assert.equal(requests.filter((request) => request.body && request.body.action === 'complete').length, 0);
});

test('a server that cannot complete the payment is not a success', async () => {
    reset();
    completeAnswer = { ok: false, code: 'not_verified' };
    await pay.checkPayments(true);
    const running = pay.payWithPi({ memo: 'm' });
    created[0].callbacks.onReadyForServerCompletion('payId1', 'c'.repeat(64));
    await settle();
    const result = await running;
    assert.equal(result.state, 'failed');
    assert.equal(result.reason, 'not_verified');
});

test('a cancelled payment or an SDK error is reported as it is', async () => {
    reset();
    await pay.checkPayments(true);
    let running = pay.payWithPi({ memo: 'm' });
    created[0].callbacks.onCancel('payId1');
    assert.equal((await running).state, 'cancelled');

    reset();
    await pay.checkPayments(true);
    running = pay.payWithPi({ memo: 'm' });
    created[0].callbacks.onError(new Error('not enough Pi'));
    assert.equal((await running).state, 'failed');
});

test('outside Pi Browser nothing is created and the screen is told why', async () => {
    reset();
    setBrowser(false);
    await pay.checkPayments(true);
    const result = await pay.payWithPi({ memo: 'm' });
    assert.equal(result.state, 'unavailable');
    assert.equal(result.reason, 'not-pi-browser');
    assert.equal(created.length, 0);
});

test('a server without the key turns the payment off', async () => {
    reset();
    serverInfo = { enabled: false, amount: 0.1, network: 'testnet' };
    await pay.checkPayments(true);
    assert.equal(pay.paymentsInfo().enabled, false);
    const result = await pay.payWithPi({ memo: 'm' });
    assert.equal(result.state, 'unavailable');
    assert.equal(result.reason, 'not-configured');
    assert.equal(created.length, 0);
});

test('a server that cannot be reached turns the payment off too', async () => {
    reset();
    globalThis.fetch = async () => {
        throw new Error('offline');
    };
    await pay.checkPayments(true);
    assert.equal(pay.paymentsInfo().enabled, false);
    const result = await pay.payWithPi({ memo: 'm' });
    assert.equal(result.state, 'unavailable');
    assert.equal(created.length, 0);
});

test('a payment Pi left unfinished earlier is completed, not ignored', async () => {
    reset();
    const result = await pay.completeUnfinished({ identifier: 'payId1', transaction: { txid: 'd'.repeat(64) } });
    assert.equal(result.ok, true);
    assert.deepEqual(requests[0].body, { action: 'complete', paymentId: 'payId1', txid: 'd'.repeat(64) });

    // Without a transaction there is nothing to complete, and nothing is sent.
    requests = [];
    assert.equal((await pay.completeUnfinished({ identifier: 'payId1', transaction: null })).ok, false);
    assert.equal(requests.length, 0);
});
