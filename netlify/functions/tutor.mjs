// Netlify entry point for /api/tutor.
//
// Same shared handler as the Node server and the Vercel function: this file only turns
// a Web Request into the plain values server/tutor.mjs expects, and the answer back
// into a Response.
//
// Rate limiting here is best effort: function instances do not share memory and are
// replaced as traffic moves. Google's own quota is the real backstop; the README says
// so plainly.
import { createTutor, securityHeaders } from '../../server/tutor.mjs';

const tutor = createTutor(process.env);

function reply(status, body, extraHeaders) {
    return new Response(JSON.stringify(body), {
        status,
        headers: securityHeaders(Object.assign({
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
        }, extraHeaders || {})),
    });
}

export default async function tutorFunction(request, context) {
    const method = request.method.toUpperCase();

    if (method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: securityHeaders({ Allow: 'GET, POST, OPTIONS' }) });
    }
    if (method === 'GET') return reply(200, tutor.health());
    if (method !== 'POST') {
        return new Response(null, { status: 405, headers: securityHeaders({ Allow: 'GET, POST, OPTIONS' }) });
    }

    const bodyText = await request.text();
    if (Buffer.byteLength(bodyText) > tutor.maxBodyBytes) {
        return reply(413, { error: { code: 'too_large', message: 'The request body is too large.', retryAfter: null } });
    }

    const headers = {};
    request.headers.forEach((value, key) => { headers[key] = value; });

    try {
        const result = await tutor.post({
            headers,
            remoteAddress: (context && context.ip) || headers['x-forwarded-for'] || 'unknown',
            bodyText,
        });
        return reply(result.status, result.body, result.headers);
    } catch (error) {
        console.error('[tutor] unexpected', error && error.message);
        return reply(500, { error: { code: 'server_error', message: 'Unexpected server error.', retryAfter: null } });
    }
}
