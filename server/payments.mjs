// Pi payments, server side: the two calls Pi requires, and the checks around them.
//
// A User-to-App payment has two phases the app's server must perform: it approves the
// payment before the student can submit it, and it completes it once the blockchain
// transaction exists. Both calls need the app's Server API Key, which lives only here,
// in the environment, and never in the app's files.
//
// Nothing is taken on trust from the browser: before approving and again before
// completing, the payment is read back from Pi and its amount, its metadata and its
// state are checked. A payment that does not match this app is refused, and a payment
// whose transaction Pi has not verified is never completed.
//
// Payments stay off, and every call answers "not configured", until PI_API_KEY is set.
import { config } from '../js/config.js';

// The metadata marker this app stamps on its payments and requires to see again. It
// comes from the app's own config, so the browser and the server cannot disagree.
export const PAYMENT_MARKER = config.payments.metadata;
// The default price is the app's, in js/config.js; PI_PAYMENT_AMOUNT overrides it.
const DEFAULT_AMOUNT = config.payments.amount;

export function createPayments(env) {
    const source = env || {};
    const KEY = String(source.PI_API_KEY || '').trim();
    // Point this at a stub in tests; in production it is Pi's own API.
    const BASE = String(source.PI_API_BASE || 'https://api.minepi.com/v2').replace(/\/+$/, '');
    const AMOUNT = Number(source.PI_PAYMENT_AMOUNT || DEFAULT_AMOUNT);
    const NETWORK = String(source.PI_NETWORK || 'testnet');
    const TIMEOUT_MS = Number(source.PI_TIMEOUT_SECONDS || 20) * 1000;
    // Payments are rare; this only stops a client from turning our endpoint into a
    // free amplifier for calls to Pi. Best effort, like every counter in a serverless
    // deployment: each instance keeps its own.
    const RATE_LIMIT = Number(source.PI_RATE_LIMIT || 10);
    const RATE_WINDOW_MS = 60_000;

    const enabled = Boolean(KEY) && Number.isFinite(AMOUNT) && AMOUNT > 0;

    const buckets = new Map();
    setInterval(() => {
        const now = Date.now();
        for (const [key, hits] of buckets) {
            const kept = hits.filter((time) => now - time < RATE_WINDOW_MS);
            if (kept.length) buckets.set(key, kept);
            else buckets.delete(key);
        }
    }, 60_000).unref();

    function rateCheck(address) {
        const now = Date.now();
        const hits = (buckets.get(address) || []).filter((time) => now - time < RATE_WINDOW_MS);
        if (hits.length >= RATE_LIMIT) {
            buckets.set(address, hits);
            const retryAfter = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - hits[0])) / 1000));
            return { ok: false, retryAfter };
        }
        hits.push(now);
        buckets.set(address, hits);
        return { ok: true };
    }

    function json(status, body, extraHeaders) {
        return { status, body, headers: extraHeaders || {} };
    }

    function fail(status, code, message, retryAfter) {
        return json(
            status,
            { error: { code, message, retryAfter: retryAfter || null } },
            retryAfter ? { 'Retry-After': String(retryAfter) } : undefined,
        );
    }

    // Every message the app can get back, in one place.
    const REFUSALS = {
        not_found: [404, 'The payment was not found on Pi.'],
        amount_mismatch: [409, "The payment amount is not this app's price."],
        metadata_mismatch: [409, 'The payment does not belong to this app.'],
        cancelled: [409, 'The payment was cancelled.'],
        not_verified: [409, 'Pi has not verified the blockchain transaction yet.'],
        provider_error: [502, 'Pi did not answer as expected.'],
    };

    function refusal(code) {
        const entry = REFUSALS[code] || REFUSALS.provider_error;
        return fail(entry[0], code, entry[1]);
    }

    // One call to Pi. The key is attached here and nowhere else, and it is never put
    // in a reply or a log line.
    async function call(path, method, body) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
        try {
            const response = await fetch(`${BASE}${path}`, {
                method,
                headers: Object.assign(
                    { Authorization: `Key ${KEY}` },
                    body ? { 'Content-Type': 'application/json' } : {},
                ),
                body: body ? JSON.stringify(body) : undefined,
                signal: controller.signal,
            });
            const data = await response.json().catch(() => null);
            return { ok: response.ok, status: response.status, data };
        } catch (error) {
            return { ok: false, status: 0, data: null, detail: error && error.name === 'AbortError' ? 'timeout' : 'network' };
        } finally {
            clearTimeout(timer);
        }
    }

    function sameAmount(value) {
        const number = Number(value);
        return Number.isFinite(number) && Math.abs(number - AMOUNT) < 1e-9;
    }

    function markerOk(dto) {
        const metadata = dto && dto.metadata;
        if (!metadata || typeof metadata !== 'object') return false;
        return metadata.app === PAYMENT_MARKER.app && metadata.kind === PAYMENT_MARKER.kind;
    }

    // Read the payment back from Pi and check it. The same checks run before approving
    // and before completing, because the two phases are two separate requests from the
    // browser and either one could be forged.
    async function inspect(paymentId) {
        const result = await call(`/payments/${encodeURIComponent(paymentId)}`, 'GET');
        if (!result.ok) {
            console.error(`[pi] reading payment failed: ${result.detail || result.status}`);
            return { code: result.status === 404 ? 'not_found' : 'provider_error' };
        }
        const dto = result.data || {};
        if (!sameAmount(dto.amount)) return { code: 'amount_mismatch' };
        if (!markerOk(dto)) return { code: 'metadata_mismatch' };
        const status = dto.status || {};
        if (status.cancelled || status.user_cancelled) return { code: 'cancelled' };
        return { dto, status };
    }

    async function approve(paymentId) {
        const seen = await inspect(paymentId);
        if (seen.code) return seen;
        // A second approval of the same payment is harmless and Pi answers it the same
        // way; asking again when Pi already recorded it keeps a retry from failing.
        if (seen.status.developer_approved) return { dto: seen.dto };
        const result = await call(`/payments/${encodeURIComponent(paymentId)}/approve`, 'POST');
        if (!result.ok) {
            console.error(`[pi] approve failed: ${result.detail || result.status}`);
            return { code: result.status === 404 ? 'not_found' : 'provider_error' };
        }
        return { dto: result.data || seen.dto };
    }

    async function complete(paymentId, txid) {
        const seen = await inspect(paymentId);
        if (seen.code) return seen;
        const transaction = seen.dto.transaction || null;
        // The browser hands us a txid; it is only worth anything if it is the one Pi
        // recorded for this payment and Pi has verified it.
        if (!transaction || !transaction.verified || String(transaction.txid) !== txid) {
            return { code: 'not_verified' };
        }
        if (seen.status.developer_completed) return { dto: seen.dto };
        const result = await call(`/payments/${encodeURIComponent(paymentId)}/complete`, 'POST', { txid });
        if (!result.ok) {
            console.error(`[pi] complete failed: ${result.detail || result.status}`);
            return { code: result.status === 404 ? 'not_found' : 'provider_error' };
        }
        return { dto: result.data || seen.dto };
    }

    // request: { headers, remoteAddress, bodyText }
    async function post(request) {
        const address = String((request && request.remoteAddress) || 'unknown');
        const limit = rateCheck(address);
        if (!limit.ok) return fail(429, 'rate_limited', 'Too many payment attempts. Wait a minute.', limit.retryAfter);
        if (!enabled) return fail(503, 'not_configured', 'Payments are not set up on this server.');

        let body;
        try {
            body = JSON.parse((request && request.bodyText) || '');
        } catch {
            return fail(400, 'bad_request', 'The request body is not valid JSON.');
        }
        if (!body || typeof body !== 'object') return fail(400, 'bad_request', 'The request is not valid.');

        const action = body.action === 'approve' ? 'approve' : body.action === 'complete' ? 'complete' : '';
        if (!action) return fail(400, 'bad_request', 'Unknown payment action.');
        const paymentId = String(body.paymentId || '');
        if (!/^[A-Za-z0-9_-]{8,64}$/.test(paymentId)) return fail(400, 'bad_request', 'The payment id is not valid.');

        let result;
        if (action === 'approve') {
            result = await approve(paymentId);
        } else {
            const txid = String(body.txid || '');
            if (!/^[0-9a-fA-F]{16,80}$/.test(txid)) return fail(400, 'bad_request', 'The transaction id is not valid.');
            result = await complete(paymentId, txid);
        }
        if (result.code) return refusal(result.code);
        return json(200, { ok: true, action, paymentId, amount: AMOUNT, network: NETWORK });
    }

    // What the app asks for before it shows a pay button.
    function health() {
        return { enabled, amount: AMOUNT, network: NETWORK };
    }

    return {
        post,
        health,
        enabled,
        amount: AMOUNT,
        describe: { enabled, amount: AMOUNT, network: NETWORK, base: BASE },
    };
}
