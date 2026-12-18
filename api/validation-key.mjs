// Serves this project's Pi validation string from PI_VALIDATION_KEY.
// When the variable is unset or empty, the original static string is returned unchanged.
const FALLBACK = '3d8fecaad0894993e3962ce7094feda73c31e80fb95dfcb7667d68535f40b5101f51ef850f1b4f3cc54bd71731424ae7f6505d4e2c81bfd1a739767982df9aeb\n';

export default function handler(request, response) {
    const key = process.env.PI_VALIDATION_KEY;
    const body = key && key.trim() ? key : FALLBACK;
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.status(200).send(body);
}
