import { el, clear } from './dom.js';
import { state } from './state.js';
import { t, gradeLabel } from './i18n.js';
import { config } from './config.js';
import { initPi } from './pi.js';
import { mountOnboarding } from './screens/onboarding.js';
import { mountAsk } from './screens/ask.js';
import { mountSettings } from './screens/settings.js';
import { mountExercises } from './screens/exercises.js';
import { mountPlaceholder } from './screens/placeholder.js';
import { mountReview } from './screens/review.js';
import { mountProgress } from './screens/progress.js';
import { mountParent } from './screens/parent.js';
import { mountLegal } from './screens/legal.js';
import { mountSupport } from './screens/support.js';

// Every screen the app has, in navigation order. A screen with no mount is a
// placeholder from a later stage; it still shows in the navigation.
const SCREENS = [
    { path: '/', key: 'nav.start', mount: mountOnboarding },
    { path: '/ask', key: 'nav.ask', mount: mountAsk },
    { path: '/exercises', key: 'nav.exercises', mount: mountExercises },
    { path: '/review', key: 'nav.review', mount: mountReview },
    { path: '/progress', key: 'nav.progress', mount: mountProgress },
    { path: '/plan', key: 'nav.plan', soon: true },
    { path: '/parent', key: 'nav.parent', mount: mountParent },
    // The support payment: reached from settings, not a tab of its own.
    { path: '/support', key: 'pay.title', mount: mountSupport, hidden: true },
    // The Pi portal asks for these two URLs, so they are real routes.
    { path: '/privacy', key: 'legal.privacyTitle', mount: mountLegal('privacy'), hidden: true },
    { path: '/terms', key: 'legal.termsTitle', mount: mountLegal('terms'), hidden: true },
    { path: '/settings', key: 'nav.settings', mount: mountSettings },
];

function currentScreen() {
    const raw = (location.hash || '').replace(/^#/, '');
    const path = raw === '' ? '/' : raw;
    return SCREENS.find((screen) => screen.path === path) || SCREENS[0];
}

function go(path) {
    location.hash = '#' + path;
}

function render() {
    const pack = state.pack();
    const root = document.getElementById('app');
    const profile = state.profile;
    const screen = currentScreen();

    document.documentElement.lang = pack._meta.bcp47;
    document.documentElement.dir = pack._meta.dir;
    document.title = t(pack, 'app.name');

    const ctx = {
        state,
        go,
        rerender: render,
        t: (key, vars) => t(state.pack(), key, vars),
        te: (key, vars) => t(state.explainPack(), key, vars),
    };

    const where = profile.stage && profile.grade !== '' ? gradeLabel(pack, profile.stage, profile.grade) : '';

    const bar = el(
        'header',
        { class: 'ml-bar' },
        el(
            'div',
            { class: 'ml-bar-top' },
            el(
                'div',
                { class: 'ml-brand' },
                el('span', { class: 'ml-brand-name', text: t(pack, 'app.name') }),
                el('span', { class: 'ml-brand-tag', text: t(pack, 'app.tagline') }),
            ),
            where ? el('span', { class: 'ml-where', text: where }) : null,
        ),
        el(
            'nav',
            { class: 'ml-nav', 'aria-label': t(pack, 'nav.start') },
            SCREENS.filter((item) => !item.hidden).map((item) =>
                el('a', {
                    class: `ml-nav-item${item.path === screen.path ? ' is-current' : ''}`,
                    href: '#' + item.path,
                    'aria-current': item.path === screen.path ? 'page' : null,
                    text: t(pack, item.key),
                }),
            ),
        ),
    );

    const main = el('main', { class: 'ml-main' });
    clear(root);
    root.append(
        el(
            'div',
            { class: 'ml-shell' },
            bar,
            main,
            el(
                'footer',
                { class: 'ml-foot' },
                el('p', { text: t(pack, 'app.closing') }),
                el('p', { class: 'ml-version', dir: 'ltr', text: config.version }),
            ),
        ),
    );

    if (screen.mount) screen.mount(main, ctx);
    else mountPlaceholder(main, ctx, screen.key);
}

state.load();
window.addEventListener('hashchange', render);
render();

initPi();

// A service worker makes the app installable and gives it a cached shell offline.
// It is registered only over http(s); a page opened from a file cannot use one.
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {
            // Registration can be refused, such as in a private window. The app works anyway.
        });
    });
}
