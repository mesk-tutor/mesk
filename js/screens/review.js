// المراجعة: a document in, a revision pack out.
//
// The pages are prepared in the browser (a PDF is rendered to page images, a photo is
// shrunk) and sent down the same /api/tutor path as a question, so the key and the
// provider stay on the server and every limit still applies.
import { el, clear, append } from '../dom.js';
import { config } from '../config.js';
import { subjectLabel, fontClass } from '../i18n.js';
import { askTutorAboutImages, checkServer, resetLabel, serverStatus, shouldFallBack } from '../tutor.js';
import { demoReview, parseReview, pageBudget, reviewPrompt, reviewRequest } from '../review.js';
import { shrinkImage } from '../image.js';
import { readPdf } from '../pdf.js';

const blank = () => ({
    status: 'idle', // idle | preparing | thinking | result | error
    progress: '',
    pack: null,
    demo: false,
    capUntil: '',
    error: '',
    flipped: [],
    chosen: [],
    pages: 0,
    truncated: false,
});

let view = blank();

export function resetReview() {
    view = blank();
}

export function mountReview(root, ctx) {
    const { state, t } = ctx;
    const pack = state.pack();
    const profile = state.profile;

    const serverReady = () => profile.aiMode !== 'demo' && serverStatus().reachable && serverStatus().configured;
    const demoPath = () => profile.aiMode === 'demo' || !serverReady();

    function paint() {
        clear(root);
        const wrap = el('div', { class: 'ml-block' });

        wrap.append(el('h2', { class: 'ml-h2', text: t('review.title') }));
        wrap.append(el('p', { class: 'ml-p', text: t('review.intro') }));

        if (view.status === 'idle' || view.status === 'error') {
            wrap.append(picker());
            if (view.status === 'error') {
                wrap.append(
                    el(
                        'div',
                        { class: 'ml-panel' },
                        el('p', { class: 'ml-hint', text: t(`review.errors.${view.error}`) }),
                    ),
                );
            }
        }

        if (view.status === 'preparing' || view.status === 'thinking') {
            wrap.append(
                el(
                    'div',
                    { class: 'ml-panel' },
                    el('p', { class: 'ml-hint', text: view.progress || t('review.preparing') }),
                    el('div', { class: 'ml-dots', 'aria-hidden': 'true' }, el('span', { class: 'ml-dot' }), el('span', { class: 'ml-dot' }), el('span', { class: 'ml-dot' })),
                ),
            );
        }

        if (view.status === 'result' && view.pack) {
            if (view.demo) {
                wrap.append(
                    el(
                        'div',
                        { class: 'ml-demo' },
                        el('p', { class: 'ml-demo-note', text: t('review.demoNote') }),
                    ),
                );
            }
            if (view.capUntil) wrap.append(el('p', { class: 'ml-hint', text: t('review.capNote', { time: view.capUntil }) }));
            if (view.truncated) wrap.append(el('p', { class: 'ml-hint', text: t('review.truncated', { pages: view.pages, total: view.total }) }));

            wrap.append(el('div', { class: 'ml-answer-head' },
                view.demo ? el('span', { class: 'ml-badge', text: t('review.demoBadge') }) : null,
                view.demo ? null : el('span', { class: 'ml-hint', text: t('review.pagesSent', { n: view.pages }) }),
            ));

            if (view.pack.summary.length) {
                wrap.append(el('h3', { class: 'ml-step-title', text: t('review.summaryTitle') }));
                const list = el('div', { class: 'ml-panel' });
                for (const line of view.pack.summary) {
                    list.append(el('p', { class: `ml-step-body ${fontClass(pack)}`, text: line }));
                }
                wrap.append(list);
            }

            if (view.pack.flashcards.length) {
                wrap.append(el('h3', { class: 'ml-step-title', text: t('review.cardsTitle') }));
                wrap.append(el('p', { class: 'ml-hint', text: t('review.cardsHint') }));
                view.pack.flashcards.forEach((card, index) => {
                    const open = view.flipped.includes(index);
                    wrap.append(
                        el(
                            'button',
                            {
                                type: 'button',
                                class: `ml-option ml-card${open ? ' is-chosen' : ''}`,
                                'aria-pressed': open ? 'true' : 'false',
                                onClick: () => {
                                    view.flipped = open ? view.flipped.filter((item) => item !== index) : view.flipped.concat([index]);
                                    paint();
                                },
                            },
                            el('span', { class: `ml-step-body ${fontClass(pack)}`, text: open ? card.back : card.front }),
                        ),
                    );
                });
            }

            if (view.pack.quiz.length) {
                wrap.append(el('h3', { class: 'ml-step-title', text: t('review.quizTitle') }));
                view.pack.quiz.forEach((question, index) => {
                    const chosen = view.chosen[index];
                    const answered = typeof chosen === 'number';
                    const card = el('div', { class: 'ml-step' });
                    card.append(el('p', { class: `ml-step-body ${fontClass(pack)}`, text: question.question }));
                    question.options.forEach((option, optionIndex) => {
                        const right = answered && optionIndex === question.correct;
                        const wrong = answered && optionIndex === chosen && chosen !== question.correct;
                        card.append(
                            el('button', {
                                type: 'button',
                                class: `ml-option${right ? ' is-right' : ''}${wrong ? ' is-wrong' : ''}`,
                                disabled: answered ? true : null,
                                onClick: () => {
                                    view.chosen = view.chosen.slice();
                                    view.chosen[index] = optionIndex;
                                    paint();
                                },
                            }, el('span', { class: 'ml-option-name', text: option })),
                        );
                    });
                    if (answered && question.why) {
                        card.append(el('p', { class: 'ml-hint', text: question.why }));
                    }
                    wrap.append(card);
                });
            }

            wrap.append(
                el(
                    'div',
                    { class: 'ml-actions' },
                    el('button', {
                        type: 'button',
                        class: 'ml-btn is-primary',
                        text: t('review.again'),
                        onClick: () => {
                            view = blank();
                            paint();
                        },
                    }),
                ),
            );
        }

        append(root, [wrap]);
    }

    function picker() {
        const input = el('input', {
            id: 'ml-review-file',
            class: 'ml-file',
            type: 'file',
            accept: 'application/pdf,image/*',
            multiple: true,
        });
        input.addEventListener('change', () => {
            const files = [...(input.files || [])];
            if (files.length) start(files);
        });

        return el(
            'div',
            { class: 'ml-actions' },
            el('label', { class: 'ml-btn is-primary', for: 'ml-review-file', text: t('review.pick') }),
            input,
            el('p', { class: 'ml-hint', text: t('review.pickHint', { pages: config.review.maxPages }) }),
        );
    }

    // Prepares the pages in the browser: a PDF is rendered, photos are shrunk. Nothing
    // leaves the phone until the pages are ready.
    async function start(files) {
        view = blank();

        // Demo mode shows the sample straight away: nothing is sent anywhere, so
        // rendering the pages first would only make the student wait.
        if (demoPath()) {
            view.pages = Math.min(files.length, config.review.maxPages);
            view.total = files.length;
            view.truncated = files.length > config.review.maxPages;
            showSample('');
            return;
        }

        view.status = 'preparing';
        view.progress = t('review.preparing');
        paint();

        const pdf = files.find((file) => file.type === 'application/pdf');
        let images = [];
        let truncated = false;
        let total = 0;

        if (pdf) {
            const result = await readPdf(pdf, (page, pages) => {
                view.progress = t('review.reading', { n: page, total: pages });
                paint();
            });
            if (!result.ok) {
                view.status = 'error';
                view.error = result.code;
                paint();
                return;
            }
            images = result.images;
            truncated = result.truncated;
            total = result.total;
        } else {
            const budget = pageBudget(files.length);
            for (const file of files.slice(0, budget)) {
                view.progress = t('review.reading', { n: images.length + 1, total: budget });
                paint();
                const shrunk = await shrinkImage(file);
                images.push(shrunk.dataUrl);
            }
            total = files.length;
            truncated = files.length > budget;
        }

        if (!images.length) {
            view.status = 'error';
            view.error = 'no_file';
            paint();
            return;
        }

        view.pages = images.length;
        view.truncated = truncated;
        view.total = total;

        view.status = 'thinking';
        view.progress = t('review.thinking');
        paint();

        const system = reviewPrompt(state.explainPack(), profile, profile.subjects[0] || '');
        const result = await askTutorAboutImages({
            system,
            messages: [{ role: 'user', content: reviewRequest(state.explainPack(), images.length) }],
            images,
        });

        if (!result.ok) {
            if (shouldFallBack(result.code)) {
                showSample(result.code === 'daily_cap' ? resetLabel(state.explainPack(), result.retryAfter) : '');
                return;
            }
            view.status = 'error';
            view.error = result.code === 'too_large' ? 'too_large' : result.code;
            paint();
            return;
        }

        const parsed = parseReview(result.text);
        if (!parsed) {
            view.status = 'error';
            view.error = 'unreadable_reply';
            paint();
            return;
        }

        view.pack = parsed;
        view.demo = false;
        view.status = 'result';
        paint();
    }

    function showSample(capUntil) {
        const sample = demoReview(pack);
        view.pack = sample;
        view.demo = true;
        view.capUntil = capUntil;
        view.status = 'result';
        paint();
    }

    // The server's state decides which button label makes sense.
    checkServer().then(() => paint());
    paint();
}
