// App configuration.
//
// Nothing here names the app's own host: every URL is relative, so the same files
// run on a .pi domain, on localhost or on any static host without edits. The AI
// provider's address and key live on the server, never in this folder.
export const config = {
    version: '0.7.1',

    ai: {
        // 'auto' - use the server when it is there, fall back to demo when it is not.
        // 'demo' - never call the server.
        mode: 'auto',
        proxyPath: './api/tutor',
        // The tutor keeps the thread: this many recent messages travel with each request.
        historyLimit: 10,
        // The model the app asks for. It is the only provider detail that lives in the
        // browser, and it is not a secret: the key and the provider's address stay on
        // the server. AI_MODEL there overrides this, so an operator can change models
        // without touching the app.
        model: 'gemini-4-hydrogen',
        image: { maxEdge: 1024, quality: 0.82 },
        timeoutMs: 60000,
    },

    review: {
        // A document costs the provider far more than a question does, so the pages are
        // capped here and again on the server.
        maxPages: 6,
        summaryPoints: 5,
        cardCount: 6,
        quizCount: 4,
        // A page is rendered a little larger than a photo: the text has to stay legible.
        image: { maxEdge: 1400, quality: 0.8 },
    },

    exercises: {
        count: 5,
        levels: 3,
        defaultLevel: 2,
        // Two in a row either way moves the difficulty, as the spec asks.
        streak: 2,
        logLimit: 30,
    },

    contact: {
        // The address the privacy and terms pages give a student or a parent. It is not
        // translated and not repeated in the language packs: the legal screen renders it
        // as a mailto link, so there is one address to change, here.
        // The public contact address: the KarmaTec channel address, never a personal one.
        // While this is empty the legal pages leave the contact section out entirely.
        email: 'Karmatec5@gmail.com',
    },

    pi: {
        // js/pi.js is the only file that may touch the Pi SDK, and it loads it only
        // inside Pi Browser. Sign-in is optional: without it every screen still works.
        enabled: true,
        sdkUrl: 'https://sdk.minepi.com/pi-sdk.js',
        version: '2.0',
        // The app is registered on Testnet, so the SDK runs in Pi's sandbox. Set this to
        // false only when the Mainnet app is approved.
        sandbox: true,
        storageKey: 'mesk.pi.v1',
    },
};
