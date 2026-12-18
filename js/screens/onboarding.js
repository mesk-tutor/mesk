import { el, clear, append } from '../dom.js';
import { LOCALES, tList, tRecord, stageLabel, gradeLabel } from '../i18n.js';

const STAGES = ['primary', 'prep', 'secondary', 'university'];
const TOTAL = 5;

// The step he is on. It survives a redraw, such as a language switch mid-flow.
let step = 0;

export function resetOnboarding() {
    step = 0;
}

function optionCard({ name, note, badge, chosen, onPick }) {
    return el(
        'button',
        { type: 'button', class: `ml-option${chosen ? ' is-chosen' : ''}`, 'aria-pressed': chosen ? 'true' : 'false', onClick: onPick },
        el('span', { class: 'ml-option-name', text: name }),
        badge ? el('span', { class: 'ml-option-badge', text: badge }) : null,
        note ? el('span', { class: 'ml-option-note', text: note }) : null,
        el('span', { class: 'ml-option-mark', 'aria-hidden': 'true', text: chosen ? '✓' : '' }),
    );
}

export function mountOnboarding(root, ctx) {
    const { state, t, go } = ctx;

    function paint() {
        clear(root);
        const pack = state.pack();
        const profile = state.profile;
        const uiName = LOCALES.find((item) => item._meta.code === profile.uiLang)._meta.name;
        const explainName = LOCALES.find((item) => item._meta.code === profile.explainLang)._meta.name;

        const summary = () =>
            el(
                'div',
                { class: 'ml-block' },
                el('h2', { class: 'ml-h2', text: t('onboarding.summaryTitle') }),
                el('p', { class: 'ml-p', text: t('onboarding.summaryBody', { uiLang: uiName, explainLang: explainName, grade: gradeLabel(pack, profile.stage, profile.grade) }) }),
                el(
                    'div',
                    { class: 'ml-actions' },
                    el('button', { type: 'button', class: 'ml-btn is-primary', text: t('onboarding.summaryCta'), onClick: () => go('/ask') }),
                    el('button', {
                        type: 'button',
                        class: 'ml-btn',
                        text: t('settings.resetOnboarding'),
                        onClick: () => {
                            step = 0;
                            state.patch({ onboarded: false });
                            paint();
                        },
                    }),
                ),
            );

        if (profile.onboarded) {
            append(root, [summary()]);
            return;
        }

        if (step >= TOTAL) {
            append(root, [summary()]);
            return;
        }

        const body = [];
        body.push(el('p', { class: 'ml-eyebrow', text: t('common.stepOf', { n: step + 1, total: TOTAL }) }));
        body.push(
            el(
                'div',
                { class: 'ml-dots', 'aria-hidden': 'true' },
                Array.from({ length: TOTAL }, (_, index) => el('span', { class: `ml-dot${index <= step ? ' is-on' : ''}` })),
            ),
        );

        if (step === 0) {
            body.push(el('h2', { class: 'ml-h2', text: t('onboarding.stepLanguageTitle') }));
            body.push(el('p', { class: 'ml-p', text: t('onboarding.stepLanguageHelp') }));
            body.push(
                el(
                    'div',
                    { class: 'ml-options' },
                    LOCALES.map((item) =>
                        optionCard({
                            name: item._meta.native,
                            note: item._meta.name === item._meta.native ? '' : item._meta.name,
                            badge: item._meta.dir === 'rtl' ? 'RTL' : 'LTR',
                            chosen: profile.uiLang === item._meta.code,
                            onPick: () => {
                                state.patch({ uiLang: item._meta.code, explainLang: item._meta.code });
                                paint();
                            },
                        }),
                    ),
                ),
            );
        }

        if (step === 1) {
            body.push(el('h2', { class: 'ml-h2', text: t('onboarding.stepExplainTitle') }));
            body.push(el('p', { class: 'ml-p', text: t('onboarding.stepExplainHelp') }));
            body.push(
                el(
                    'div',
                    { class: 'ml-options' },
                    LOCALES.map((item) =>
                        optionCard({
                            name: item._meta.native,
                            note: item._meta.name,
                            chosen: profile.explainLang === item._meta.code,
                            onPick: () => {
                                state.patch({ explainLang: item._meta.code });
                                paint();
                            },
                        }),
                    ),
                ),
            );
        }

        if (step === 2) {
            body.push(el('h2', { class: 'ml-h2', text: t('onboarding.stepStageTitle') }));
            body.push(el('p', { class: 'ml-p', text: t('onboarding.stepStageHelp') }));
            body.push(
                el(
                    'div',
                    { class: 'ml-options' },
                    STAGES.map((stage) =>
                        optionCard({
                            name: stageLabel(pack, stage),
                            chosen: profile.stage === stage,
                            onPick: () => {
                                state.patch({ stage, grade: '', subjects: [] });
                                paint();
                            },
                        }),
                    ),
                ),
            );
        }

        if (step === 3) {
            const grades = tList(pack, `grades.${profile.stage}`);
            body.push(el('h2', { class: 'ml-h2', text: t('onboarding.stepGradeTitle') }));
            body.push(el('p', { class: 'ml-p', text: t('onboarding.stepGradeHelp') }));
            body.push(
                el(
                    'div',
                    { class: 'ml-options ml-options-compact' },
                    grades.map((label, index) =>
                        optionCard({
                            name: label,
                            chosen: profile.grade === String(index),
                            onPick: () => {
                                state.patch({ grade: String(index) });
                                paint();
                            },
                        }),
                    ),
                ),
            );
        }

        if (step === 4) {
            const ids = tList(pack, `subjectsByStage.${profile.stage}`);
            const names = tRecord(pack, 'subjectNames');
            body.push(el('h2', { class: 'ml-h2', text: t('onboarding.stepSubjectsTitle') }));
            body.push(el('p', { class: 'ml-p', text: t('onboarding.stepSubjectsHelp') }));
            body.push(
                el(
                    'div',
                    { class: 'ml-chips' },
                    ids.map((id) => {
                        const chosen = profile.subjects.includes(id);
                        return el('button', {
                            type: 'button',
                            class: `ml-chip${chosen ? ' is-chosen' : ''}`,
                            'aria-pressed': chosen ? 'true' : 'false',
                            text: names[id] || id,
                            onClick: () => {
                                const next = chosen ? profile.subjects.filter((item) => item !== id) : profile.subjects.concat(id);
                                state.patch({ subjects: next });
                                paint();
                            },
                        });
                    }),
                ),
            );
            if (profile.subjects.length === 0) body.push(el('p', { class: 'ml-hint', text: t('onboarding.needSubject') }));
        }

        const canContinue =
            step === 2 ? Boolean(profile.stage) : step === 3 ? profile.grade !== '' : step === 4 ? profile.subjects.length > 0 : true;

        const actions = [];
        if (step > 0) {
            actions.push(el('button', { type: 'button', class: 'ml-btn', text: t('common.back'), onClick: () => { step -= 1; paint(); } }));
        }
        actions.push(
            el('button', {
                type: 'button',
                class: 'ml-btn is-primary',
                text: step === TOTAL - 1 ? t('common.start') : t('common.next'),
                disabled: canContinue ? null : true,
                onClick: () => {
                    if (!canContinue) return;
                    if (step === TOTAL - 1) {
                        step = TOTAL;
                        state.patch({ onboarded: true });
                    } else {
                        step += 1;
                    }
                    paint();
                },
            }),
        );
        body.push(el('div', { class: 'ml-actions' }, actions));

        append(root, body);
    }

    paint();
}
