// تقدمي: what the exercise log on this device actually says.
//
// Local only. No request leaves the phone for this screen; the numbers come from the
// rounds the student finished and the levels they reached.
import { el, clear, append } from '../dom.js';
import { subjectLabel } from '../i18n.js';
import { progressSummary } from '../progress.js';
import { startExercisesWith } from './exercises.js';

function statCard(t, title, value, note) {
    return el(
        'div',
        { class: 'ml-stat' },
        el('p', { class: 'ml-stat-title', text: title }),
        el('p', { class: 'ml-stat-value', text: value }),
        note ? el('p', { class: 'ml-hint', text: note }) : null,
    );
}

export function mountProgress(root, ctx) {
    const { state, t, go } = ctx;
    const pack = state.pack();
    const summary = progressSummary(state.profile.exerciseLog, state.profile.levels, Date.now());

    clear(root);
    const wrap = el('div', { class: 'ml-block' });
    wrap.append(el('h2', { class: 'ml-h2', text: t('progress.title') }));
    wrap.append(el('p', { class: 'ml-p', text: t('progress.intro') }));

    if (!summary.rounds) {
        wrap.append(
            el(
                'div',
                { class: 'ml-panel' },
                el('p', { class: 'ml-p', text: t('progress.empty') }),
                el(
                    'div',
                    { class: 'ml-actions' },
                    el('button', {
                        type: 'button',
                        class: 'ml-btn is-primary',
                        text: t('progress.emptyCta'),
                        onClick: () => go('/exercises'),
                    }),
                ),
            ),
        );
        append(root, [wrap]);
        return;
    }

    const percent = Math.round(summary.accuracy * 100);
    wrap.append(
        el(
            'div',
            { class: 'ml-stats' },
            statCard(
                t,
                t('progress.streakTitle'),
                summary.streak ? t('progress.streakValue', { n: summary.streak }) : t('progress.streakNone'),
                null,
            ),
            statCard(t, t('progress.pointsTitle'), t('progress.pointsValue', { n: summary.points }), t('progress.pointsNote')),
        ),
    );

    wrap.append(
        el('h3', { class: 'ml-step-title', text: t('progress.totalTitle') }),
        el('p', { class: 'ml-p', text: t('progress.totalBody', { answers: summary.answers, correct: summary.correct, percent }) }),
    );

    wrap.append(el('h3', { class: 'ml-step-title', text: t('progress.subjectsTitle') }));
    for (const entry of summary.subjects) {
        const name = subjectLabel(pack, entry.subject) || entry.subject;
        const row = el('div', { class: 'ml-subject' });
        row.append(
            el(
                'div',
                { class: 'ml-subject-head' },
                el('span', { class: 'ml-subject-name', text: name }),
                el('span', { class: 'ml-badge', text: t(`progress.bands.${entry.band}`) }),
            ),
            el(
                'div',
                { class: 'ml-meter', role: 'img', 'aria-label': t('progress.accuracy', { correct: entry.correct, total: entry.total }) },
                el('span', { class: `ml-meter-fill is-${entry.band}`, style: `width:${Math.round(entry.accuracy * 100)}%` }),
            ),
            el('p', { class: 'ml-hint', text: `${t('progress.accuracy', { correct: entry.correct, total: entry.total })} · ${t(entry.rounds === 1 ? 'progress.roundsOne' : 'progress.rounds', { n: entry.rounds })}${entry.level ? ` · ${t('progress.levelLine', { n: entry.level })}` : ''}` }),
        );
        wrap.append(row);
    }

    if (summary.strengths.length) {
        wrap.append(el('h3', { class: 'ml-step-title', text: t('progress.strengthsTitle') }));
        wrap.append(el('p', { class: 'ml-p', text: summary.strengths.map((entry) => subjectLabel(pack, entry.subject)).join('، ') }));
    }

    wrap.append(el('h3', { class: 'ml-step-title', text: t('progress.weaknessesTitle') }));
    wrap.append(
        el(
            'p',
            { class: 'ml-p' },
            summary.weaknesses.length
                ? summary.weaknesses.map((entry) => subjectLabel(pack, entry.subject)).join('، ')
                : t('progress.noWeak'),
        ),
    );

    if (summary.focus) {
        const focus = summary.focus;
        const name = subjectLabel(pack, focus.subject) || focus.subject;
        wrap.append(
            el(
                'div',
                { class: 'ml-panel' },
                el('p', { class: 'ml-hint', text: t('progress.focusTitle') }),
                el('p', { class: 'ml-p', text: t('progress.focusBody', { subject: name, correct: focus.correct, total: focus.total }) }),
                el(
                    'div',
                    { class: 'ml-actions' },
                    el('button', {
                        type: 'button',
                        class: 'ml-btn is-primary',
                        text: t('progress.focusCta', { subject: name }),
                        onClick: () => {
                            startExercisesWith(focus.subject);
                            go('/exercises');
                        },
                    }),
                ),
            ),
        );
    }

    append(root, [wrap]);
}
