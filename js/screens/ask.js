import { el, clear, append } from '../dom.js';
import { config } from '../config.js';
import { subjectLabel, gradeLabel, fontClass } from '../i18n.js';
import { demoQuestion, demoReply, askTutor, systemPrompt, splitIntoSteps, checkServer, shouldFallBack, resetLabel } from '../tutor.js';
import { shrinkImage } from '../image.js';

const empty = () => ({
    question: '',
    photo: null,
    reply: null,
    revealed: 0,
    answers: {},
    showSimpler: false,
    showExample: false,
    busy: false,
    error: '',
    subject: '',
    turns: [],
    lastText: '',
    demo: false,
    fallback: false,
    // Set when the app's own daily budget is what sent the answer to demo mode.
    capUntil: '',
});

let view = empty();
let server = { checked: false, reachable: false, configured: false };

export function resetAsk() {
    view = empty();
}

// A question handed over from the exercises screen arrives ready to send.
function applyHandoff(handoff) {
    view.question = handoff.question;
    if (handoff.subject) view.subject = handoff.subject;
}

export function mountAsk(root, ctx) {
    const { state, t, te } = ctx;

    const subjectName = () => (view.subject ? subjectLabel(state.pack(), view.subject) : t('ask.subjectLabel'));
    const serverReady = () => state.profile.aiMode !== 'demo' && server.reachable && server.configured;
    const demoPath = () => state.profile.aiMode === 'demo' || !serverReady();

    if (state.handoff) {
        applyHandoff(state.handoff);
        state.handoff = null;
    }

    if (state.profile.aiMode !== 'demo' && !server.checked) {
        checkServer().then((status) => {
            server = status;
            paint();
        });
    }

    function buildDemo(scenario) {
        return demoReply(
            state.explainPack(),
            {
                question: view.question.trim(),
                subject: subjectName(),
                grade: gradeLabel(state.explainPack(), state.profile.stage, state.profile.grade),
            },
            scenario || 'flow',
        );
    }

    function showDemo(built, fallback, capUntil) {
        view.busy = false;
        view.reply = built;
        view.revealed = 1;
        view.answers = {};
        view.showSimpler = false;
        view.showExample = false;
        view.demo = true;
        view.fallback = Boolean(fallback);
        view.capUntil = capUntil || '';
        paint();
    }

    function liveAsk(instruction, asked) {
        const explainPack = state.explainPack();
        const system = systemPrompt(explainPack, state.profile, view.subject || state.profile.subjects[0] || '');
        const base = asked !== undefined ? view.turns.concat([{ role: 'user', content: asked }]) : view.turns;
        const turns = instruction ? base.concat([{ role: 'assistant', content: view.lastText }, { role: 'user', content: instruction }]) : base;
        view.busy = true;
        view.error = '';
        paint();

        askTutor({
            system,
            messages: turns,
            image: asked !== undefined && view.photo ? view.photo.dataUrl : null,
        }).then((result) => {
            if (!result.ok) {
                // The server being missing is not the student's problem: answer from the
                // demo tutor and say so. Any other failure is shown as an error.
                if (shouldFallBack(result.code)) {
                    // The day's budget running out is not a missing server, so do not say
                    // it is unreachable: the cap note explains what happened.
                    server = result.code === 'daily_cap'
                        ? { checked: true, reachable: true, configured: true }
                        : { checked: true, reachable: false, configured: false };
                    const capUntil = result.code === 'daily_cap' ? resetLabel(state.explainPack(), result.retryAfter) : '';
                    showDemo(buildDemo('flow'), true, capUntil);
                    return;
                }
                view.busy = false;
                view.error = result.code;
                paint();
                return;
            }
            view.busy = false;
            view.reply = {
                kind: 'explain',
                steps: splitIntoSteps(result.text).map((body) => ({ title: '', body })),
                closing: '',
                simpler: [],
                example: { title: '', intro: '', steps: [] },
            };
            view.revealed = 1;
            view.answers = {};
            view.showSimpler = false;
            view.showExample = false;
            view.demo = false;
            view.fallback = false;
            view.turns = turns;
            view.lastText = result.text;
            paint();
        });
    }

    function submit(scenario) {
        const asked = view.question.trim();
        if (!asked || view.busy) return;
        if (demoPath()) {
            const built = buildDemo(scenario);
            view.busy = true;
            view.error = '';
            view.reply = null;
            paint();
            window.setTimeout(() => showDemo(built, false), 350);
            return;
        }
        view.turns = [];
        liveAsk(undefined, asked);
    }

    function runChip(scenario) {
        view.question = demoQuestion(state.explainPack(), scenario);
        submit(scenario);
    }

    function composer() {
        const textarea = el('textarea', {
            class: 'ml-input',
            dir: 'auto',
            rows: 3,
            placeholder: t('ask.placeholder'),
        });
        textarea.value = view.question;

        const send = el('button', {
            type: 'button',
            class: 'ml-btn is-primary',
            text: view.busy ? t('ask.loading') : t('ask.send'),
            disabled: view.busy || view.question.trim().length === 0 ? true : null,
            onClick: () => submit('flow'),
        });

        textarea.addEventListener('input', () => {
            view.question = textarea.value;
            send.disabled = view.busy || view.question.trim().length === 0;
        });

        const fileInput = el('input', { id: 'ml-photo', class: 'ml-file', type: 'file', accept: 'image/*' });
        fileInput.addEventListener('change', () => {
            const file = fileInput.files && fileInput.files[0];
            if (!file) return;
            // The photo is shrunk here, in the browser, before it ever leaves the phone.
            shrinkImage(file).then((result) => {
                view.photo = { dataUrl: result.dataUrl, name: file.name, width: result.width, height: result.height };
                paint();
            });
        });

        return el(
            'div',
            { class: 'ml-composer' },
            textarea,
            view.photo
                ? el(
                    'div',
                    { class: 'ml-photo-row' },
                    el('img', { class: 'ml-photo-thumb', src: view.photo.dataUrl, alt: t('ask.photoAttached') }),
                    el(
                        'div',
                        {},
                        el('p', { class: 'ml-hint', text: t('ask.photoAttached') }),
                        el('button', {
                            type: 'button',
                            class: 'ml-link-button',
                            text: t('ask.removePhoto'),
                            onClick: () => {
                                view.photo = null;
                                paint();
                            },
                        }),
                    ),
                )
                : null,
            view.photo && demoPath() ? el('p', { class: 'ml-hint', text: t('ask.photoDemoNote') }) : null,
            el(
                'div',
                { class: 'ml-composer-row' },
                el('label', { class: 'ml-file-label', for: 'ml-photo', text: t('ask.photo') }),
                fileInput,
                send,
            ),
        );
    }

    function answer() {
        const reply = view.reply;
        const explainPack = state.explainPack();
        // Explanation content takes the explanation language's direction and face;
        // the labels and buttons around it stay in the interface's.
        const contentDir = explainPack._meta.dir;
        const contentClass = fontClass(explainPack);
        const content = (tag, props, ...children) => {
            const merged = Object.assign({ dir: contentDir }, props || {});
            merged.class = [contentClass, (props && props.class) || ''].filter(Boolean).join(' ');
            return el(tag, merged, ...children);
        };
        const wrap = el('div', { class: 'ml-answer' });

        if (reply.kind !== 'explain') {
            append(wrap, [
                content('h3', { class: 'ml-step-title', text: reply.title }),
                content('p', { class: 'ml-step-body', text: reply.body }),
                el(
                    'div',
                    { class: 'ml-actions' },
                    el('button', {
                        type: 'button',
                        class: 'ml-btn',
                        text: t('ask.newQuestion'),
                        onClick: () => {
                            view = empty();
                            paint();
                        },
                    }),
                ),
            ]);
            return wrap;
        }

        const steps = reply.steps;
        const last = steps[view.revealed - 1];
        const gated = Boolean(last && last.check) && view.answers[view.revealed - 1] === undefined;

        append(wrap, [
            el(
                'div',
                { class: 'ml-answer-head' },
                view.demo ? el('span', { class: 'ml-badge', text: t('ask.demoBadge') }) : null,
                el('span', { class: 'ml-hint', text: t('ask.stepLabel', { n: view.revealed, total: steps.length }) }),
            ),
        ]);

        if (view.fallback) {
            wrap.append(el('p', {
                class: 'ml-hint',
                text: view.capUntil ? t('ask.dailyCapNote', { time: view.capUntil }) : t('ask.fallbackNote'),
            }));
        }

        steps.slice(0, view.revealed).forEach((step, index) => {
            const card = content('div', { class: 'ml-step' });
            if (step.title) card.append(el('h3', { class: 'ml-step-title', text: step.title }));
            card.append(el('p', { class: 'ml-step-body', text: step.body }));
            if (step.check) {
                const answered = view.answers[index] !== undefined;
                const check = el('div', { class: 'ml-check' }, el('p', { class: 'ml-check-q', text: step.check.question }));
                const options = el('div', { class: 'ml-options ml-options-compact' });
                step.check.options.forEach((option, optionIndex) => {
                    const state_ = !answered
                        ? ''
                        : optionIndex === step.check.correct
                            ? ' is-right'
                            : view.answers[index] === optionIndex
                                ? ' is-wrong'
                                : '';
                    options.append(
                        el('button', {
                            type: 'button',
                            class: `ml-option${state_}`,
                            disabled: answered ? true : null,
                            text: option,
                            onClick: () => {
                                view.answers[index] = optionIndex;
                                paint();
                            },
                        }),
                    );
                });
                check.append(options);
                if (answered) {
                    check.append(el('p', { class: 'ml-feedback', text: view.answers[index] === step.check.correct ? step.check.right : step.check.wrong }));
                }
                card.append(check);
            }
            wrap.append(card);
        });

        if (view.revealed < steps.length) {
            if (gated) wrap.append(el('p', { class: 'ml-hint', text: t('ask.answerFirst') }));
            wrap.append(
                el(
                    'div',
                    { class: 'ml-actions' },
                    el('button', {
                        type: 'button',
                        class: 'ml-btn is-primary',
                        text: t('ask.revealNext'),
                        disabled: gated ? true : null,
                        onClick: () => {
                            if (gated) return;
                            view.revealed += 1;
                            paint();
                        },
                    }),
                ),
            );
        } else {
            if (reply.closing) wrap.append(content('p', { class: 'ml-closing', text: reply.closing }));
            wrap.append(
                el(
                    'div',
                    { class: 'ml-actions' },
                    el('button', {
                        type: 'button',
                        class: 'ml-btn',
                        text: t('ask.simpler'),
                        disabled: view.busy ? true : null,
                        onClick: () => {
                            if (demoPath()) {
                                view.showSimpler = true;
                                paint();
                                return;
                            }
                            liveAsk(te('ask.simpler'));
                        },
                    }),
                    el('button', {
                        type: 'button',
                        class: 'ml-btn',
                        text: t('ask.anotherExample'),
                        disabled: view.busy ? true : null,
                        onClick: () => {
                            if (demoPath()) {
                                view.showExample = true;
                                paint();
                                return;
                            }
                            liveAsk(te('ask.anotherExample'));
                        },
                    }),
                    el('button', {
                        type: 'button',
                        class: 'ml-btn is-ghost',
                        text: t('ask.newQuestion'),
                        onClick: () => {
                            view = empty();
                            paint();
                        },
                    }),
                ),
            );
        }

        if (view.showSimpler && reply.simpler.length) {
            wrap.append(
                el(
                    'div',
                    { class: 'ml-panel' },
                    el('p', { class: 'ml-hint', text: t('ask.simplerNote') }),
                    content('ol', { class: 'ml-list' }, reply.simpler.map((line) => el('li', { text: line }))),
                ),
            );
        }

        if (view.showExample && reply.example.steps.length) {
            wrap.append(
                el(
                    'div',
                    { class: 'ml-panel' },
                    el('p', { class: 'ml-hint', text: t('ask.exampleNote') }),
                    content('h4', { class: 'ml-h4', text: reply.example.title }),
                    content('p', { class: 'ml-step-body', text: reply.example.intro }),
                    content('ol', { class: 'ml-list' }, reply.example.steps.map((line) => el('li', { text: line }))),
                ),
            );
        }

        if (view.demo) wrap.append(el('p', { class: 'ml-hint ml-demo-note', text: t('ask.demoNote') }));

        return wrap;
    }

    function paint() {
        clear(root);
        const profile = state.profile;
        const pack = state.pack();
        if (!view.subject && profile.subjects.length) view.subject = profile.subjects[0];

        const chips = profile.subjects.length
            ? el(
                'div',
                { class: 'ml-chips', role: 'group', 'aria-label': t('ask.subjectLabel') },
                profile.subjects.map((id) =>
                    el('button', {
                        type: 'button',
                        class: `ml-chip${view.subject === id ? ' is-chosen' : ''}`,
                        'aria-pressed': view.subject === id ? 'true' : 'false',
                        text: subjectLabel(pack, id),
                        onClick: () => {
                            view.subject = id;
                            paint();
                        },
                    }),
                ),
            )
            : null;

        const status = profile.aiMode === 'demo' || !server.reachable || !server.configured
            ? t('ask.serverOff')
            : t('ask.serverOn');
        // In automatic mode a student should know before asking that the server is out
        // of reach and the demo tutor will answer.
        const wantsServer = profile.aiMode !== 'demo' && server.checked && !serverReady();

        append(root, [
            el(
                'div',
                { class: 'ml-ask-top' },
                chips,
                el('p', { class: 'ml-hint', text: t('ask.explainLanguage', { lang: state.explainPack()._meta.native }) }),
                el('p', { class: `ml-status${serverReady() ? ' is-on' : ''}`, text: status }),
                wantsServer ? el('p', { class: 'ml-hint', text: t('ask.fallbackNote') }) : null,
            ),
            view.reply === null && !view.busy ? el('p', { class: 'ml-p', text: t('ask.intro') }) : null,
            composer(),
            demoPath() && !view.reply && !view.busy
                ? el(
                    'div',
                    { class: 'ml-demo' },
                    el('p', { class: 'ml-hint', text: t('ask.chipsTitle') }),
                    el(
                        'div',
                        { class: 'ml-chips' },
                        el('button', { type: 'button', class: 'ml-chip', text: t('ask.chipFlow'), onClick: () => runChip('flow') }),
                        el('button', { type: 'button', class: 'ml-chip', text: t('ask.chipOffTopic'), onClick: () => runChip('offTopic') }),
                        el('button', { type: 'button', class: 'ml-chip', text: t('ask.chipUnsure'), onClick: () => runChip('unsure') }),
                    ),
                )
                : null,
            view.error
                ? el(
                    'div',
                    { class: 'ml-answer' },
                    el(
                        'div',
                        { class: 'ml-callout is-danger' },
                        el('p', { class: 'ml-callout-title', text: t('ask.errorTitle') }),
                        el('p', { class: 'ml-callout-body', text: t(`errors.${view.error}`) }),
                    ),
                )
                : null,
            view.reply ? answer() : null,
        ]);
    }

    paint();
}
