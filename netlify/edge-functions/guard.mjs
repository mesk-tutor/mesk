// Netlify edge guard: the same allowlist the Node server applies, before anything is
// served, plus the security headers on every response.
//
// Vercel expresses this list as routes in vercel.json; here it is code, and it imports
// the one rule from server/tutor.mjs so the two cannot disagree about what is public.
import { API_PATHS, isPublic, securityHeaders } from '../../server/tutor.mjs';

export default async function guard(request, context) {
    const url = new URL(request.url);
    const pathname = decodeURIComponent(url.pathname);

    // The function serves the app's API paths; everything else must be one of the app's
    // own files.
    if (!API_PATHS.includes(pathname)) {
        const looked = pathname === '/' || pathname.endsWith('/') ? `${pathname}index.html` : pathname;
        if (!isPublic(looked)) {
            return new Response('Not found', {
                status: 404,
                headers: securityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }),
            });
        }
    }

    const response = await context.next();
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(securityHeaders())) headers.set(key, value);
    return new Response(response.body, { status: response.status, headers });
}

export const config = { path: '/*' };
