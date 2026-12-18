// Contract tests for the server: the /api/tutor shape, the limits, and the static
// allowlist that keeps server/.env out of reach.
//
//   node --test test/
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server', 'server.mjs');
const STUB_PORT = 8391;
const DEMO_PORT = 8392;
const LIVE_PORT = 8393;
const LIMIT_PORT = 8394;
const MODEL_PORT = 8395;
const GEMINI_PORT = 8396;
const IP_PORT = 8401;
const DEVICE_PORT = 8402;
const PROXY_PORT = 8403;
const NO_PROXY_PORT = 8404;
const CAP_PORT = 8405;
const COOLDOWN_PORT = 8406;
const DEFAULTS_PORT = 8407;

const children = [];
let stub;

function startServer(port, env) {
    const child = spawn(process.execPath, [SERVER], {
        env: Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1' }, env),
        stdio: ['ignore', 'ignore', 'pipe'],
    });
    child.stderr.on('data', () => {});
    children.push(child);
}

function waitForServer(port) {
    return new Promise((resolve, reject) => {
        const deadline = Date.now() + 10_000;
        const attempt = () => {
            fetch(`http://127.0.0.1:${port}/api/tutor`)
                .then(() => resolve())
                .catch(() => {
                    if (Date.now() > deadline) reject(new Error(`server on ${port} never answered`));
                    else setTimeout(attempt, 100);
                });
        };
        attempt();
    });
}

const post = (port, body, device, extraHeaders) => fetch(`http://127.0.0.1:${port}/api/tutor`, {
    method: 'POST',
    headers: Object.assign(
        { 'Content-Type': 'application/json', 'x-device-id': device || 'test-device' },
        extraHeaders || {},
    ),
    body: typeof body === 'string' ? body : JSON.stringify(body),
});

before(async () => {
    // A provider that answers like OpenAI does, so the proxy can be tested without a key.
    stub = http.createServer((request, response) => {
        let body = '';
        request.on('data', (chunk) => { body += chunk; });
        request.on('end', () => {
            const parsed = JSON.parse(body || '{}');
            if (parsed.model === 'cooldown-model') {
                stub.rateLimitedHits += 1;
                response.writeHead(429, { 'Content-Type': 'application/json' });
                response.end(JSON.stringify({ error: { message: 'quota exhausted' } }));
                return;
            }
            stub.lastModel = parsed.model;
            stub.lastAuth = request.headers.authorization;
            stub.lastUrl = request.url;
            const last = Array.isArray(parsed.messages) ? parsed.messages[parsed.messages.length - 1] : null;
            stub.lastImageCount = last && Array.isArray(last.content)
                ? last.content.filter((part) => part && part.type === 'image_url').length
                : 0;
            const system = parsed.messages && parsed.messages[0] ? parsed.messages[0].content : '';
            const content = /language code en\b/.test(system) ? 'An English answer.' : 'إجابة عربية.';
            response.writeHead(200, { 'Content-Type': 'application/json' });
            response.end(JSON.stringify({ choices: [{ message: { content } }] }));
        });
    });
    stub.rateLimitedHits = 0;
    await new Promise((resolve) => stub.listen(STUB_PORT, '127.0.0.1', resolve));

    startServer(DEMO_PORT, { AI_API_KEY: '', AI_MODEL: '', RATE_LIMIT: '500' });
    startServer(LIVE_PORT, {
        AI_PROVIDER: 'openai',
        AI_API_KEY: 'test-key',
        AI_MODEL: 'test-model',
        AI_BASE_URL: `http://127.0.0.1:${STUB_PORT}/v1`,
        RATE_LIMIT: '500',
        MAX_MESSAGE_CHARS: '100',
    });
    startServer(LIMIT_PORT, {
        AI_PROVIDER: 'openai',
        AI_API_KEY: 'test-key',
        AI_MODEL: 'test-model',
        AI_BASE_URL: `http://127.0.0.1:${STUB_PORT}/v1`,
        RATE_LIMIT: '2',
    });
    // Gemini through its OpenAI-compatible layer: the base URL ends in /openai.
    startServer(GEMINI_PORT, {
        AI_PROVIDER: 'gemini',
        AI_API_KEY: 'test-key',
        AI_MODEL: 'gemini-4-hydrogen',
        GEMINI_BASE_URL: `http://127.0.0.1:${STUB_PORT}/v1/openai`,
        RATE_LIMIT: '500',
    });
    // A host that has a key but no AI_MODEL: the model must come from the app.
    startServer(MODEL_PORT, {
        AI_PROVIDER: 'openai',
        AI_API_KEY: 'test-key',
        AI_MODEL: '',
        AI_BASE_URL: `http://127.0.0.1:${STUB_PORT}/v1`,
        RATE_LIMIT: '500',
    });
    const live = { AI_PROVIDER: 'openai', AI_API_KEY: 'test-key', AI_MODEL: 'test-model', AI_BASE_URL: `http://127.0.0.1:${STUB_PORT}/v1` };

    // One address, room for three devices: proves the address is counted on its own.
    startServer(IP_PORT, Object.assign({}, live, { RATE_LIMIT: '100', RATE_IP_LIMIT: '2' }));
    // Room for many requests from one address, one per device: proves the tighter
    // of the two limits is the one that governs.
    startServer(DEVICE_PORT, Object.assign({}, live, { RATE_LIMIT: '1', RATE_IP_LIMIT: '100' }));
    // A proxy we control sits in front, so the header is believed.
    startServer(PROXY_PORT, Object.assign({}, live, { TRUST_PROXY: '1', RATE_LIMIT: '100', RATE_IP_LIMIT: '1' }));
    // Same, with the header ignored.
    startServer(NO_PROXY_PORT, Object.assign({}, live, { RATE_LIMIT: '100', RATE_IP_LIMIT: '1' }));
    // Two questions a day for the whole server.
    startServer(CAP_PORT, Object.assign({}, live, { RATE_LIMIT: '100', RATE_IP_LIMIT: '100', DAILY_REQUEST_CAP: '2' }));
    // A provider that answers 429, with a short cooldown.
    startServer(COOLDOWN_PORT, {
        AI_PROVIDER: 'openai',
        AI_API_KEY: 'test-key',
        AI_MODEL: '',
        AI_BASE_URL: `http://127.0.0.1:${STUB_PORT}/v1`,
        RATE_LIMIT: '100',
        RATE_IP_LIMIT: '100',
        PROVIDER_COOLDOWN_SECONDS: '5',
    });
    // The defaults, as shipped.
    startServer(DEFAULTS_PORT, { AI_API_KEY: '', AI_MODEL: '', RATE_LIMIT: '', RATE_IP_LIMIT: '', DAILY_REQUEST_CAP: '', TRUST_PROXY: '' });

    await Promise.all([
        waitForServer(DEMO_PORT), waitForServer(LIVE_PORT), waitForServer(LIMIT_PORT),
        waitForServer(MODEL_PORT), waitForServer(GEMINI_PORT), waitForServer(IP_PORT),
        waitForServer(DEVICE_PORT), waitForServer(PROXY_PORT), waitForServer(NO_PROXY_PORT),
        waitForServer(CAP_PORT), waitForServer(COOLDOWN_PORT), waitForServer(DEFAULTS_PORT),
    ]);
});

after(() => {
    for (const child of children) child.kill();
    if (stub) stub.close();
});

const ok = { model: '', system: 'You are a tutor.', messages: [{ role: 'user', content: 'ما ناتج ٢ + ٢؟' }] };

test('the health check says whether a key is set', async () => {
    const live = await (await fetch(`http://127.0.0.1:${LIVE_PORT}/api/tutor`)).json();
    assert.equal(live.ok, true);
    assert.equal(live.configured, true);

    const demo = await (await fetch(`http://127.0.0.1:${DEMO_PORT}/api/tutor`)).json();
    assert.equal(demo.configured, false);
});

test('a valid request returns the provider text', async () => {
    const response = await post(LIVE_PORT, ok);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(typeof body.text, 'string');
    assert.ok(body.text.length > 0);
});

test('an unconfigured server answers not_configured, which the app treats as demo', async () => {
    const response = await post(DEMO_PORT, ok);
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.error.code, 'not_configured');
});

test('an oversized message is refused, never trimmed', async () => {
    const response = await post(LIVE_PORT, {
        model: '',
        system: 'You are a tutor.',
        messages: [{ role: 'user', content: 'س'.repeat(101) }],
    });
    assert.equal(response.status, 413);
    assert.equal((await response.json()).error.code, 'too_large');
});

test('a malformed body is a bad_request', async () => {
    const response = await post(LIVE_PORT, '{not json');
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, 'bad_request');
});

test('an image that is not a real data URL is a bad_request', async () => {
    const response = await post(LIVE_PORT, Object.assign({}, ok, { image: 'data:image/gif;base64,R0lGOD' }));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, 'bad_request');
});

test('the rate limit is per device and reports when to retry', async () => {
    const first = await post(LIMIT_PORT, ok, 'device-one');
    const second = await post(LIMIT_PORT, ok, 'device-one');
    const third = await post(LIMIT_PORT, ok, 'device-one');
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(third.status, 429);
    const body = await third.json();
    assert.equal(body.error.code, 'rate_limited');
    assert.ok(body.error.retryAfter > 0);

    // Another device has its own budget.
    const other = await post(LIMIT_PORT, ok, 'device-two');
    assert.equal(other.status, 200);
});

test('the app itself is served', async () => {
    const response = await fetch(`http://127.0.0.1:${LIVE_PORT}/`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/);
    assert.match(await response.text(), /<div id="app">/);
});

test('only public files are reachable, so the env file is never served', async () => {
    for (const path of ['/server/.env', '/server/.env.example', '/server/server.mjs', '/README.md', '/package.json', '/test/api.test.mjs']) {
        const response = await fetch(`http://127.0.0.1:${LIVE_PORT}${path}`);
        assert.equal(response.status, 404, `${path} should not be served`);
    }
    const js = await fetch(`http://127.0.0.1:${LIVE_PORT}/js/app.js`);
    assert.equal(js.status, 200);
    const font = await fetch(`http://127.0.0.1:${LIVE_PORT}/fonts/plex-400-arabic.woff2`);
    assert.equal(font.status, 200);
});

test('answers carry the hardening headers', async () => {
    const response = await fetch(`http://127.0.0.1:${LIVE_PORT}/`);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
});

test("the server's AI_MODEL wins over the model the app asks for", async () => {
    const response = await post(LIVE_PORT, Object.assign({}, ok, { model: 'some-other-model' }));
    assert.equal(response.status, 200);
    assert.equal(stub.lastModel, 'test-model');
});

test('without AI_MODEL the model the app asks for is used, and no model at all is not_configured', async () => {
    const health = await (await fetch(`http://127.0.0.1:${MODEL_PORT}/api/tutor`)).json();
    assert.equal(health.configured, true);
    assert.equal(health.model, null);

    const live = await post(MODEL_PORT, Object.assign({}, ok, { model: 'gemini-4-hydrogen' }));
    assert.equal(live.status, 200);
    assert.equal(stub.lastModel, 'gemini-4-hydrogen');

    const none = await post(MODEL_PORT, Object.assign({}, ok, { model: '' }));
    assert.equal(none.status, 503);
    assert.equal((await none.json()).error.code, 'not_configured');
});

test('gemini through the compatibility layer uses its own path and bearer key', async () => {
    const response = await post(GEMINI_PORT, Object.assign({}, ok, { model: 'ignored' }));
    assert.equal(response.status, 200);
    assert.equal(stub.lastUrl, '/v1/openai/chat/completions');
    assert.equal(stub.lastAuth, 'Bearer test-key');
    assert.equal(stub.lastModel, 'gemini-4-hydrogen');
});

test('the address is counted on its own, so a fresh device id does not reset the budget', async () => {
    const first = await post(IP_PORT, ok, 'device-a');
    const second = await post(IP_PORT, ok, 'device-b');
    const third = await post(IP_PORT, ok, 'device-c');
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(third.status, 429, 'the third device from one address is over the address limit');
    assert.equal((await third.json()).error.code, 'rate_limited');
});

test('the tighter of the two limits governs', async () => {
    const first = await post(DEVICE_PORT, ok, 'device-x');
    const second = await post(DEVICE_PORT, ok, 'device-x');
    assert.equal(first.status, 200);
    assert.equal(second.status, 429, 'the device limit of one governs before the address limit');
    const other = await post(DEVICE_PORT, ok, 'device-y');
    assert.equal(other.status, 200, 'the address still has room, so another device gets through');
});

test('X-Forwarded-For is ignored when TRUST_PROXY is off', async () => {
    const first = await post(NO_PROXY_PORT, ok, 'np-1', { 'x-forwarded-for': '203.0.113.7' });
    const second = await post(NO_PROXY_PORT, ok, 'np-2', { 'x-forwarded-for': '203.0.113.8' });
    assert.equal(first.status, 200);
    assert.equal(second.status, 429, 'a header the caller can write must not create a new bucket');
});

test('with TRUST_PROXY on, the first forwarded address is the client', async () => {
    const first = await post(PROXY_PORT, ok, 'pr-1', { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' });
    const second = await post(PROXY_PORT, ok, 'pr-2', { 'x-forwarded-for': '203.0.113.8, 10.0.0.1' });
    assert.equal(first.status, 200);
    assert.equal(second.status, 200, 'two forwarded clients have a budget each');
    const third = await post(PROXY_PORT, ok, 'pr-3', { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' });
    assert.equal(third.status, 429, 'the same forwarded client is counted again');
});

test('the daily cap answers with when it returns, and the app can fall back on it', async () => {
    const first = await post(CAP_PORT, ok, 'cap-1');
    const second = await post(CAP_PORT, ok, 'cap-2');
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    const third = await post(CAP_PORT, ok, 'cap-3');
    assert.equal(third.status, 429);
    const body = await third.json();
    assert.equal(body.error.code, 'daily_cap');
    assert.ok(body.error.retryAfter > 0);
    assert.ok(Date.parse(body.error.resetsAt) > Date.now(), 'the reset time is in the future');
});

test('a provider 429 stops the server calling the provider again for a while', async () => {
    const before = stub.rateLimitedHits;
    const first = await post(COOLDOWN_PORT, Object.assign({}, ok, { model: 'cooldown-model' }), 'cd-1');
    assert.equal(first.status, 429);
    assert.equal(stub.rateLimitedHits, before + 1);

    const second = await post(COOLDOWN_PORT, Object.assign({}, ok, { model: 'cooldown-model' }), 'cd-2');
    assert.equal(second.status, 429);
    assert.equal(stub.rateLimitedHits, before + 1, 'the provider must not be called during the cooldown');
    assert.ok((await second.json()).error.retryAfter > 0);
});

test('the shipped defaults stay under the free tier', async () => {
    const health = await (await fetch(`http://127.0.0.1:${DEFAULTS_PORT}/api/tutor`)).json();
    assert.ok(health.limits.device < 5, 'one device must not use the provider whole per-minute budget');
    assert.ok(health.limits.daily < 20, 'the day must stop before the provider stops answering');
    assert.ok(health.limits.address > health.limits.device, 'the address limit stays wider than the device limit');
    assert.equal(health.limits.trustProxy, false);
});

// ---- stage 3: a document is several images ------------------------------------

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('several page images travel in one request', async () => {
    const response = await post(LIVE_PORT, Object.assign({}, ok, { images: [PNG, PNG, PNG] }), 'doc-1');
    assert.equal(response.status, 200);
    assert.equal(stub.lastImageCount, 3, 'every page reaches the provider');
});

test('the single image field still works for a question', async () => {
    const response = await post(LIVE_PORT, Object.assign({}, ok, { image: PNG }), 'doc-2');
    assert.equal(response.status, 200);
    assert.equal(stub.lastImageCount, 1);
});

test('too many pages is refused rather than trimmed', async () => {
    const response = await post(LIVE_PORT, Object.assign({}, ok, { images: new Array(7).fill(PNG) }), 'doc-3');
    assert.equal(response.status, 413);
    assert.equal((await response.json()).error.code, 'too_large');
});

test('one bad page in the list refuses the whole document', async () => {
    const response = await post(LIVE_PORT, Object.assign({}, ok, { images: [PNG, 'data:image/gif;base64,R0lGOD'] }), 'doc-4');
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, 'bad_request');
});
