// Pi payments, server side: the two calls Pi requires, and the checks that guard them.
//
// A stub Pi API stands in for api.minepi.com, so every case is a payment this server
// either approves and completes, or refuses. Nothing here talks to Pi.
//
//   node --test test/payments.test.mjs
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

import { createPayments, PAYMENT_MARKER } from '../server/payments.mjs';
import { config } from '../js/config.js';

const PORT = 8431;
const KEY = 'pi-test-key-not-real';
const TXID = 'a'.repeat(64);
const PAYMENT_ID = 'payId12345678';

let calls = [];
let handler = () => ({ status: 200, body: {} });
const stub = http.createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
        const url = new URL(request.url, 'http://localhost');
        calls.push({
            method: request.method,
            path: url.pathname,
            auth: request.headers.authorization || '',
            body: body ? JSON.parse(body) : null,
        });
        const answer = handler(url.pathname, request.method);
        response.writeHead(answer.status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(answer.body || {}));
    });
});

before(async () => {
    await new Promise((resolve) => stub.listen(PORT, '127.0.0.1', resolve));
});

after(() => {
    stub.close();
});

function configured(extra) {
    return createPayments(Object.assign({
        PI_API_KEY: KEY,
        PI_API_BASE: `http://127.0.0.1:${PORT}/v2`,
        PI_TIMEOUT_SECONDS: '5',
        PI_RATE_LIMIT: '50',
    }, extra || {}));
}

function paymentDto(overrides) {
    return Object.assign({
        identifier: PAYMENT_ID,
        user_uid: 'uid',
        amount: config.payments.amount,
        memo: 'support',
        metadata: { app: PAYMENT_MARKER.app, kind: PAYMENT_MARKER.kind },
        direction: 'user_to_app',
        network: 'Pi Testnet',
        status: {
            developer_approved: false,
            transaction_verified: true,
            developer_completed: false,
            cancelled: false,
            user_cancelled: false,
        },
        transaction: { txid: TXID, verified: true },
    }, overrides || {});
}

// The stub answers every payment read with this dto, and every approve/complete with 200.
function serving(dto) {
    calls = [];
    handler = (pathname) => {
        if (/\/approve$/.test(pathname) || /\/complete$/.test(pathname)) return { status: 200, body: dto };
        return { status: 200, body: dto };
    };
}

async function post(payments, body, address) {
    return payments.post({
        headers: {},
        remoteAddress: address || '127.0.0.1',
        bodyText: typeof body === 'string' ? body : JSON.stringify(body),
    });
}

const approveBody = { action: 'approve', paymentId: PAYMENT_ID };
const completeBody = { action: 'complete', paymentId: PAYMENT_ID, txid: TXID };

test('payments are off, and say so, until the key is set', async () => {
    const off = createPayments({});
    assert.equal(off.health().enabled, false);
    assert.equal(off.health().amount, config.payments.amount);
    const result = await post(off, approveBody);
    assert.equal(result.status, 503);
    assert.equal(result.body.error.code, 'not_configured');
    // A key with a nonsense price is not a working setup either.
    assert.equal(createPayments({ PI_API_KEY: KEY, PI_PAYMENT_AMOUNT: '0' }).health().enabled, false);
});

test('a matching payment is approved with the key, and the key never leaves', async () => {
    const payments = configured();
    serving(paymentDto());
    const result = await post(payments, approveBody);
    assert.equal(result.status, 200);
    assert.equal(result.body.ok, true);
    assert.equal(result.body.amount, config.payments.amount);

    // It reads the payment first, then approves it, and both calls carry the key.
    assert.deepEqual(calls.map((call) => `${call.method} ${call.path}`), [
        `GET /v2/payments/${PAYMENT_ID}`,
        `POST /v2/payments/${PAYMENT_ID}/approve`,
    ]);
    for (const call of calls) assert.equal(call.auth, `Key ${KEY}`);
    assert.ok(!JSON.stringify(result.body).includes(KEY), 'the key reached the reply');
});

test('a payment for another amount, another app or a cancelled one is refused', async () => {
    const payments = configured();

    serving(paymentDto({ amount: config.payments.amount * 100 }));
    let result = await post(payments, approveBody);
    assert.equal(result.status, 409);
    assert.equal(result.body.error.code, 'amount_mismatch');

    serving(paymentDto({ metadata: { app: 'something-else', kind: 'support' } }));
    result = await post(payments, approveBody);
    assert.equal(result.body.error.code, 'metadata_mismatch');

    serving(paymentDto({ metadata: null }));
    result = await post(payments, approveBody);
    assert.equal(result.body.error.code, 'metadata_mismatch');

    serving(paymentDto({ status: Object.assign(paymentDto().status, { cancelled: true }) }));
    result = await post(payments, approveBody);
    assert.equal(result.body.error.code, 'cancelled');

    // Not one of those four reached /approve.
    assert.equal(calls.filter((call) => /\/approve$/.test(call.path)).length, 0);
});

test('a payment Pi does not know is not found, and a silent Pi is a server error', async () => {
    const payments = configured();

    calls = [];
    handler = () => ({ status: 404, body: { message: 'not found' } });
    let result = await post(payments, approveBody);
    assert.equal(result.status, 404);
    assert.equal(result.body.error.code, 'not_found');

    calls = [];
    handler = () => ({ status: 500, body: { message: 'boom' } });
    result = await post(payments, approveBody);
    assert.equal(result.status, 502);
    assert.equal(result.body.error.code, 'provider_error');
});

test('completion needs the transaction Pi recorded and verified', async () => {
    const payments = configured();

    // The browser claims a txid Pi never recorded for this payment.
    serving(paymentDto());
    let result = await post(payments, { action: 'complete', paymentId: PAYMENT_ID, txid: 'b'.repeat(64) });
    assert.equal(result.status, 409);
    assert.equal(result.body.error.code, 'not_verified');

    // Pi has the transaction but has not verified it.
    serving(paymentDto({ transaction: { txid: TXID, verified: false } }));
    result = await post(payments, completeBody);
    assert.equal(result.body.error.code, 'not_verified');

    // No transaction at all.
    serving(paymentDto({ transaction: null }));
    result = await post(payments, completeBody);
    assert.equal(result.body.error.code, 'not_verified');

    assert.equal(calls.filter((call) => /\/complete$/.test(call.path)).length, 0);

    // The real one goes through, and the txid is what we send to Pi.
    serving(paymentDto());
    result = await post(payments, completeBody);
    assert.equal(result.status, 200);
    assert.equal(result.body.ok, true);
    const complete = calls.find((call) => /\/complete$/.test(call.path));
    assert.deepEqual(complete.body, { txid: TXID });
    assert.equal(complete.auth, `Key ${KEY}`);
});

test('bad requests are refused before Pi is called', async () => {
    const payments = configured();
    calls = [];
    handler = () => ({ status: 200, body: paymentDto() });

    for (const body of ['{not json', {}, { action: 'refund', paymentId: PAYMENT_ID }, { action: 'approve', paymentId: 'short' }]) {
        const result = await post(payments, body);
        assert.equal(result.status, 400, `expected 400 for ${JSON.stringify(body).slice(0, 30)}`);
        assert.equal(result.body.error.code, 'bad_request');
    }
    // A completion without a usable transaction id never reaches Pi either.
    const result = await post(payments, { action: 'complete', paymentId: PAYMENT_ID, txid: 'zz' });
    assert.equal(result.status, 400);
    assert.equal(calls.length, 0);
});

test('one caller cannot hammer the endpoint', async () => {
    const payments = configured({ PI_RATE_LIMIT: '2' });
    serving(paymentDto());
    assert.equal((await post(payments, approveBody, '10.0.0.9')).status, 200);
    assert.equal((await post(payments, approveBody, '10.0.0.9')).status, 200);
    const third = await post(payments, approveBody, '10.0.0.9');
    assert.equal(third.status, 429);
    assert.equal(third.body.error.code, 'rate_limited');
    assert.ok(third.body.error.retryAfter > 0);
    // Another address is unaffected.
    assert.equal((await post(payments, approveBody, '10.0.0.10')).status, 200);
});

test('the amount on screen and the amount checked are one number', () => {
    // The server's default comes from the app's own config file, so the two cannot drift.
    assert.equal(configured().health().amount, config.payments.amount);
    // An operator can change it, and the app is told the new number.
    assert.equal(configured({ PI_PAYMENT_AMOUNT: '0.5' }).health().amount, 0.5);
    assert.deepEqual(PAYMENT_MARKER, config.payments.metadata);
});
