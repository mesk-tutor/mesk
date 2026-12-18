import { el, clear, append } from '../dom.js';
import { config } from '../config.js';
import { subjectLabel, fontClass, t as translate } from '../i18n.js';
import { checkServer, demoExercises, exercisesPrompt, fetchExercises, shouldFallBack, resetLabel } from '../tutor.js';

const blank = () => ({
    subject: '',
    status: 'idle', // idle | loading | playing | done
    questions: [],
    current: -1,
    served: 0,
    level: config.exercises.defaultLevel,
    chosen: null,
    answers: [],
    streakRight: 0,
    streakWrong: 0,
    levelNote: '',
    demo: false,
    fallback: false,
    // Set when the app's own daily budget is what sent the round to demo questions.
    capUntil: '',
    error: '',
});

let view = blank();

export function resetExercises() {
    view = blank();
}

// A subject chosen on another screen (progress says "practise this one"), taken when
// the exercises screen next mounts.
let pendingSubject = '';

export function startExercisesWith(subjectId) {
    pendingSubject = subjectId || '';
}

export function mountExercises(root, ctx) {
    const { state, t, go } = ctx;

    const subjectId = () => view.subject || state.profile.subjects[0] || '';
    const correctCount = () => view.answers.filter((answer) => answer && answer.right).length;
    const wrongAnswers = () => view.answers.filter((answer) => answer && !answer.right);

    // The next question is the remaining one closest to where the student is now, so
    // two right in a row really does move them up and two wrong moves them down.
    function pickNext() {
        const remaining = view.questions
            .map((question, index) => ({ question, index }))
            .filter((entry) => !view.order.includes(entry.index));
        if (!remaining.length) return -1;
        remaining.sort((a, b) => Math.abs(a.question.level - view.level) - Math.abs(b.question.level - view.level));
        return remaining[0].index;
    }

    function serve(index) {
        view.current = index;
        view.order.push(index);
        view.served += 1;
        view.chosen = null;
    }

    function begin(questions, demo, fallback, capUntil) {
        view.questions = questions;
        view.order = [];
        view.current = -1;
        view.served = 0;
        view.answers = [];
        view.chosen = null;
        view.streakRight = 0;
        view.streakWrong = 0;
        view.levelNote = '';
        view.demo = demo;
        view.fallback = fallback;
        view.capUntil = capUntil || '';
        const first = pickNext();
        if (first === -1) {
            view.status = 'idle';
            view.error = 'bad_request';
        } else {
            serve(first);
            view.status = 'playing';
        }
        paint();
    }

    function start() {
        const id = subjectId();
        if (!id) {
            view.error = 'needSubject';
            paint();
            return;
        }
        view.subject = id;
        view.status = 'loading';
        view.error = '';
        view.level = state.levelFor(id);
        paint();

        if (state.profile.aiMode === 'demo') {
            begin(demoExercises(state.explainPack()), true, false);
            return;
        }

        const pack = state.explainPack();
        const system = exercisesPrompt(pack, state.profile, id, view.level);
        const request = translate(pack, 'aiPrompt.exercisesRequest', { count: config.exercises.count });

        // A thrown error must not leave the screen on "getting the questions ready".
        const stop = () => {
            view.status = 'idle';
            view.error = 'server_error';
            paint();
        };

        checkServer().then((status) => {
            if (!status.reachable || !status.configured) {
                begin(demoExercises(pack), true, true);
                return;
            }
            fetchExercises({ system, request }).then((result) => {
                if (!result.ok) {
                    if (shouldFallBack(result.code)) {
                        const capUntil = result.code === 'daily_cap' ? resetLabel(pack, result.retryAfter) : '';
                        begin(demoExercises(pack), true, true, capUntil);
                        return;
                    }
                    view.status = 'idle';
                    // An unreadable reply from the model is its own message, not a bad request.
                    view.error = result.code === 'bad_request' ? 'exercise_parse' : result.code;
                    paint();
                    return;
                }
                begin(result.questions, false, false);
            }).catch(stop);
        }).catch(stop);
    }

    function answer(optionIndex) {
        if (view.chosen !== null) return;
        const question = view.questions[view.current];
        const right = optionIndex === question.correct;
        view.chosen = optionIndex;
        view.answers.push({ index: view.current, chosen: optionIndex, right });
        if (right) {
            view.streakRight += 1;
            view.streakWrong = 0;
            if (view.streakRight >= config.exercises.streak) {
                view.level = Math.min(config.exercises.levels, view.level + 1);
                view.levelNote = 'up';
                view.streakRight = 0;
            }
        } else {
            view.streakWrong += 1;
            view.streakRight = 0;
            if (view.streakWrong >= config.exercises.streak) {
                view.level = Math.max(1, view.level - 1);
                view.levelNote = 'down';
                view.streakWrong = 0;
            }
        }
        paint();
    }

    function next() {
        view.levelNote = '';
        const index = pickNext();
        if (index === -1) {
            const level = state.setLevel(view.subject, view.level);
            state.logRound({
                at: Date.now(),
                subject: view.subject,
                correct: correctCount(),
                total: view.answers.length,
                level,
                demo: view.demo,
            });
            view.status = 'done';
            paint();
            return;
        }
        serve(index);
        paint();
    }

    function chips() {
        const ids = state.profile.subjects;
        if (!ids.length) return el('p', { class: 'ml-hint', text: t('exercises.needSubject') });
        return el(
            'div',
            { class: 'ml-chips', role: 'group', 'aria-label': t('ask.subjectLabel') },
            ids.map((id) =>
                el('button', {
                    type: 'button',
                    class: `ml-chip${subjectId() === id ? ' is-chosen' : ''}`,
                    'aria-pressed': subjectId() === id ? 'true' : 'false',
                    text: subjectLabel(state.pack(), id),
                    onClick: () => {
                        view.subject = id;
                        view.status = 'idle';
                        view.error = '';
                        paint();
                    },
                }),
            ),
        );
    }

    function questionCard() {
        const question = view.questions[view.current];
        const pack = state.explainPack();
        const content = (tag, props, ...children) => {
            const merged = Object.assign({ dir: pack._meta.dir }, props || {});
            merged.class = [fontClass(pack), (props && props.class) || ''].filter(Boolean).join(' ');
            return el(tag, merged, ...children);
        };
        const card = content('div', { class: 'ml-step' });
        card.append(
            content('p', { class: 'ml-check-q', text: t('exercises.questionOf', { n: view.served, total: view.questions.length }) }),
            content('p', { class: 'ml-step-body', text: question.question }),
        );
        const options = content('div', { class: 'ml-options ml-options-compact' });
        question.options.forEach((option, index) => {
            const answered = view.chosen !== null;
            const cls = !answered ? '' : index === question.correct ? ' is-right' : view.chosen === index ? ' is-wrong' : '';
            options.append(
                el('button', {
                    type: 'button',
                    class: `ml-option${cls}`,
                    disabled: answered ? true : null,
                    text: option,
                    onClick: () => answer(index),
                }),
            );
        });
        card.append(options);
        return card;
    }

    function playing() {
        const question = view.questions[view.current];
        const pack = state.explainPack();
        const answered = view.chosen !== null;
        const right = answered && view.chosen === question.correct;
        const wrap = el('div', { class: 'ml-block' });

        wrap.append(
            el(
                'div',
                { class: 'ml-answer-head' },
                view.demo ? el('span', { class: 'ml-badge', text: t('exercises.demoBadge') }) : null,
                el('span', { class: 'ml-hint', text: t('exercises.level', { n: view.level }) }),
            ),
        );
        wrap.append(questionCard());

        // When the day's budget is why this round is built in, say so while the student
        // is answering, not only at the end.
        if (view.capUntil) {
            wrap.append(el('p', { class: 'ml-hint', text: t('exercises.dailyCapNote', { time: view.capUntil }) }));
        }

        if (answered) {
            wrap.append(el('p', { class: `ml-feedback${right ? '' : ' is-wrong'}`, text: right ? t('exercises.correct') : t('exercises.wrong') }));
            if (!right) {
                wrap.append(
                    el(
                        'div',
                        { class: 'ml-panel', dir: pack._meta.dir },
                        el('p', { class: 'ml-hint', text: t('exercises.whyTitle') }),
                        el('p', { class: `ml-step-body ${fontClass(pack)}`, text: question.why || t('exercises.correct') }),
                    ),
                );
            }
            if (view.levelNote) {
                wrap.append(el('p', { class: 'ml-hint', text: t(view.levelNote === 'up' ? 'exercises.levelUp' : 'exercises.levelDown') }));
            }
            wrap.append(el('div', { class: 'ml-actions' }, el('button', { type: 'button', class: 'ml-btn is-primary', text: t('exercises.next'), onClick: next })));
        }

        return wrap;
    }

    function done() {
        const correct = correctCount();
        const total = view.answers.length;
        const ratio = total ? correct / total : 0;
        const message = ratio >= 0.8 ? 'exercises.resultGood' : ratio >= 0.5 ? 'exercises.resultMid' : 'exercises.resultLow';
        const wrap = el('div', { class: 'ml-block' });
        wrap.append(
            el('h2', { class: 'ml-h2', text: t('exercises.resultTitle', { correct, total }) }),
            el('p', { class: 'ml-p', text: t(message) }),
            el('p', { class: 'ml-hint', text: t('exercises.level', { n: view.level }) }),
        );
        if (view.demo) {
            const note = view.capUntil
                ? t('exercises.dailyCapNote', { time: view.capUntil })
                : t(view.fallback ? 'exercises.demoNote' : 'exercises.demoGeneric');
            wrap.append(el('p', { class: 'ml-hint', text: note }));
        }

        const actions = el('div', { class: 'ml-actions' });
        actions.append(el('button', { type: 'button', class: 'ml-btn is-primary', text: t('exercises.tryAgain'), onClick: start }));
        const wrong = wrongAnswers();
        if (wrong.length) {
            actions.append(
                el('button', {
                    type: 'button',
                    class: 'ml-btn',
                    text: t('exercises.explainWrong'),
                    onClick: () => {
                        state.handoff = { question: view.questions[wrong[0].index].question, subject: view.subject };
                        go('/ask');
                    },
                }),
            );
        }
        wrap.append(actions);
        return wrap;
    }

    function paint() {
        clear(root);
        const wrap = el('div', { class: 'ml-block' });
        wrap.append(chips());

        if (view.status === 'idle') {
            wrap.append(el('h2', { class: 'ml-h2', text: t('exercises.title') }));
            wrap.append(el('p', { class: 'ml-p', text: t('exercises.intro') }));
            if (view.error) {
                wrap.append(
                    el(
                        'div',
                        { class: 'ml-callout is-danger' },
                        el('p', { class: 'ml-callout-title', text: t('exercises.errorTitle') }),
                        el('p', {
                            class: 'ml-callout-body',
                            text: view.error === 'needSubject' ? t('exercises.needSubject') : t(`errors.${view.error}`),
                        }),
                    ),
                );
            }
            wrap.append(
                el('div', { class: 'ml-actions' }, el('button', { type: 'button', class: 'ml-btn is-primary', text: t('exercises.start'), onClick: start })),
            );
        }

        if (view.status === 'loading') wrap.append(el('p', { class: 'ml-p', text: t('exercises.loading') }));
        if (view.status === 'playing') wrap.append(playing());
        if (view.status === 'done') wrap.append(done());

        append(root, [wrap]);
    }

    // A subject handed in from another screen starts the round straight away.
    const preset = pendingSubject;
    pendingSubject = '';
    if (preset) view.subject = preset;

    paint();
    if (preset) start();
}
