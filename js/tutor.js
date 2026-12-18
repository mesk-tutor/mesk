// The tutor. One shape of reply, two ways to produce it:
//   server - one POST to a path on this app's own server, which holds the key
//   demo   - built into the app from the language pack, no key, no network
// The app never talks to a provider directly, so no key or provider address is here.
import { config } from './config.js';
import { state } from './state.js';
import { t, tList, raw, translateRaw, stageLabel, gradeLabel, subjectLabel } from './i18n.js';

// ---- server availability ---------------------------------------------------

let status = { checked: false, reachable: false, configured: false, provider: '' };

export function serverStatus() {
    return status;
}

export async function checkServer(force) {
    if (status.checked && !force) return status;
    try {
        const response = await fetch(config.ai.proxyPath, {
            method: 'GET',
            headers: { 'x-device-id': state.deviceId() },
            cache: 'no-store',
        });
        if (!response.ok) throw new Error('bad status');
        const data = await response.json();
        status = {
            checked: true,
            reachable: true,
            configured: Boolean(data && data.configured),
            provider: (data && data.provider) || '',
        };
    } catch {
        status = { checked: true, reachable: false, configured: false, provider: '' };
    }
    return status;
}

async function post(body) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), config.ai.timeoutMs);
    try {
        const response = await fetch(config.ai.proxyPath, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-device-id': state.deviceId() },
            body: JSON.stringify(body),
            signal: controller.signal,
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
            const code = data && data.error && data.error.code ? data.error.code : response.status === 429 ? 'rate_limited' : 'server_error';
            return {
                ok: false,
                code,
                retryAfter: data && data.error ? data.error.retryAfter : null,
                resetsAt: data && data.error ? data.error.resetsAt || null : null,
            };
        }
        if (!data || typeof data.text !== 'string' || !data.text.trim()) return { ok: false, code: 'empty' };
        return { ok: true, text: data.text };
    } catch (error) {
        if (error && error.name === 'AbortError') return { ok: false, code: 'timeout' };
        return { ok: false, code: 'network' };
    } finally {
        window.clearTimeout(timer);
    }
}

// A network failure or an unconfigured server is not the student's problem: those
// two fall back to the demo tutor. Anything else is a real error worth showing.
export function shouldFallBack(code) {
    return code === 'network' || code === 'not_configured' || code === 'daily_cap';
}

// When the app's daily budget returns, in the student's own clock and language.
export function resetLabel(pack, seconds) {
    const at = new Date(Date.now() + Math.max(0, Number(seconds) || 0) * 1000);
    try {
        return new Intl.DateTimeFormat(pack._meta.bcp47, { hour: '2-digit', minute: '2-digit' }).format(at);
    } catch {
        return at.toTimeString().slice(0, 5);
    }
}

export async function askTutor({ system, messages, image }) {
    return post({
        model: config.ai.model,
        system,
        messages: messages.slice(-config.ai.historyLimit),
        image: image || null,
    });
}

// A document: the same path as a question, with every page travelling beside it.
export async function askTutorAboutImages({ system, messages, images }) {
    return post({
        model: config.ai.model,
        system,
        messages: messages.slice(-config.ai.historyLimit),
        image: null,
        images: images || [],
    });
}

// ---- prompts ---------------------------------------------------------------

export function systemPrompt(pack, profile, subjectId) {
    return translateRaw(pack, 'aiPrompt.system', {
        // The tutor's own name comes from the pack, so it is written in one place.
        name: pack.app.name,
        language: pack._meta.native,
        languageCode: pack._meta.bcp47,
        stage: stageLabel(pack, profile.stage),
        grade: gradeLabel(pack, profile.stage, profile.grade),
        subject: subjectId ? subjectLabel(pack, subjectId) : '',
    });
}

export function exercisesPrompt(pack, profile, subjectId, level) {
    return translateRaw(pack, 'aiPrompt.exercises', {
        language: pack._meta.native,
        languageCode: pack._meta.bcp47,
        stage: stageLabel(pack, profile.stage),
        grade: gradeLabel(pack, profile.stage, profile.grade),
        subject: subjectLabel(pack, subjectId),
        count: config.exercises.count,
        level,
        levels: config.exercises.levels,
    });
}

// ---- exercises -------------------------------------------------------------

function toQuestion(item) {
    if (!item || typeof item.question !== 'string') return null;
    const options = Array.isArray(item.options) ? item.options.filter((option) => typeof option === 'string' && option.trim()).slice(0, 4) : [];
    if (options.length < 2) return null;
    const correct = Number(item.correct);
    if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) return null;
    const level = Math.min(config.exercises.levels, Math.max(1, Number(item.level) || config.exercises.defaultLevel));
    return {
        question: item.question.trim(),
        options: options.map((option) => option.trim()),
        correct,
        why: typeof item.why === 'string' ? item.why.trim() : '',
        level,
    };
}

// Models wrap JSON in prose or fences often enough that the array is found, not assumed.
export function parseQuestions(text, count) {
    const cleaned = String(text).replace(/```[a-zA-Z]*/g, ' ');
    const start = cleaned.indexOf('[');
    const end = cleaned.lastIndexOf(']');
    if (start === -1 || end <= start) return null;
    let parsed;
    try {
        parsed = JSON.parse(cleaned.slice(start, end + 1));
    } catch {
        return null;
    }
    if (!Array.isArray(parsed)) return null;
    const questions = [];
    for (const item of parsed) {
        const question = toQuestion(item);
        if (question) questions.push(question);
        if (questions.length >= count) break;
    }
    return questions.length ? questions : null;
}

export async function fetchExercises({ system, request }) {
    const result = await post({ model: config.ai.model, system, messages: [{ role: 'user', content: request }], image: null });
    if (!result.ok) return result;
    const questions = parseQuestions(result.text, config.exercises.count);
    if (!questions) return { ok: false, code: 'bad_request' };
    return { ok: true, questions };
}

export function demoExercises(pack) {
    const items = raw(pack, 'exercises.demo');
    if (!Array.isArray(items)) return [];
    return items.map(toQuestion).filter(Boolean);
}

// ---- demo tutor ------------------------------------------------------------

export function demoQuestion(pack, scenario) {
    if (scenario === 'offTopic') return t(pack, 'demo.chipOffTopicQuestion');
    if (scenario === 'unsure') return t(pack, 'demo.chipUnsureQuestion');
    return t(pack, 'demo.chipFlowQuestion');
}

export function demoReply(pack, { question, subject, grade }, scenario) {
    if (scenario === 'offTopic') {
        return { kind: 'decline', title: t(pack, 'demo.offTopicTitle'), body: t(pack, 'demo.offTopicBody') };
    }
    if (scenario === 'unsure') {
        return { kind: 'unsure', title: t(pack, 'demo.unsureTitle'), body: t(pack, 'demo.unsureBody') };
    }
    const vars = { question, subject, grade };
    return {
        kind: 'explain',
        steps: [
            {
                title: t(pack, 'demo.step1Title'),
                body: t(pack, 'demo.step1Body', vars),
                check: {
                    question: t(pack, 'demo.check1Question'),
                    options: tList(pack, 'demo.check1Options'),
                    correct: 0,
                    right: t(pack, 'demo.check1Right'),
                    wrong: t(pack, 'demo.check1Wrong'),
                },
            },
            {
                title: t(pack, 'demo.step2Title'),
                body: t(pack, 'demo.step2Body', vars),
                check: {
                    question: t(pack, 'demo.check2Question'),
                    options: tList(pack, 'demo.check2Options'),
                    correct: 1,
                    right: t(pack, 'demo.check2Right'),
                    wrong: t(pack, 'demo.check2Wrong'),
                },
            },
            { title: t(pack, 'demo.step3Title'), body: t(pack, 'demo.step3Body', vars) },
        ],
        closing: t(pack, 'demo.closing'),
        simpler: tList(pack, 'demo.simplerLines'),
        example: {
            title: t(pack, 'demo.exampleTitle'),
            intro: t(pack, 'demo.exampleIntro'),
            steps: tList(pack, 'demo.exampleSteps'),
        },
    };
}

// A live reply arrives as prose; its paragraphs become the steps the screen reveals
// one at a time, so the gating works the same as in demo mode.
export function splitIntoSteps(text) {
    const paragraphs = String(text)
        .split(/\n{2,}/)
        .map((part) => part.trim())
        .filter(Boolean);
    return paragraphs.length ? paragraphs : [String(text).trim()];
}
