// The review pack: the prompt that asks the tutor to read a document, the parser that
// trusts only what it can check, and the sample shown when there is no server.
//
// Everything here is pure, so it runs in the tests without a browser.
import { config } from './config.js';
import { raw, translateRaw, stageLabel, gradeLabel, subjectLabel } from './i18n.js';

export function reviewPrompt(pack, profile, subjectId) {
    return translateRaw(pack, 'aiPrompt.review', {
        language: pack._meta.native,
        languageCode: pack._meta.bcp47,
        stage: stageLabel(pack, profile.stage),
        grade: gradeLabel(pack, profile.stage, profile.grade),
        subject: subjectId ? subjectLabel(pack, subjectId) : '',
        summaryPoints: config.review.summaryPoints,
        cards: config.review.cardCount,
        quiz: config.review.quizCount,
    });
}

// What the student's side of the conversation says. The pages travel as images beside
// it, so the model knows how many there are and what to do with them.
export function reviewRequest(pack, pages) {
    return translateRaw(pack, 'aiPrompt.reviewAsk', { pages });
}

function cleanLine(value, max) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function cleanCard(item) {
    if (!item || typeof item !== 'object') return null;
    const front = cleanLine(item.front, 300);
    const back = cleanLine(item.back, 600);
    return front && back ? { front, back } : null;
}

function cleanQuestion(item) {
    if (!item || typeof item !== 'object') return null;
    const question = cleanLine(item.question, 400);
    const options = Array.isArray(item.options)
        ? item.options.map((option) => cleanLine(option, 200)).filter(Boolean).slice(0, 4)
        : [];
    const correct = Number(item.correct);
    if (!question || options.length < 2) return null;
    if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) return null;
    return { question, options, correct, why: cleanLine(item.why, 500) };
}

// Models wrap JSON in prose or fences often enough that the object is found, not
// assumed. Anything malformed is dropped item by item rather than failing the whole
// pack, and a pack with nothing usable in it is a failure.
export function parseReview(text) {
    const source = String(text || '');
    const start = source.indexOf('{');
    const end = source.lastIndexOf('}');
    if (start === -1 || end <= start) return null;

    let parsed;
    try {
        parsed = JSON.parse(source.slice(start, end + 1));
    } catch {
        return null;
    }
    if (!parsed || typeof parsed !== 'object') return null;

    const summary = Array.isArray(parsed.summary)
        ? parsed.summary.map((line) => cleanLine(line, 400)).filter(Boolean).slice(0, 8)
        : [];
    const flashcards = Array.isArray(parsed.flashcards)
        ? parsed.flashcards.map(cleanCard).filter(Boolean).slice(0, 12)
        : [];
    const quiz = Array.isArray(parsed.quiz) ? parsed.quiz.map(cleanQuestion).filter(Boolean).slice(0, 8) : [];

    if (!summary.length && !flashcards.length && !quiz.length) return null;
    return { summary, flashcards, quiz };
}

// The sample a student sees when the server is not there. It is labelled as a sample on
// screen and never claims to be about the file they picked.
export function demoReview(pack) {
    const sample = raw(pack, 'review.demo');
    if (!sample || typeof sample !== 'object') return null;
    const summary = Array.isArray(sample.summary) ? sample.summary.filter((line) => typeof line === 'string' && line.trim()) : [];
    const flashcards = Array.isArray(sample.flashcards) ? sample.flashcards.map(cleanCard).filter(Boolean) : [];
    const quiz = Array.isArray(sample.quiz) ? sample.quiz.map(cleanQuestion).filter(Boolean) : [];
    if (!summary.length && !flashcards.length && !quiz.length) return null;
    return { summary, flashcards, quiz };
}

// How many pages a picked set of files will send, so the screen can say it before the
// student waits.
export function pageBudget(fileCount) {
    return Math.min(fileCount, config.review.maxPages);
}
