// Deployment checks: the Vercel function, the Netlify function and the plain Node
// server must answer the same request the same way, because they share one handler.
//
//   node --test test/deploy.test.mjs
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUB_PORT = 8412;
const NODE_PORT = 8413;

const stub = http.createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ choices: [{ message: { content: 'إجابة من المزوّد.' } }] }));
    });
});

const env = {
    AI_PROVIDER: 'openai',
    AI_API_KEY: 'test-key',
    AI_MODEL: 'test-model',
    AI_BASE_URL: `http://127.0.0.1:${STUB_PORT}/v1`,
    RATE_LIMIT: '500',
    RATE_IP_LIMIT: '500',
    DAILY_REQUEST_CAP: '500',
    MAX_MESSAGE_CHARS: '100',
};

let child;
let vercel;
let netlify;

before(async () => {
    await new Promise((resolve) => stub.listen(STUB_PORT, '127.0.0.1', resolve));
    child = spawn(process.execPath, [path.join(ROOT, 'server', 'server.mjs')], {
        env: Object.assign({}, process.env, env, { PORT: String(NODE_PORT), HOST: '127.0.0.1' }),
        stdio: ['ignore', 'ignore', 'pipe'],
    });
    child.stderr.on('data', () => {});
    await new Promise((resolve, reject) => {
        const deadline = Date.now() + 10_000;
        const attempt = () => {
            fetch(`http://127.0.0.1:${NODE_PORT}/api/tutor`)
                .then(() => resolve())
                .catch(() => (Date.now() > deadline ? reject(new Error('node server never answered')) : setTimeout(attempt, 100)));
        };
        attempt();
    });

    // The entry points read the environment when they are created, so it is set first.
    Object.assign(process.env, env);
    vercel = (await import(path.join(ROOT, 'api', 'tutor.mjs'))).default;
    netlify = (await import(path.join(ROOT, 'netlify', 'functions', 'tutor.mjs'))).default;
});

after(() => {
    if (child) child.kill();
    stub.close();
});

// A Vercel-style request/response pair, recording what the handler wrote.
function callVercel(body, method = 'POST', pathname = '/api/tutor') {
    const record = { status: 0, headers: {}, body: '' };
    const response = {
        writeHead(status, headers) {
            record.status = status;
            Object.assign(record.headers, headers || {});
            return this;
        },
        end(payload) {
            record.body = payload || '';
        },
    };
    const request = {
        method,
        url: pathname,
        headers: { 'x-device-id': 'deploy-test', 'content-type': 'application/json' },
        socket: { remoteAddress: '127.0.0.1' },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.parse(JSON.stringify(body)),
    };
    return vercel(request, response).then(() => record);
}

function callNetlify(body, method = 'POST', pathname = '/api/tutor') {
    const request = new Request(`https://mesk.pi${pathname}`, {
        method,
        headers: { 'content-type': 'application/json', 'x-device-id': 'deploy-test' },
        body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
    });
    return netlify(request, { ip: '127.0.0.1' }).then(async (response) => ({
        status: response.status,
        headers: Object.fromEntries(response.headers.entries()),
        body: await response.text(),
    }));
}

async function callNode(body) {
    const response = await fetch(`http://127.0.0.1:${NODE_PORT}/api/tutor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-device-id': 'deploy-test' },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    return { status: response.status, body: await response.text() };
}

const ok = { model: '', system: 'You are a tutor.', messages: [{ role: 'user', content: 'ما ناتج ٢ + ٢؟' }] };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('every entry point answers a valid question the same way', async () => {
    const [a, b, c] = await Promise.all([callNode(ok), callVercel(ok), callNetlify(ok)]);
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.equal(c.status, 200);
    assert.equal(JSON.parse(b.body).text, JSON.parse(a.body).text);
    assert.equal(JSON.parse(c.body).text, JSON.parse(a.body).text);
    for (const headers of [b.headers, c.headers]) {
        // Header names arrive in different cases from the two platforms.
        const get = (name) => headers[name] || headers[name.toLowerCase()] || '';
        assert.match(get('Content-Security-Policy'), /default-src 'self'/);
        assert.equal(get('X-Content-Type-Options'), 'nosniff');
    }
});

test('the limits are the same on every entry point', async () => {
    const cases = [
        { model: '', system: 'You are a tutor.', messages: [{ role: 'user', content: 'س'.repeat(101) }] },
        '{not json',
        { model: '', system: 'You are a tutor.', messages: [{ role: 'user', content: 'q' }], image: 'data:image/gif;base64,R0lGOD' },
        { model: '', system: 'You are a tutor.', messages: [{ role: 'user', content: 'q' }], images: new Array(7).fill(PNG) },
    ];
    for (const body of cases) {
        const [a, b, c] = await Promise.all([callNode(body), callVercel(body), callNetlify(body)]);
        assert.equal(b.status, a.status, `vercel disagrees with the node server on ${JSON.stringify(body).slice(0, 40)}`);
        assert.equal(c.status, a.status, `netlify disagrees with the node server on ${JSON.stringify(body).slice(0, 40)}`);
        assert.deepEqual(JSON.parse(b.body), JSON.parse(a.body));
        assert.deepEqual(JSON.parse(c.body), JSON.parse(a.body));
    }
});

test('the health check is the same on every entry point', async () => {
    const a = await (await fetch(`http://127.0.0.1:${NODE_PORT}/api/tutor`)).json();
    const b = JSON.parse((await callVercel(undefined, 'GET')).body);
    const c = JSON.parse((await callNetlify(undefined, 'GET')).body);
    assert.equal(b.configured, a.configured);
    assert.equal(c.provider, a.provider);
    assert.deepEqual(c.limits, a.limits);
});

test('the payment endpoint answers the same way on every entry point', async () => {
    // No PI_API_KEY in this environment, so payments are off: the three deployments must
    // still agree about that, and about the price they would check.
    const settings = await Promise.all([
        fetch(`http://127.0.0.1:${NODE_PORT}/api/pi`).then((response) => response.json()),
        callVercel(undefined, 'GET', '/api/pi').then((record) => JSON.parse(record.body)),
        callNetlify(undefined, 'GET', '/api/pi').then((record) => JSON.parse(record.body)),
    ]);
    for (const answer of settings) {
        assert.equal(answer.enabled, false);
        assert.ok(answer.amount > 0);
    }
    assert.deepEqual(settings[1], settings[0]);
    assert.deepEqual(settings[2], settings[0]);

    const body = { action: 'approve', paymentId: 'payId12345678' };
    const answers = await Promise.all([
        fetch(`http://127.0.0.1:${NODE_PORT}/api/pi`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-device-id': 'deploy-test' },
            body: JSON.stringify(body),
        }).then(async (response) => ({ status: response.status, body: await response.json() })),
        callVercel(body, 'POST', '/api/pi').then((record) => ({ status: record.status, body: JSON.parse(record.body) })),
        callNetlify(body, 'POST', '/api/pi').then((record) => ({ status: record.status, body: JSON.parse(record.body) })),
    ]);
    for (const answer of answers) {
        assert.equal(answer.status, 503);
        assert.equal(answer.body.error.code, 'not_configured');
    }
    assert.deepEqual(answers[1].body, answers[0].body);
    assert.deepEqual(answers[2].body, answers[0].body);
});

test('the adapters hold no logic of their own', () => {
    // If any of these appear in an entry point, the request handling has been copied
    // instead of shared, and the deployments will drift.
    const copies = [/data:image\\?\//, /MAX_IMAGE_BYTES|MAX_MESSAGE_CHARS/, /api\.openai\.com|generativelanguage/, /rateCheck|dailyCheck|validate\(/];
    for (const file of ['api/tutor.mjs', 'netlify/functions/tutor.mjs']) {
        const text = readFileSync(path.join(ROOT, file), 'utf8');
        for (const pattern of copies) {
            assert.doesNotMatch(text, pattern, `${file} repeats request handling`);
        }
        assert.match(text, /from '\.\.\/(\.\.\/)?server\/tutor\.mjs'/, `${file} does not use the shared handler`);
    }
});

test('the Vercel routes allow exactly what the server allows', () => {
    const config = JSON.parse(readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
    const sources = config.routes.map((route) => route.src);

    // The public paths the Node server serves must be matched by a route.
    for (const pathname of ['/', '/index.html', '/app.css', '/sw.js', '/manifest.webmanifest', '/js/app.js', '/i18n/en.js', '/fonts/plex-400-arabic.woff2', '/icons/icon.svg', '/vendor/pdf.min.mjs', '/validation-key.txt']) {
        const matched = sources.some((src) => new RegExp(`^${src}$`).test(pathname));
        assert.ok(matched, `no Vercel route serves ${pathname}`);
    }
    // And the private ones must fall through to the 404 rule, which must exist.
    const last = config.routes[config.routes.length - 1];
    assert.equal(last.status, 404, 'the last Vercel route must be the 404');
    for (const pathname of ['/server/.env', '/server/server.mjs', '/README.md', '/package.json', '/test/api.test.mjs', '/netlify.toml']) {
        const matched = sources.slice(0, -1).some((src) => new RegExp(`^${src}$`).test(pathname));
        assert.equal(matched, false, `Vercel would serve ${pathname}`);
    }
    assert.equal(config.headers[0].source, '/(.*)', 'the security headers must apply to every route');
});

test('the Netlify guard refuses the same files the server refuses', async () => {
    const guard = (await import(path.join(ROOT, 'netlify', 'edge-functions', 'guard.mjs'))).default;
    const next = () => Promise.resolve(new Response('<html>app</html>', { status: 200, headers: { 'Content-Type': 'text/html' } }));

    for (const pathname of ['/server/.env', '/server/server.mjs', '/README.md', '/package.json', '/test/api.test.mjs']) {
        const response = await guard(new Request(`https://mesk.pi${pathname}`), { next });
        assert.equal(response.status, 404, `the guard let ${pathname} through`);
    }
    for (const pathname of ['/', '/index.html', '/js/app.js', '/vendor/pdf.min.mjs', '/validation-key.txt', '/api/tutor', '/api/pi']) {
        const response = await guard(new Request(`https://mesk.pi${pathname}`), { next });
        assert.equal(response.status, 200, `the guard blocked ${pathname}`);
        assert.match(response.headers.get('Content-Security-Policy'), /default-src 'self'/);
    }
});
