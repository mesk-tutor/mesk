// تقرير ولي الأمر: the last seven days, in plain numbers a parent can read.
//
// Everything comes from the exercise log on this device. No request leaves the phone
// and no AI is involved: the numbers are cheaper and say more than a written summary.
import { el, clear, append } from '../dom.js';
import { subjectLabel } from '../i18n.js';
import { weeklyReport } from '../progress.js';

function stat(t, title, value) {
    return el(
        'div',
        { class: 'ml-stat' },
        el('p', { class: 'ml-stat-title', text: title }),
        el('p', { class: 'ml-stat-value', text: value }),
    );
}

export function mountParent(root, ctx) {
    const { state, t, go } = ctx;
    // A parent may be reading in a different interface language: the report follows the
    // language the explanations are in, because that is the household's language.
    const pack = state.explainPack();
    const report = weeklyReport(state.profile.exerciseLog, state.profile.levels, Date.now());
    const percent = Math.round(report.accuracy * 100);

    clear(root);
    const wrap = el('div', { class: 'ml-block' });
    wrap.append(el('h2', { class: 'ml-h2', text: t('parent.title') }));
    wrap.append(el('p', { class: 'ml-p', text: t('parent.intro') }));
    wrap.append(el('p', { class: 'ml-hint', text: t('parent.week') }));

    if (!report.rounds) {
        wrap.append(
            el(
                'div',
                { class: 'ml-panel' },
                el('p', { class: 'ml-p', text: t('parent.empty') }),
                el(
                    'div',
                    { class: 'ml-actions' },
                    el('button', { type: 'button', class: 'ml-btn is-primary', text: t('parent.cta'), onClick: () => go('/exercises') }),
                ),
            ),
        );
        append(root, [wrap]);
        return;
    }

    wrap.append(
        el(
            'div',
            { class: 'ml-stats' },
            stat(t, t('parent.daysStudied'), t('parent.daysValue', { n: report.daysStudied })),
            stat(t, t('parent.rounds'), t('progress.rounds', { n: report.rounds })),
        ),
    );
    wrap.append(
        el(
            'div',
            { class: 'ml-stats' },
            stat(t, t('parent.answers'), t('progress.pointsValue', { n: report.answers })),
            stat(t, t('parent.accuracy'), t('parent.percent', { n: percent })),
        ),
    );

    if (report.subjects.length) {
        wrap.append(el('h3', { class: 'ml-step-title', text: t('parent.subjectsTitle') }));
        for (const entry of report.subjects) {
            const name = subjectLabel(pack, entry.subject) || entry.subject;
            const row = el('div', { class: 'ml-subject' });
            row.append(
                el(
                    'div',
                    { class: 'ml-subject-head' },
                    el('span', { class: 'ml-subject-name', text: name }),
                    el('span', { class: 'ml-badge', text: t('progress.levelLine', { n: entry.level || 0 }) }),
                ),
                el(
                    'div',
                    { class: 'ml-meter', role: 'img', 'aria-label': t('parent.subjectLine', { subject: name, correct: entry.correct, total: entry.total }) },
                    el('span', { class: `ml-meter-fill is-${entry.accuracy >= 0.7 ? 'strong' : entry.accuracy >= 0.4 ? 'ok' : 'weak'}`, style: `width:${Math.round(entry.accuracy * 100)}%` }),
                ),
                el('p', { class: 'ml-hint', text: t('parent.subjectLine', { subject: name, correct: entry.correct, total: entry.total }) }),
            );
            wrap.append(row);
        }
    }

    const focus = report.focus;
    wrap.append(el('h3', { class: 'ml-step-title', text: t('parent.encourageTitle') }));
    wrap.append(
        el(
            'p',
            { class: 'ml-p' },
            focus
                ? t('parent.encourageLow', {
                      subject: subjectLabel(pack, focus.subject),
                      correct: focus.correct,
                      total: focus.total,
                  })
                : t('parent.encourageGood', { subject: subjectLabel(pack, (report.subjects[0] || {}).subject || '') }),
        ),
    );

    wrap.append(
        el(
            'div',
            { class: 'ml-panel' },
            el('p', { class: 'ml-hint', text: t('parent.noteTitle') }),
            el('p', { class: 'ml-p', text: t('parent.noteBody') }),
        ),
    );

    append(root, [wrap]);
}
