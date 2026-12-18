// Vercel entry point for /api/tutor.
//
// It adapts a Vercel Node request to the shared handler in server/tutor.mjs and back.
// There is no validation, no limit and no provider code here on purpose: the same
// module answers on the plain Node server and on Netlify, so the three cannot drift.
//
// Rate limiting in a serverless deployment is best effort: each instance has its own
// memory and instances come and go. Google's own quota is the real backstop; the README
// says so plainly.
import { createTutor, securityHeaders } from '../server/tutor.mjs';

const tutor = createTutor(process.env);

function bodyText(request) {
    // Vercel parses a JSON body for us; the shared handler wants the raw text.
    if (typeof request.body === 'string') return request.body;
    if (request.body && typeof request.body === 'object') return JSON.stringify(request.body);
    return '';
}

function clientAddress(request) {
    const forwarded = request.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded) return forwarded.split(',')[0].trim();
    if (request.socket && request.socket.remoteAddress) return request.socket.remoteAddress;
    return 'unknown';
}

function send(response, status, body, extraHeaders) {
    const payload = JSON.stringify(body);
    const headers = securityHeaders(Object.assign({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Length': Buffer.byteLength(payload),
    }, extraHeaders || {}));
    response.writeHead(status, headers);
    response.end(payload);
}

export default async function handler(request, response) {
    if (request.method === 'OPTIONS') {
        response.writeHead(204, securityHeaders({ Allow: 'GET, POST, OPTIONS' }));
        response.end();
        return;
    }
    if (request.method === 'GET') {
        send(response, 200, tutor.health());
        return;
    }
    if (request.method !== 'POST') {
        response.writeHead(405, securityHeaders({ Allow: 'GET, POST, OPTIONS' }));
        response.end();
        return;
    }

    const text = bodyText(request);
    if (Buffer.byteLength(text) > tutor.maxBodyBytes) {
        send(response, 413, { error: { code: 'too_large', message: 'The request body is too large.', retryAfter: null } });
        return;
    }

    try {
        const result = await tutor.post({ headers: request.headers, remoteAddress: clientAddress(request), bodyText: text });
        send(response, result.status, result.body, result.headers);
    } catch (error) {
        console.error('[tutor] unexpected', error && error.message);
        send(response, 500, { error: { code: 'server_error', message: 'Unexpected server error.', retryAfter: null } });
    }
}
