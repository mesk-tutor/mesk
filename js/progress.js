// The progress screen's arithmetic: what the stored exercise log actually says.
//
// Local only, no network and no AI. Pure functions so the tests can call them with a
// fixed clock.
const DAY_MS = 24 * 60 * 60 * 1000;

function shiftDays(date, delta) {
    const next = new Date(date.getTime());
    next.setDate(next.getDate() + delta);
    return next;
}

// A day key in the student's own timezone, so "today" means their today.
function dayKey(time) {
    const date = new Date(time);
    return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function rounds(log) {
    return Array.isArray(log) ? log.filter((round) => round && typeof round === 'object') : [];
}

// Per subject: how many rounds, how many answers, and how many were right.
export function subjectStats(log, levels) {
    const bySubject = new Map();
    for (const round of rounds(log)) {
        const subject = typeof round.subject === 'string' ? round.subject : '';
        if (!subject) continue;
        const entry = bySubject.get(subject) || { subject, rounds: 0, correct: 0, total: 0 };
        entry.rounds += 1;
        entry.correct += Math.max(0, Number(round.correct) || 0);
        entry.total += Math.max(0, Number(round.total) || 0);
        bySubject.set(subject, entry);
    }

    return [...bySubject.values()]
        .map((entry) => {
            const accuracy = entry.total ? entry.correct / entry.total : 0;
            const level = levels && Number(levels[entry.subject]) ? Number(levels[entry.subject]) : 0;
            return {
                ...entry,
                accuracy,
                level,
                // Below four answers a subject is still being measured, whatever the
                // percentage says; calling it a strength then would be luck, not evidence.
                band: entry.total < 4 ? 'early' : accuracy >= 0.7 ? 'strong' : accuracy >= 0.4 ? 'ok' : 'weak',
            };
        })
        .sort((a, b) => b.total - a.total);
}

// Days in a row with at least one finished round. A streak that ends yesterday still
// counts today, because the student has the whole day to keep it.
export function streakDays(log, now) {
    const days = new Set(rounds(log).filter((round) => Number(round.at)).map((round) => dayKey(round.at)));
    if (!days.size) return 0;

    let cursor = new Date(Number(now) || Date.now());
    if (!days.has(dayKey(cursor.getTime()))) {
        cursor = shiftDays(cursor, -1);
        if (!days.has(dayKey(cursor.getTime()))) return 0;
    }

    let count = 0;
    while (days.has(dayKey(cursor.getTime()))) {
        count += 1;
        cursor = shiftDays(cursor, -1);
    }
    return count;
}

// Points are deliberately simple enough to explain on screen: ten for every right
// answer, fifteen for every day in the streak.
export function points(log, now) {
    const correct = rounds(log).reduce((sum, round) => sum + Math.max(0, Number(round.correct) || 0), 0);
    return correct * 10 + streakDays(log, now) * 15;
}

export function progressSummary(log, levels, now) {
    const list = rounds(log);
    const subjects = subjectStats(list, levels);
    const answers = subjects.reduce((sum, entry) => sum + entry.total, 0);
    const correct = subjects.reduce((sum, entry) => sum + entry.correct, 0);
    const measured = subjects.filter((entry) => entry.band !== 'early');
    const strengths = measured.filter((entry) => entry.band === 'strong').sort((a, b) => b.accuracy - a.accuracy);
    const weaknesses = measured.filter((entry) => entry.band === 'weak').sort((a, b) => a.accuracy - b.accuracy);
    return {
        rounds: list.length,
        answers,
        correct,
        accuracy: answers ? correct / answers : 0,
        streak: streakDays(list, now),
        points: points(list, now),
        subjects,
        strengths,
        weaknesses,
        // The subject worth opening next: the weakest measured one, otherwise the one
        // with the fewest answers so far.
        focus: (weaknesses[0] || subjects.slice().sort((a, b) => a.total - b.total)[0]) || null,
    };
}

// ---- the weekly report a parent reads -------------------------------------
// Last seven days, ending today. Same log, no network, and no AI: the numbers say more
// than a written summary would, and they cost nothing.
export function weeklyReport(log, levels, now) {
    const end = new Date(Number(now) || Date.now());
    const start = shiftDays(end, -6);
    start.setHours(0, 0, 0, 0);
    const from = start.getTime();

    const week = rounds(log).filter((round) => Number(round.at) >= from && Number(round.at) <= end.getTime() + DAY_MS);
    const days = new Set(week.map((round) => dayKey(round.at)));
    const subjects = subjectStats(week, levels).map((entry) => ({
        subject: entry.subject,
        correct: entry.correct,
        total: entry.total,
        accuracy: entry.accuracy,
        level: entry.level,
    }));
    const answers = subjects.reduce((sum, entry) => sum + entry.total, 0);
    const correct = subjects.reduce((sum, entry) => sum + entry.correct, 0);

    return {
        daysStudied: days.size,
        rounds: week.length,
        answers,
        correct,
        accuracy: answers ? correct / answers : 0,
        streak: streakDays(log, end.getTime()),
        subjects,
        // The subject to work on: the weakest with enough answers this week.
        focus: subjects.filter((entry) => entry.total >= 4).sort((a, b) => a.accuracy - b.accuracy)[0] || null,
    };
}

export { DAY_MS };
