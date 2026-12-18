import { el, clear, append } from '../dom.js';
import { config } from '../config.js';
import { LOCALES } from '../i18n.js';
import { checkServer, serverStatus } from '../tutor.js';
import { initPi, isPiBrowser, piSession, piSignIn, piSignOut } from '../pi.js';
import { resetAsk } from './ask.js';
import { resetOnboarding } from './onboarding.js';
import { resetExercises } from './exercises.js';

function option(name, chosen, onPick, note) {
    return el(
        'button',
        { type: 'button', class: `ml-option${chosen ? ' is-chosen' : ''}`, 'aria-pressed': chosen ? 'true' : 'false', onClick: onPick },
        el('span', { class: 'ml-option-name', text: name }),
        note ? el('span', { class: 'ml-option-note', text: note }) : null,
        el('span', { class: 'ml-option-mark', 'aria-hidden': 'true', text: chosen ? '✓' : '' }),
    );
}

export function mountSettings(root, ctx) {
    const { state, t, rerender } = ctx;

    function paint() {
        clear(root);
        const profile = state.profile;
        const modes = [
            { id: 'auto', label: t('settings.modeAuto') },
            { id: 'demo', label: t('settings.modeDemo') },
        ];
        const status = serverStatus();
        const ready = status.reachable && status.configured;

        const blocks = [];
        blocks.push(el('p', { class: 'ml-p', text: t('settings.intro') }));

        blocks.push(el('h2', { class: 'ml-h2', text: t('settings.uiLang') }));
        blocks.push(
            el(
                'div',
                { class: 'ml-options ml-options-compact' },
                LOCALES.map((item) =>
                    option(item._meta.native, profile.uiLang === item._meta.code, () => {
                        state.patch({ uiLang: item._meta.code });
                        resetAsk();
                        resetExercises();
                        rerender();
                    }),
                ),
            ),
        );

        blocks.push(el('h2', { class: 'ml-h2', text: t('settings.explainLang') }));
        blocks.push(
            el(
                'div',
                { class: 'ml-options ml-options-compact' },
                LOCALES.map((item) =>
                    option(item._meta.native, profile.explainLang === item._meta.code, () => {
                        state.patch({ explainLang: item._meta.code });
                        resetAsk();
                        resetExercises();
                        rerender();
                    }),
                ),
            ),
        );

        blocks.push(el('h2', { class: 'ml-h2', text: t('settings.ai') }));
        blocks.push(el('p', { class: 'ml-hint', text: t('settings.modeLabel') }));
        blocks.push(
            el(
                'div',
                { class: 'ml-options ml-options-compact' },
                modes.map((mode) =>
                    option(mode.label, profile.aiMode === mode.id, () => {
                        state.patch({ aiMode: mode.id });
                        paint();
                    }),
                ),
            ),
        );

        blocks.push(
            el(
                'div',
                { class: 'ml-callout' },
                el('p', { class: 'ml-callout-title', text: ready ? t('settings.serverOn') : t('settings.serverOff') }),
                el('p', { class: 'ml-callout-body', text: t('settings.serverNote', { path: config.ai.proxyPath }) }),
                el('p', { class: 'ml-callout-body', text: t('settings.envNote') }),
            ),
        );
        blocks.push(
            el(
                'div',
                { class: 'ml-actions' },
                el('button', {
                    type: 'button',
                    class: 'ml-btn',
                    text: t('settings.modeLabel'),
                    onClick: () => {
                        checkServer(true).then(() => paint());
                    },
                }),
            ),
        );

        // ---- Pi account: optional, and the app works without it
        blocks.push(el('h2', { class: 'ml-h2', text: t('settings.pi') }));
        const pi = piSession();
        blocks.push(el('p', { class: 'ml-hint', text: t('pi.intro') }));
        if (pi.state === 'active' && pi.user) {
            blocks.push(el('p', { class: 'ml-p', text: t('pi.signedInAs', { username: pi.user.username }) }));
            blocks.push(
                el(
                    'div',
                    { class: 'ml-actions' },
                    el('button', {
                        type: 'button',
                        class: 'ml-btn',
                        text: t('pi.signOut'),
                        onClick: () => {
                            piSignOut();
                            paint();
                        },
                    }),
                ),
            );
        } else if (pi.state === 'working') {
            blocks.push(el('p', { class: 'ml-hint', text: t('pi.working') }));
        } else {
            if (!isPiBrowser() || pi.state === 'unavailable') {
                blocks.push(el('p', { class: 'ml-hint', text: t('pi.notAvailable') }));
            }
            if (pi.state === 'failed') blocks.push(el('p', { class: 'ml-hint', text: t('pi.failed') }));
            if (pi.state === 'declined') blocks.push(el('p', { class: 'ml-hint', text: t('pi.declined') }));
            blocks.push(
                el(
                    'div',
                    { class: 'ml-actions' },
                    el('button', {
                        type: 'button',
                        class: 'ml-btn is-primary',
                        text: t('pi.signIn'),
                        onClick: () => {
                            initPi().then(() => piSignIn()).then(() => paint());
                        },
                    }),
                ),
            );
            blocks.push(el('p', { class: 'ml-hint', text: t('pi.unavailableNote') }));
        }
        blocks.push(el('p', { class: 'ml-hint', text: t('pi.sandboxNote') }));

        // ---- supporting the app: optional, one-off, never a subscription
        blocks.push(el('h2', { class: 'ml-h2', text: t('pay.title') }));
        blocks.push(el('p', { class: 'ml-hint', text: t('pay.intro') }));
        blocks.push(
            el(
                'div',
                { class: 'ml-actions' },
                el('button', { type: 'button', class: 'ml-btn', text: t('pay.open'), onClick: () => ctx.go('/support') }),
            ),
        );

        // ---- the two pages the Pi portal asks for
        blocks.push(el('h2', { class: 'ml-h2', text: t('legal.privacyTitle') }));
        blocks.push(
            el(
                'div',
                { class: 'ml-actions' },
                el('button', { type: 'button', class: 'ml-btn', text: t('settings.privacy'), onClick: () => ctx.go('/privacy') }),
                el('button', { type: 'button', class: 'ml-btn', text: t('settings.terms'), onClick: () => ctx.go('/terms') }),
            ),
        );

        blocks.push(el('p', { class: 'ml-hint', text: t('settings.piNote') }));
        blocks.push(
            el(
                'div',
                { class: 'ml-actions' },
                el('button', {
                    type: 'button',
                    class: 'ml-btn',
                    text: t('settings.resetOnboarding'),
                    onClick: () => {
                        resetOnboarding();
                        resetAsk();
                        resetExercises();
                        state.patch({ onboarded: false });
                        ctx.go('/');
                        rerender();
                    },
                }),
            ),
        );

        append(root, blocks);
    }

    paint();
}
