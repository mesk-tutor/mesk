// Vercel entry point for the app's API: /api/tutor and /api/pi.
//
// It adapts a Vercel Node request to the shared handler in server/tutor.mjs and back.
// There is no validation, no limit and no provider code here on purpose: the same
// module answers on the plain Node server and on Netlify, so the three cannot drift.
//
// Rate limiting in a serverless deployment is best effort: each instance has its own
// memory and instances come and go. Google's own quota is the real backstop; the README
// says so plainly.
import { createApi, securityHeaders } from '../server/tutor.mjs';

const api = createApi(process.env);

function bodyText(request) {
    // Vercel parses a JSON body for us; the shared handler wants the raw text.
    if (typeof request.body === 'string') return request.body;
    if (request.body && typeof request.body === 'object') return JSON.stringify(request.body);
    return '';
}

function pathnameOf(request) {
    const raw = typeof request.url === 'string' && request.url ? request.url : '/api/tutor';
    try {
        return new URL(raw, 'http://localhost').pathname;
    } catch {
        return '/api/tutor';
    }
}

function clientAddress(request) {
    const forwarded = request.headers && request.headers['x-forwarded-for'];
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
    const pathname = pathnameOf(request);
    if (!api.paths.includes(pathname)) {
        send(response, 404, { error: { code: 'not_found', message: 'Not found.', retryAfter: null } });
        return;
    }

    try {
        const result = await api.handle({
            pathname,
            method: request.method,
            headers: request.headers || {},
            remoteAddress: clientAddress(request),
            bodyText: String(request.method || '').toUpperCase() === 'POST' ? bodyText(request) : '',
        });
        if (result.status === 204) {
            response.writeHead(204, securityHeaders(result.headers));
            response.end();
            return;
        }
        send(response, result.status, result.body, result.headers);
    } catch (error) {
        console.error('[api] unexpected', error && error.message);
        send(response, 500, { error: { code: 'server_error', message: 'Unexpected server error.', retryAfter: null } });
    }
}
