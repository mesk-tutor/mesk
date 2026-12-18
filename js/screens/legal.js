// الخصوصية وشروط الاستخدام: two routes, one screen component.
//
// The text lives in the language packs so it is translated like everything else, and the
// sections are listed here by key only: no wording in the code.
import { el, clear, append } from '../dom.js';
import { config } from '../config.js';

const PRIVACY_SECTIONS = ['device', 'ai', 'free', 'parent', 'pi', 'contact'];
const TERMS_SECTIONS = ['use', 'ai', 'account', 'changes', 'contact'];

export function mountLegal(kind) {
    const sections = kind === 'terms' ? TERMS_SECTIONS : PRIVACY_SECTIONS;
    const titleKey = kind === 'terms' ? 'legal.termsTitle' : 'legal.privacyTitle';

    return function mountLegalScreen(root, ctx) {
        const { t, go } = ctx;
        clear(root);
        const wrap = el('div', { class: 'ml-block' });
        wrap.append(el('h2', { class: 'ml-h2', text: t(titleKey) }));
        wrap.append(el('p', { class: 'ml-hint', text: t('legal.updated') }));
        wrap.append(el('p', { class: 'ml-p', text: t(`legal.${kind}.intro`) }));

        for (const section of sections) {
            // The contact section only appears when there is a public address to show.
            // While js/config.js has no address, the section and its heading are left
            // out entirely rather than printed with a blank or a placeholder address.
            if (section === 'contact' && !config.contact.email) continue;
            wrap.append(el('h3', { class: 'ml-step-title', text: t(`legal.${kind}.${section}Title`) }));
            // The contact address is a link inside the sentence, not part of the
            // translated text: one address for every language, and a tap opens the
            // student's mail app. It keeps its own left-to-right direction inside an
            // Arabic page, so the address reads the same way in all five languages.
            if (section === 'contact') {
                wrap.append(
                    el(
                        'p',
                        { class: 'ml-p' },
                        `${t(`legal.${kind}.contactBody`)} `,
                        el('a', {
                            class: 'ml-mailto',
                            href: `mailto:${config.contact.email}`,
                            text: config.contact.email,
                        }),
                    ),
                );
                continue;
            }
            wrap.append(el('p', { class: 'ml-p', text: t(`legal.${kind}.${section}Body`) }));
        }

        wrap.append(
            el(
                'div',
                { class: 'ml-actions' },
                el('button', { type: 'button', class: 'ml-btn is-primary', text: t('legal.backToApp'), onClick: () => go('/ask') }),
            ),
        );

        append(root, [wrap]);
    };
}
