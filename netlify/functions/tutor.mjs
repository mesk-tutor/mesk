// Netlify entry point for the app's API: /api/tutor and /api/pi.
//
// Same shared handler as the Node server and the Vercel function: this file only turns
// a Web Request into the plain values server/tutor.mjs expects, and the answer back
// into a Response.
//
// Rate limiting here is best effort: function instances do not share memory and are
// replaced as traffic moves. Google's own quota is the real backstop; the README says
// so plainly.
import { createApi, securityHeaders } from '../../server/tutor.mjs';

const api = createApi(process.env);

function reply(status, body, extraHeaders) {
    return new Response(JSON.stringify(body), {
        status,
        headers: securityHeaders(Object.assign({
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
        }, extraHeaders || {})),
    });
}

export default async function apiFunction(request, context) {
    const pathname = new URL(request.url).pathname;
    if (!api.paths.includes(pathname)) return reply(404, { error: { code: 'not_found', message: 'Not found.', retryAfter: null } });

    const method = request.method.toUpperCase();
    const headers = {};
    request.headers.forEach((value, key) => { headers[key] = value; });

    try {
        const result = await api.handle({
            pathname,
            method,
            headers,
            remoteAddress: (context && context.ip) || headers['x-forwarded-for'] || 'unknown',
            bodyText: method === 'POST' ? await request.text() : '',
        });
        if (result.status === 204) {
            return new Response(null, { status: 204, headers: securityHeaders(result.headers) });
        }
        return reply(result.status, result.body, result.headers);
    } catch (error) {
        console.error('[api] unexpected', error && error.message);
        return reply(500, { error: { code: 'server_error', message: 'Unexpected server error.', retryAfter: null } });
    }
}
