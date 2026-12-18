import { el, clear, append } from '../dom.js';

// A screen from a later stage: it appears in the navigation so the plan is visible,
// and says plainly that it is not built yet.
export function mountPlaceholder(root, ctx, screenKey) {
    clear(root);
    append(root, [
        el('h2', { class: 'ml-h2', text: ctx.t(screenKey) }),
        el('p', { class: 'ml-p', text: ctx.t('placeholder.body') }),
        el(
            'div',
            { class: 'ml-actions' },
            el('button', { type: 'button', class: 'ml-btn is-primary', text: ctx.t('placeholder.cta'), onClick: () => ctx.go('/ask') }),
        ),
    ]);
}
