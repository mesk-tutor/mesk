// The plain Node server: it serves the static app and answers /api/tutor.
//
// All of the request handling - validation, the limits, the provider call - lives in
// server/tutor.mjs, which the Vercel and Netlify entry points use too. This file is
// only the part that belongs to a long-lived Node process: reading a .env file, serving
// files from disk, and listening.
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
import { createTutor, isPublic, securityHeaders } from './tutor.mjs';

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
const tutor = createTutor(env);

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

// ---- replies ---------------------------------------------------------------
function json(response, status, body, extraHeaders) {
    const payload = JSON.stringify(body);
    response.writeHead(status, securityHeaders(Object.assign({
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(payload),
        'Cache-Control': 'no-store',
    }, extraHeaders || {})));
    response.end(payload);
}

function notFound(response) {
    response.writeHead(404, securityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }));
    response.end('Not found');
}

function readBody(request, limit) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        request.on('data', (chunk) => {
            size += chunk.length;
            if (size > limit) {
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

// ---- static files ----------------------------------------------------------
// Only the app's own public files are served (the list lives in tutor.mjs, next to the
// rule the other deployments use). Without it, server/.env and the source notes would
// be readable by anyone who guessed the path.
function serveStatic(request, response) {
    const url = new URL(request.url, 'http://localhost');
    let pathname;
    try {
        pathname = decodeURIComponent(url.pathname);
    } catch {
        return json(response, 400, { error: { code: 'bad_request' } });
    }
    if (pathname === '/' || pathname.endsWith('/')) pathname += 'index.html';
    if (!isPublic(pathname)) return notFound(response);

    const file = path.join(SITE, pathname);
    // Belt and braces after the allowlist: nothing outside the site folder, ever.
    if (!file.startsWith(SITE + path.sep)) return notFound(response);

    fs.stat(file, (error, stats) => {
        if (error || !stats.isFile()) return notFound(response);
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
const server = http.createServer(async (request, response) => {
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
            json(response, 200, tutor.health());
            return;
        }
        if (request.method === 'POST') {
            let bodyText;
            try {
                bodyText = await readBody(request, tutor.maxBodyBytes);
            } catch (error) {
                if (error && error.code === 'too_large') {
                    json(response, 413, { error: { code: 'too_large', message: 'The request body is too large.', retryAfter: null } });
                    return;
                }
                json(response, 400, { error: { code: 'bad_request', message: 'The request body could not be read.', retryAfter: null } });
                return;
            }
            try {
                const result = await tutor.post({
                    headers: request.headers,
                    remoteAddress: request.socket.remoteAddress || 'unknown',
                    bodyText,
                });
                json(response, result.status, result.body, result.headers);
            } catch (error) {
                console.error('[tutor] unexpected', error && error.message);
                if (!response.headersSent) {
                    json(response, 500, { error: { code: 'server_error', message: 'Unexpected server error.', retryAfter: null } });
                }
            }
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
    const info = tutor.describe;
    console.log(`${arEG.app.name} server on http://${HOST}:${PORT}`);
    console.log(`  provider: ${info.provider} (${info.base})`);
    console.log(`  model:    ${info.model}`);
    console.log(`  key:      ${info.configured ? 'set' : 'MISSING'}`);
    console.log(`  limits:   ${info.limits.device} requests / ${info.limits.windowMinutes} min per device, ` +
        `${info.limits.address} per address${info.limits.trustProxy ? ' (X-Forwarded-For trusted)' : ''}, ` +
        `${info.limits.daily} a day for the whole server`);
    console.log(`  caps:     ${info.sizes.message} chars per message, ${info.sizes.thread} per thread, ` +
        `${Math.round(info.sizes.image / 1024)} KB image, ${info.sizes.pages} pages / ` +
        `${Math.round(info.sizes.document / 1024)} KB per document`);
    if (!info.configured) console.warn('  The app will run in demo mode until AI_API_KEY is set.');
});
