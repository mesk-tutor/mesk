// Tests for the client logic that runs without a browser: the demo tutor, the
// exercise parsing, the fallback policy, the prompts, and a scan that proves no key
// or provider address reaches the app.
//
//   node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { demoReply, demoQuestion, demoExercises, parseQuestions, shouldFallBack, systemPrompt, exercisesPrompt, splitIntoSteps } from '../js/tutor.js';
import { config } from '../js/config.js';
import { parseReview, demoReview, reviewPrompt } from '../js/review.js';
import { progressSummary, streakDays, subjectStats, points, weeklyReport } from '../js/progress.js';
import arEG from '../i18n/ar-EG.js';
import ar from '../i18n/ar.js';
import en from '../i18n/en.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const profile = { stage: 'prep', grade: '1', subjects: ['math'] };

test('the demo tutor explains in steps, with a check after the first two', () => {
    const reply = demoReply(arEG, { question: 'ما مساحة المستطيل؟', subject: 'رياضيات', grade: 'الأول الإعدادي' }, 'flow');
    assert.equal(reply.kind, 'explain');
    assert.equal(reply.steps.length, 3);
    assert.equal(reply.steps.filter((step) => step.check).length, 2);
    assert.ok(reply.closing.length > 0);
    assert.equal(reply.simpler.length, 3);
    assert.ok(reply.example.steps.length >= 3);
    // Every check question names the right option and explains both outcomes.
    for (const step of reply.steps.filter((item) => item.check)) {
        assert.ok(step.check.options.length >= 3);
        assert.ok(step.check.correct >= 0 && step.check.correct < step.check.options.length);
        assert.ok(step.check.right.length > 0 && step.check.wrong.length > 0);
    }
    // The student's own words are echoed untouched.
    assert.ok(reply.steps[0].body.includes('ما مساحة المستطيل؟'));
});

test('the demo tutor refuses off-topic talk and says when it is unsure', () => {
    const decline = demoReply(arEG, { question: 'مين كسب الماتش؟', subject: '', grade: '' }, 'offTopic');
    assert.equal(decline.kind, 'decline');
    assert.ok(decline.body.length > 0);

    const unsure = demoReply(arEG, { question: 'إيه آخر تعديل في المنهج؟', subject: '', grade: '' }, 'unsure');
    assert.equal(unsure.kind, 'unsure');
    assert.ok(unsure.body.length > 0);
});

test('the demo questions exist in every language', () => {
    for (const pack of [arEG, en]) {
        const questions = demoExercises(pack);
        assert.equal(questions.length, 5);
        for (const question of questions) {
            assert.equal(question.options.length, 4);
            assert.ok(question.correct >= 0 && question.correct < 4);
            assert.ok(question.why.length > 0);
            assert.ok(question.level >= 1 && question.level <= 3);
        }
    }
    assert.notEqual(demoQuestion(arEG, 'flow'), demoQuestion(en, 'flow'));
});

test('exercise parsing survives prose and code fences, and drops broken items', () => {
    const good = [
        { question: 'What is 2 + 2?', options: ['3', '4', '5', '6'], correct: 1, why: 'Two and two make four.', level: 1 },
        { question: 'What is 3 x 3?', options: ['6', '8', '9', '12'], correct: 2, why: 'Three threes are nine.', level: 2 },
    ];
    const wrapped = 'Here you go:\n```json\n' + JSON.stringify(good) + '\n```\nHope that helps.';
    const parsed = parseQuestions(wrapped, 5);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[1].correct, 2);

    const broken = JSON.stringify([{ question: 'no options' }, { question: 'bad index', options: ['a', 'b'], correct: 5 }, good[0]]);
    assert.equal(parseQuestions(broken, 5).length, 1);

    assert.equal(parseQuestions('no json at all', 5), null);
    assert.equal(parseQuestions('[{"question": "x"', 5), null);
    // A cap is honoured.
    const many = JSON.stringify(Array.from({ length: 9 }, () => good[0]));
    assert.equal(parseQuestions(many, 5).length, 5);
});

test('only an unreachable or unconfigured server falls back to the demo tutor', () => {
    assert.equal(shouldFallBack('network'), true);
    assert.equal(shouldFallBack('not_configured'), true);
    for (const code of ['rate_limited', 'too_large', 'timeout', 'server_error', 'bad_request', 'auth', 'empty']) {
        assert.equal(shouldFallBack(code), false, `${code} must be shown, not hidden by a fallback`);
    }
});

test('the prompts name the explanation language and its code', () => {
    const english = systemPrompt(en, profile, 'math');
    assert.match(english, /Reply in English, language code en/);
    assert.match(english, /Every word of your reply must be in that language/);

    const arabic = systemPrompt(arEG, profile, 'math');
    assert.match(arabic, /language code ar-EG/);

    const exercises = exercisesPrompt(arEG, profile, 'math', 2);
    assert.match(exercises, /language code ar-EG/);
    // Model instructions keep Latin digits: an Arabic-Indic zero in "0-based index"
    // is a real source of misreading for a model.
    assert.match(exercises, /level 2 out of 3/);
    assert.match(exercises, /exactly 5 objects/);
    assert.match(exercises, /0-based index/);
});

test('a live reply is split into the steps the screen reveals one by one', () => {
    assert.deepEqual(splitIntoSteps('one\n\ntwo\n\nthree'), ['one', 'two', 'three']);
    assert.deepEqual(splitIntoSteps('single'), ['single']);
});

test('no key, secret or provider address reaches the client', () => {
    const files = [];
    const walk = (dir) => {
        for (const name of readdirSync(dir)) {
            const full = path.join(dir, name);
            if (statSync(full).isDirectory()) walk(full);
            else if (/\.(js|html|css|webmanifest|svg)$/.test(name)) files.push(full);
        }
    };
    for (const dir of ['js', 'i18n', 'icons']) walk(path.join(ROOT, dir));
    files.push(path.join(ROOT, 'index.html'), path.join(ROOT, 'app.css'), path.join(ROOT, 'sw.js'), path.join(ROOT, 'manifest.webmanifest'));

    const providerHosts = /(?:api\.openai\.com|generativelanguage\.googleapis\.com|api\.anthropic\.com|api\.groq\.com|openrouter\.ai)/i;
    const keyShapes = /(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,})/;
    const envNames = /AI_API_KEY|GEMINI_BASE_URL|OPENAI_API_KEY/;

    for (const file of files) {
        const text = readFileSync(file, 'utf8');
        const name = path.relative(ROOT, file);
        assert.doesNotMatch(text, providerHosts, `${name} names a provider host`);
        assert.doesNotMatch(text, keyShapes, `${name} looks like it holds a key`);
        assert.doesNotMatch(text, envNames, `${name} reads a server environment variable`);
    }
});

test('the legal pages show the contact address as a mail link, built from config', () => {
    // The screen reads the address from config and makes the link; no screen or pack
    // repeats the address itself.
    const legal = readFileSync(path.join(ROOT, 'js/screens/legal.js'), 'utf8');
    assert.ok(legal.includes('config.contact.email'), 'the legal screen does not read the address from config');
    assert.ok(legal.includes('mailto:'), 'the legal screen does not build a mail link');
    assert.match(config.contact.email, /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i);
});

test('the app asks the server for its default model', async () => {
    // The model id lives in config.js and travels with every request, so a host with
    // only a key works. The server's AI_MODEL still wins over it.
    assert.ok(typeof config.ai.model === 'string' && config.ai.model.trim().length > 0);

    const sent = [];
    const realFetch = globalThis.fetch;
    const realWindow = globalThis.window;
    globalThis.window = { setTimeout, clearTimeout };
    globalThis.fetch = async (url, options) => {
        sent.push(JSON.parse(options.body));
        return { ok: true, json: async () => ({ text: 'ok' }) };
    };
    try {
        const { askTutor } = await import('../js/tutor.js');
        const result = await askTutor({ system: 's', messages: [{ role: 'user', content: 'q' }] });
        assert.equal(result.ok, true);
    } finally {
        globalThis.fetch = realFetch;
        if (realWindow === undefined) delete globalThis.window;
        else globalThis.window = realWindow;
    }
    assert.equal(sent.length, 1);
    assert.equal(sent[0].model, config.ai.model);
});

test('the name lives in the packs, and the tutor introduces itself with it', () => {
    // One name key per language: Arabic from the pack, English exactly "mesk".
    for (const pack of [arEG, ar, en]) {
        assert.ok(typeof pack.app.name === 'string' && pack.app.name.trim().length > 0);
    }
    assert.equal(en.app.name, 'mesk');

    // The prompt gets the name from the pack, so the tutor says who it is without the
    // name being written into any code.
    for (const pack of [arEG, ar, en]) {
        assert.ok(systemPrompt(pack, profile, 'math').includes(pack.app.name), 'the prompt names the tutor');
    }

    // No file carries the name outside the packs: the title comes from the pack, and
    // the styles and the service worker say nothing about the app's name.
    for (const file of ['index.html', 'app.css', 'sw.js']) {
        assert.doesNotMatch(readFileSync(path.join(ROOT, file), 'utf8'), /مسك|Mesk/, `${file} carries the app's name`);
    }
    assert.match(readFileSync(path.join(ROOT, 'index.html'), 'utf8'), /<title><\/title>/);
    assert.equal(JSON.parse(readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8')).short_name, 'mesk');
});

test('the documentation an operator needs matches the server', () => {
    // The README is part of the contract for whoever runs this: the two counters, the
    // proxy switch, the daily cap, and the honest note about where they are counted.
    const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    for (const token of ['TRUST_PROXY', 'DAILY_REQUEST_CAP', 'RATE_IP_LIMIT', 'PROVIDER_COOLDOWN_SECONDS']) {
        assert.ok(readme.includes(token), `the README does not mention ${token}`);
    }
    assert.match(readme, /الذاكرة/, 'the README must say the counters live in memory');
    assert.match(readme, /Redis/, 'the README must say how to move to a shared store');

    // The changelog records the version the app reports.
    const changelog = readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
    assert.ok(changelog.includes(`## [${config.version}]`), 'the changelog has no entry for this version');

    // The service worker's cache name moves with the shell, so an old copy is dropped.
    assert.match(readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), /const CACHE = 'mesk-shell-v\d+';/);
});

test('every user-facing string lives in the language packs', () => {    // A quick guard against text creeping into the screens: the only Arabic or Latin
    // prose allowed in js/ is in comments, so strip comments before scanning.
    const strip = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const arabic = /[\u0600-\u06FF]{3,}/;
    for (const dir of ['js', 'js/screens']) {
        for (const name of readdirSync(path.join(ROOT, dir))) {
            if (!name.endsWith('.js')) continue;
            const text = strip(readFileSync(path.join(ROOT, dir, name), 'utf8'));
            assert.doesNotMatch(text, arabic, `${dir}/${name} contains Arabic outside comments`);
        }
    }
});

// ---- stage 3: the review pack -------------------------------------------------

test('a review reply is read as a pack, and nothing unusable is kept', () => {
    const good = JSON.stringify({
        summary: ['  line one  ', 'line two'],
        flashcards: [{ front: 'q', back: 'a' }, { front: 'no answer' }, null],
        quiz: [
            { question: 'q1', options: ['a', 'b', 'c', 'd'], correct: 2, why: 'because' },
            { question: 'q2', options: ['a', 'b'], correct: 5 },
        ],
    });
    const pack = parseReview('Here you go:\n```json\n' + good + '\n```');
    assert.equal(pack.summary.length, 2);
    assert.equal(pack.summary[0], 'line one');
    assert.equal(pack.flashcards.length, 1);
    assert.equal(pack.quiz.length, 1, 'a question with an impossible answer index is dropped');
    assert.equal(pack.quiz[0].correct, 2);

    assert.equal(parseReview('no json here'), null);
    assert.equal(parseReview('{"summary": [], "flashcards": [], "quiz": []}'), null);
    assert.equal(parseReview('{"summary": "not a list"}'), null);
});

test('every language has a labelled sample for the review screen', () => {
    for (const pack of [arEG, ar, en]) {
        const sample = demoReview(pack);
        assert.ok(sample, 'the pack has no usable review sample');
        assert.ok(sample.summary.length >= 2);
        assert.ok(sample.flashcards.length >= 2);
        assert.ok(sample.quiz.length >= 1);
        for (const question of sample.quiz) {
            assert.ok(question.options.length >= 2);
            assert.ok(question.correct >= 0 && question.correct < question.options.length);
            assert.ok(question.why.length > 0);
        }
    }
});

test('the review prompt names the language, the code and the counts', () => {
    const prompt = reviewPrompt(en, profile, 'math');
    assert.ok(prompt.includes('English'));
    assert.ok(prompt.includes('language code en'));
    assert.ok(prompt.includes(String(config.review.summaryPoints)));
    assert.ok(prompt.includes(String(config.review.cardCount)));
    assert.ok(prompt.includes(String(config.review.quizCount)));
    assert.ok(prompt.includes('JSON'));
});

test('the new screens exist in every language with the same keys', () => {
    const shape = (node) => Object.keys(node).sort().join(',');
    for (const section of ['review', 'progress']) {
        const reference = shape(en[section]);
        for (const pack of [arEG, ar]) {
            assert.equal(shape(pack[section]), reference, `${section} keys differ between languages`);
        }
    }
    for (const pack of [arEG, ar, en]) {
        for (const key of ['title', 'pick', 'thinking', 'demoBadge', 'summaryTitle', 'cardsTitle', 'quizTitle']) {
            assert.ok(pack.review[key], `review.${key} is empty in ${pack._meta.code}`);
        }
        for (const key of ['title', 'empty', 'streakTitle', 'pointsTitle', 'subjectsTitle', 'bands']) {
            assert.ok(pack.progress[key], `progress.${key} is empty in ${pack._meta.code}`);
        }
    }
});

// ---- stage 3: the progress numbers --------------------------------------------

const round = (daysAgo, correct, total, subject = 'math') => ({
    at: new Date(2026, 11, 18, 12, 0, 0).getTime() - daysAgo * 24 * 60 * 60 * 1000,
    subject,
    correct,
    total,
    level: 2,
    demo: false,
});
const NOW = new Date(2026, 11, 18, 20, 0, 0).getTime();

test('a subject is only called strong or weak once there are answers behind it', () => {
    const early = subjectStats([round(1, 2, 2)], { math: 3 });
    assert.equal(early[0].band, 'early', 'two answers is not evidence yet');
    assert.equal(early[0].level, 3);

    const strong = subjectStats([round(1, 4, 5), round(2, 5, 5)], {});
    assert.equal(strong[0].band, 'strong');
    assert.equal(strong[0].total, 10);

    const weak = subjectStats([round(1, 1, 5), round(2, 1, 5)], {});
    assert.equal(weak[0].band, 'weak');

    const ok = subjectStats([round(1, 3, 5), round(2, 3, 5)], {});
    assert.equal(ok[0].band, 'ok');
});

test('the streak counts back from today or yesterday and stops at a gap', () => {
    assert.equal(streakDays([], NOW), 0);
    assert.equal(streakDays([round(0, 1, 1), round(1, 1, 1), round(2, 1, 1)], NOW), 3);
    assert.equal(streakDays([round(1, 1, 1), round(2, 1, 1)], NOW), 2, 'yesterday still counts today');
    assert.equal(streakDays([round(2, 1, 1), round(3, 1, 1)], NOW), 0, 'a missed day ends it');
    assert.equal(streakDays([round(0, 1, 1), round(0, 1, 1)], NOW), 1, 'two rounds in one day is one day');
});

test('points are the ones the screen promises', () => {
    assert.equal(points([], NOW), 0);
    assert.equal(points([round(0, 3, 5)], NOW), 3 * 10 + 15);
    assert.equal(points([round(0, 2, 5), round(1, 2, 5)], NOW), 4 * 10 + 2 * 15);
});

test('the summary points at the weakest subject that has enough answers', () => {
    const log = [round(0, 4, 5, 'math'), round(0, 1, 5, 'science'), round(0, 2, 2, 'english')];
    const summary = progressSummary(log, { math: 3, science: 1 }, NOW);
    assert.equal(summary.rounds, 3);
    assert.equal(summary.answers, 12);
    assert.equal(summary.strengths[0].subject, 'math');
    assert.equal(summary.focus.subject, 'science', 'english has too few answers to be judged');
    assert.equal(summary.accuracy, 7 / 12);
});

// ---- the parent report --------------------------------------------------------

test('the weekly report counts the last seven days and nothing older', () => {
    const log = [
        round(0, 4, 5, 'math'),
        round(1, 2, 5, 'science'),
        round(2, 5, 5, 'math'),
        round(6, 3, 5, 'science'),
        round(9, 5, 5, 'math'),
    ];
    const report = weeklyReport(log, { math: 3 }, NOW);
    assert.equal(report.rounds, 4, 'the ninth-day round is not in this week');
    assert.equal(report.answers, 20);
    assert.equal(report.correct, 14);
    assert.equal(report.daysStudied, 4);
    assert.equal(report.subjects.length, 2);
    assert.equal(report.streak, 3, 'the streak still counts the whole log, and stops at the gap');
});

test('the weekly report points a parent at the subject that needs work', () => {
    const report = weeklyReport([round(0, 1, 5, 'science'), round(0, 5, 5, 'math'), round(0, 2, 2, 'english')], {}, NOW);
    assert.equal(report.focus.subject, 'science', 'english has too few answers to judge this week');
    assert.equal(report.focus.total, 5);
});

test('an empty week says so instead of showing zeroes', () => {
    const report = weeklyReport([round(20, 5, 5, 'math')], {}, NOW);
    assert.equal(report.rounds, 0);
    assert.equal(report.daysStudied, 0);
    assert.equal(report.focus, null);
});
