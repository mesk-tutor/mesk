// The small server behind /api/tutor.
//
// It does two jobs: it serves the static app, and it is the only place the AI
// provider's key exists. The browser never sees the key or the provider address.
//
//   node server/server.mjs
//
// Every setting comes from the environment; see .env.example next to this file.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// The app's name comes from the language pack, the same one the browser reads, so the
// startup line says what the interface says and the name is written in one place.
import arEG from '../i18n/ar-EG.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(HERE, '..');

// A server/.env file is read when it exists, so `node server/server.mjs` is enough.
// Real environment variables always win over the file.
function loadEnvFile() {
    const file = path.join(HERE, '.env');
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const at = trimmed.indexOf('=');
        if (at === -1) continue;
        const key = trimmed.slice(0, at).trim();
        const value = trimmed.slice(at + 1).trim().replace(/^['"]|['"]$/g, '');
        if (key && process.env[key] === undefined) process.env[key] = value;
    }
}

loadEnvFile();

const env = process.env;
const PORT = Number(env.PORT || 8080);
const HOST = env.HOST || '0.0.0.0';
const PROVIDER = String(env.AI_PROVIDER || 'gemini').toLowerCase();
const API_KEY = env.AI_API_KEY || '';
const MODEL = env.AI_MODEL || '';
// An OpenAI-compatible base URL also covers Groq, Together, OpenRouter and friends.
const OPENAI_BASE = (env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
const GEMINI_BASE = (env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
// Gemini can be reached two ways: its own API, or an OpenAI-compatible layer that
// lives under <base>/openai. Which one is used follows the base URL, because the two
// differ in path, auth header and payload shape.
const GEMINI_OPENAI = /\/openai$/i.test(GEMINI_BASE);

const MAX_MESSAGE_CHARS = Number(env.MAX_MESSAGE_CHARS || 4000);
const MAX_TOTAL_CHARS = Number(env.MAX_TOTAL_CHARS || MAX_MESSAGE_CHARS * 3);
const MAX_IMAGE_BYTES = Number(env.MAX_IMAGE_BYTES || 2_000_000);
// A review sends several page images in one request. Both the page count and the
// total weight are capped, because a document costs the provider far more than a
// question does.
const MAX_PAGES = Number(env.MAX_PAGES || 6);
const MAX_IMAGES_BYTES = Number(env.MAX_IMAGES_BYTES || 4_000_000);
const MAX_SYSTEM_CHARS = 8000;
const MAX_MESSAGES = Number(env.MAX_MESSAGES || 10);
// Two counters guard every request: one per device and one per network address, and
// the tighter of the two governs. The address limit is deliberately wider than the
// device limit, because many students reach the app through one mobile carrier's NAT
// and a tight address limit would lock out people who did nothing wrong.
const RATE_LIMIT = Number(env.RATE_LIMIT || 3);
const RATE_IP_LIMIT = Number(env.RATE_IP_LIMIT || 12);
const RATE_WINDOW_MS = Number(env.RATE_WINDOW_MINUTES || 1) * 60_000;
// Off unless the operator says a proxy they control sits in front: only then is
// X-Forwarded-For believed, because anyone can write that header.
const TRUST_PROXY = /^(1|true|yes|on)$/i.test(String(env.TRUST_PROXY || ''));
// One budget for the whole server, so a busy day cannot run the provider's free tier
// dry for everybody. It counts from the server's local midnight.
const DAILY_REQUEST_CAP = Number(env.DAILY_REQUEST_CAP || 15);
// When the provider itself answers 429, stop calling it for a while.
const PROVIDER_COOLDOWN_MS = Number(env.PROVIDER_COOLDOWN_SECONDS || 60) * 1000;
const UPSTREAM_TIMEOUT_MS = Number(env.UPSTREAM_TIMEOUT_SECONDS || 45) * 1000;
const MAX_BODY_BYTES = Math.ceil(Math.max(MAX_IMAGE_BYTES, MAX_IMAGES_BYTES) * 1.4) + 200_000;

// A key is the only thing the server must have: the app asks for a model of its own,
// and AI_MODEL overrides that when the operator sets one.
const configured = Boolean(API_KEY);

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.txt': 'text/plain; charset=utf-8',
};

// ---- rate limiting ---------------------------------------------------------
// Two counters per request: one per device, because the app sends a random id it made
// itself, and one per network address, because that id is easy to throw away. Both
// live in memory, so a restart clears them and more than one instance would need a
// shared store instead (see the README).
const buckets = new Map();

function recent(key, now) {
    const hits = (buckets.get(key) || []).filter((time) => now - time < RATE_WINDOW_MS);
    buckets.set(key, hits);
    return hits;
}

// The tighter of the two limits governs: one device cannot outrun its own budget by
// changing address, and one address cannot hide a crowd of devices.
function rateCheck(deviceKey, addressKey) {
    const now = Date.now();
    const deviceHits = recent(deviceKey, now);
    const addressHits = recent(addressKey, now);
    const deviceOver = deviceHits.length >= RATE_LIMIT;
    const addressOver = addressHits.length >= RATE_IP_LIMIT;
    if (deviceOver || addressOver) {
        const blocked = deviceOver ? deviceHits : addressHits;
        const retryAfter = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - blocked[0])) / 1000));
        return { ok: false, retryAfter, scope: deviceOver ? 'device' : 'address' };
    }
    deviceHits.push(now);
    addressHits.push(now);
    return { ok: true };
}

// The address a request really came from. X-Forwarded-For is read only when the
// operator says a proxy they control is in front; the first entry is the caller as
// that proxy saw it, and anything after it belongs to the proxies.
function clientAddress(request) {
    if (TRUST_PROXY) {
        const header = request.headers['x-forwarded-for'];
        if (typeof header === 'string' && header) {
            const first = header.split(',')[0].trim();
            if (/^[0-9a-fA-F:.]{3,45}$/.test(first)) return first;
        }
    }
    return request.socket.remoteAddress || 'unknown';
}

// ---- the day's budget ------------------------------------------------------
// One counter for the whole server, because the provider's free tier counts per
// project, not per student.
function startOfDay(time) {
    const date = new Date(time);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
}

let dayStart = startOfDay(Date.now());
let dayCount = 0;
// The moment the provider may be called again after it answered 429.
let providerBlockedUntil = 0;

function dailyCheck() {
    const now = Date.now();
    if (startOfDay(now) !== dayStart) {
        dayStart = startOfDay(now);
        dayCount = 0;
    }
    if (dayCount >= DAILY_REQUEST_CAP) {
        const resetsAt = new Date(dayStart + 24 * 60 * 60 * 1000);
        return { ok: false, resetsAt, retryAfter: Math.max(1, Math.ceil((resetsAt.getTime() - now) / 1000)) };
    }
    return { ok: true };
}

setInterval(() => {
    const now = Date.now();
    for (const [key, hits] of buckets) {
        const kept = hits.filter((time) => now - time < RATE_WINDOW_MS);
        if (kept.length) buckets.set(key, kept);
        else buckets.delete(key);
    }
}, 60_000).unref();

// ---- helpers ---------------------------------------------------------------
function json(response, status, body, extraHeaders) {
    const payload = JSON.stringify(body);
    response.writeHead(status, securityHeaders(Object.assign({
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(payload),
        'Cache-Control': 'no-store',
    }, extraHeaders || {})));
    response.end(payload);
}

function fail(response, status, code, message, retryAfter) {
    const headers = retryAfter ? { 'Retry-After': String(retryAfter) } : undefined;
    json(response, status, { error: { code, message, retryAfter: retryAfter || null } }, headers);
}

function readBody(request) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        request.on('data', (chunk) => {
            size += chunk.length;
            if (size > MAX_BODY_BYTES) {
                reject(Object.assign(new Error('body too large'), { code: 'too_large' }));
                request.destroy();
                return;
            }
            chunks.push(chunk);
        });
        request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        request.on('error', reject);
    });
}

function validate(body) {
    if (!body || typeof body !== 'object') return { code: 'bad_request' };
    const system = typeof body.system === 'string' ? body.system : '';
    if (!system.trim() || system.length > MAX_SYSTEM_CHARS) return { code: 'bad_request' };

    const incoming = Array.isArray(body.messages) ? body.messages : [];
    const messages = [];
    for (const message of incoming.slice(-MAX_MESSAGES)) {
        if (!message || typeof message.content !== 'string') return { code: 'bad_request' };
        const role = message.role === 'assistant' ? 'assistant' : 'user';
        if (!message.content.trim()) continue;
        // A question over the limit is refused, never quietly cut: a trimmed question
        // would change what the student asked.
        if (message.content.length > MAX_MESSAGE_CHARS) return { code: 'too_large' };
        messages.push({ role, content: message.content });
    }
    if (!messages.length) return { code: 'bad_request' };

    const total = messages.reduce((sum, message) => sum + message.content.length, 0);
    if (total > MAX_TOTAL_CHARS) return { code: 'too_large' };

    // One image is a question; a list of images is a document to review.
    const asked = Array.isArray(body.images) ? body.images : typeof body.image === 'string' && body.image ? [body.image] : [];
    if (asked.length > MAX_PAGES) return { code: 'too_large' };
    const images = [];
    let imageBytes = 0;
    for (const dataUrl of asked) {
        if (typeof dataUrl !== 'string') return { code: 'bad_request' };
        const match = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
        if (!match) return { code: 'bad_request' };
        const bytes = Math.floor((match[2].length * 3) / 4);
        if (bytes > MAX_IMAGE_BYTES) return { code: 'too_large' };
        imageBytes += bytes;
        if (imageBytes > MAX_IMAGES_BYTES) return { code: 'too_large' };
        images.push({ dataUrl, mimeType: `image/${match[1] === 'jpg' ? 'jpeg' : match[1]}`, base64: match[2] });
    }

    // The server's AI_MODEL wins, so an operator can change models without touching
    // the app; the model the app asks for is the fallback.
    const model = typeof body.model === 'string' ? body.model.trim().slice(0, 120) : '';
    return { system, messages, images, model: MODEL || model };
}

async function withTimeout(run) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
    try {
        return await run(controller.signal);
    } finally {
        clearTimeout(timer);
    }
}

// ---- providers -------------------------------------------------------------
async function callOpenAi({ system, messages, images, model }, base) {
    const lastUser = messages.map((message) => message.role).lastIndexOf('user');
    const payloadMessages = [{ role: 'system', content: system }].concat(
        messages.map((message, index) => {
            if (!images.length || index !== lastUser) return { role: message.role, content: message.content };
            return {
                role: message.role,
                content: [{ type: 'text', text: message.content }].concat(
                    images.map((image) => ({ type: 'image_url', image_url: { url: image.dataUrl } })),
                ),
            };
        }),
    );

    return withTimeout(async (signal) => {
        const response = await fetch(`${base}/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
            body: JSON.stringify({ model, messages: payloadMessages, temperature: 0.4 }),
            signal,
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
            const detail = data && data.error ? data.error.message : `status ${response.status}`;
            return { ok: false, status: response.status, detail };
        }
        const text = data && data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : '';
        return typeof text === 'string' && text.trim() ? { ok: true, text } : { ok: false, status: 502, detail: 'empty reply' };
    });
}

async function callGemini({ system, messages, images, model }) {
    const lastUser = messages.map((message) => message.role).lastIndexOf('user');
    const contents = messages.map((message, index) => {
        const parts = [{ text: message.content }];
        if (images.length && index === lastUser) {
            for (const image of images) parts.push({ inline_data: { mime_type: image.mimeType, data: image.base64 } });
        }
        return { role: message.role === 'assistant' ? 'model' : 'user', parts };
    });

    return withTimeout(async (signal) => {
        const url = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`;
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY },
            body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents }),
            signal,
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
            const detail = data && data.error ? data.error.message : `status ${response.status}`;
            return { ok: false, status: response.status, detail };
        }
        const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content ? data.candidates[0].content.parts || [] : [];
        const text = parts.map((part) => part.text || '').join('').trim();
        return text ? { ok: true, text } : { ok: false, status: 502, detail: 'empty reply' };
    });
}

async function tutor(request, response) {
    const device = String(request.headers['x-device-id'] || '').slice(0, 64) || 'no-device-id';
    const address = clientAddress(request);
    const limit = rateCheck(`dev:${device}`, `ip:${address}`);
    if (!limit.ok) {
        // Same answer for both counters: the caller learns when to retry, not which
        // limit it tripped.
        return fail(response, 429, 'rate_limited', 'Too many requests. Wait a moment and try again.', limit.retryAfter);
    }
    if (!configured) return fail(response, 503, 'not_configured', 'No AI key is set on the server.');

    let body;
    try {
        body = JSON.parse(await readBody(request));
    } catch (error) {
        if (error && error.code === 'too_large') return fail(response, 413, 'too_large', 'The request body is too large.');
        return fail(response, 400, 'bad_request', 'The request body is not valid JSON.');
    }

    const checked = validate(body);
    if (checked.code) {
        const status = checked.code === 'too_large' ? 413 : 400;
        return fail(response, status, checked.code, checked.code === 'too_large' ? 'The message or image is too large.' : 'The request is not valid.');
    }
    if (!checked.model) return fail(response, 503, 'not_configured', 'No AI model is set on the server.');

    // The provider asked us to back off, so answer from that memory instead of calling
    // it again and turning a rate-limited key into a hot loop.
    const now = Date.now();
    if (now < providerBlockedUntil) {
        return fail(response, 429, 'rate_limited', 'The provider asked us to slow down.',
            Math.max(1, Math.ceil((providerBlockedUntil - now) / 1000)));
    }

    const daily = dailyCheck();
    if (!daily.ok) {
        return json(response, 429, {
            error: {
                code: 'daily_cap',
                message: 'The daily question budget for this app is used up.',
                retryAfter: daily.retryAfter,
                resetsAt: daily.resetsAt.toISOString(),
            },
        }, { 'Retry-After': String(daily.retryAfter) });
    }
    dayCount += 1;

    let result;
    try {
        if (PROVIDER === 'gemini') {
            // The compatibility layer answers like OpenAI does, so it reuses that call.
            result = GEMINI_OPENAI ? await callOpenAi(checked, GEMINI_BASE) : await callGemini(checked);
        } else {
            result = await callOpenAi(checked, OPENAI_BASE);
        }
    } catch (error) {
        const aborted = error && error.name === 'AbortError';
        console.error(`[tutor] ${aborted ? 'timeout' : 'request failed'}: ${aborted ? '' : error && error.message}`);
        return fail(response, aborted ? 504 : 502, aborted ? 'timeout' : 'server_error', aborted ? 'The provider took too long.' : 'The provider call failed.');
    }

    if (!result.ok) {
        // The key never reaches the log; only the provider's own message does.
        console.error(`[tutor] provider error ${result.status}: ${result.detail}`);
        if (result.status === 401 || result.status === 403) return fail(response, 502, 'auth', 'The provider rejected the key.');
        if (result.status === 429) {
            providerBlockedUntil = Date.now() + PROVIDER_COOLDOWN_MS;
            return fail(response, 429, 'rate_limited', 'The provider is rate limiting.',
                Math.max(1, Math.round(PROVIDER_COOLDOWN_MS / 1000)));
        }
        if (result.status === 502) return fail(response, 502, 'empty', 'The provider returned nothing.');
        return fail(response, 502, 'server_error', 'The provider call failed.');
    }

    return json(response, 200, { text: result.text });
}

// ---- static files ----------------------------------------------------------
// Only the app's own public files are served. The allowlist is the defence that
// matters: without it, server/.env and the source notes would be readable by anyone
// who guessed the path, and .env holds the provider key.
const PUBLIC_FILES = new Set(['/index.html', '/app.css', '/sw.js', '/manifest.webmanifest']);
const PUBLIC_DIRS = ['/js/', '/i18n/', '/fonts/', '/icons/', '/vendor/'];
// A plain .txt file at the root is how the Pi Developer Portal verifies that this
// domain is yours, so those are served and nothing else at the root is.
const ROOT_TEXT_FILE = /^\/[A-Za-z0-9._-]+\.txt$/;

function isPublic(pathname) {
    if (PUBLIC_FILES.has(pathname)) return true;
    if (ROOT_TEXT_FILE.test(pathname)) return true;
    return PUBLIC_DIRS.some((dir) => pathname.startsWith(dir)) && !pathname.includes('/.');
}

function securityHeaders(extra) {
    return Object.assign({
        // Everything the app needs is same-origin; the only outbound call is the AI proxy.
        'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
            "img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; " +
            "base-uri 'none'; form-action 'none'",
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN',
        'Referrer-Policy': 'no-referrer',
    }, extra || {});
}

function serveStatic(request, response) {
    const url = new URL(request.url, 'http://localhost');
    let pathname;
    try {
        pathname = decodeURIComponent(url.pathname);
    } catch {
        return json(response, 400, { error: { code: 'bad_request' } });
    }
    if (pathname === '/' || pathname.endsWith('/')) pathname += 'index.html';
    if (!isPublic(pathname)) {
        response.writeHead(404, securityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }));
        response.end('Not found');
        return;
    }

    const file = path.join(SITE, pathname);
    // Belt and braces after the allowlist: nothing outside the site folder, ever.
    if (!file.startsWith(SITE + path.sep)) {
        response.writeHead(404, securityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }));
        response.end('Not found');
        return;
    }

    fs.stat(file, (error, stats) => {
        if (error || !stats.isFile()) {
            response.writeHead(404, securityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }));
            response.end('Not found');
            return;
        }
        const extension = path.extname(file).toLowerCase();
        const immutable = extension === '.woff2' || extension === '.png' || extension === '.svg';
        response.writeHead(200, securityHeaders({
            'Content-Type': MIME[extension] || 'application/octet-stream',
            'Cache-Control': immutable ? 'public, max-age=86400' : 'no-cache',
        }));
        if (request.method === 'HEAD') {
            response.end();
            return;
        }
        fs.createReadStream(file).pipe(response);
    });
}

// ---- server ----------------------------------------------------------------
const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const isApi = url.pathname === '/api/tutor';

    if (isApi) {
        // The app is served from the same origin, so no CORS is needed; a preflight is
        // answered anyway for anyone testing from another host.
        if (request.method === 'OPTIONS') {
            response.writeHead(204, securityHeaders({ Allow: 'GET, POST, OPTIONS' }));
            response.end();
            return;
        }
        if (request.method === 'GET') {
            json(response, 200, {
                ok: true,
                configured,
                provider: PROVIDER,
                model: MODEL || null,
                limits: {
                    device: RATE_LIMIT,
                    address: RATE_IP_LIMIT,
                    windowMinutes: RATE_WINDOW_MS / 60_000,
                    daily: DAILY_REQUEST_CAP,
                    dailyUsed: dayCount,
                    trustProxy: TRUST_PROXY,
                },
            });
            return;
        }
        if (request.method === 'POST') {
            tutor(request, response).catch((error) => {
                console.error('[tutor] unexpected', error && error.message);
                if (!response.headersSent) fail(response, 500, 'server_error', 'Unexpected server error.');
            });
            return;
        }
        response.writeHead(405, securityHeaders({ Allow: 'GET, POST, OPTIONS' }));
        response.end();
        return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, securityHeaders({ Allow: 'GET, HEAD' }));
        response.end();
        return;
    }
    serveStatic(request, response);
});

server.listen(PORT, HOST, () => {
    console.log(`${arEG.app.name} server on http://${HOST}:${PORT}`);
    console.log(`  provider: ${PROVIDER} (${PROVIDER === 'gemini' ? GEMINI_BASE : OPENAI_BASE})`);
    console.log(`  model:    ${MODEL || 'the app default'}`);
    console.log(`  key:      ${API_KEY ? 'set' : 'MISSING'}`);
    console.log(`  limits:   ${RATE_LIMIT} requests / ${RATE_WINDOW_MS / 60000} min per device, ` +
        `${RATE_IP_LIMIT} per address${TRUST_PROXY ? ' (X-Forwarded-For trusted)' : ''}, ` +
        `${DAILY_REQUEST_CAP} a day for the whole server`);
    console.log(`  caps:     ${MAX_MESSAGE_CHARS} chars per message, ${MAX_TOTAL_CHARS} per thread, ` +
        `${Math.round(MAX_IMAGE_BYTES / 1024)} KB image, ${MAX_PAGES} pages / ` +
        `${Math.round(MAX_IMAGES_BYTES / 1024)} KB per document`);
    if (!configured) console.warn('  The app will run in demo mode until AI_API_KEY is set.');
});
