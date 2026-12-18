// The student's profile, kept on the device.
//
// There is no API key here and no provider address: the key lives on the server.
// What the app stores is the student's own choices and their exercise results.
import { DEFAULT_UI_LANG, getLocale } from './i18n.js';
import { config } from './config.js';

const KEY = 'mesk.profile.v1';
const DEVICE_KEY = 'mesk.device.v1';

const defaults = {
    uiLang: DEFAULT_UI_LANG,
    explainLang: DEFAULT_UI_LANG,
    stage: '',
    grade: '',
    subjects: [],
    onboarded: false,
    aiMode: config.ai.mode,
    // One difficulty level per subject, moved by the exercise streaks.
    levels: {},
    // Exercise rounds, newest last. The progress screen reads this in a later stage.
    exerciseLog: [],
};

function readJson(key) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

function writeJson(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch {
        // Storage can be blocked or full. The app still works, it just forgets.
        return false;
    }
}

export const state = {
    profile: { ...defaults },
    // A question handed over from the exercises screen, carried in memory only.
    handoff: null,

    load() {
        const stored = readJson(KEY);
        if (stored) Object.assign(this.profile, stored);
        if (!Array.isArray(this.profile.subjects)) this.profile.subjects = [];
        if (!this.profile.levels || typeof this.profile.levels !== 'object') this.profile.levels = {};
        if (!Array.isArray(this.profile.exerciseLog)) this.profile.exerciseLog = [];
        return this;
    },

    save() {
        return writeJson(KEY, this.profile);
    },

    patch(next) {
        Object.assign(this.profile, next);
        this.save();
    },

    // A stable random id per device, so the server can rate limit per device rather
    // than per network. It carries nothing about the student.
    deviceId() {
        try {
            let id = localStorage.getItem(DEVICE_KEY);
            if (!id) {
                id = 'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
                localStorage.setItem(DEVICE_KEY, id);
            }
            return id;
        } catch {
            return 'dev-memory';
        }
    },

    levelFor(subjectId) {
        const stored = Number(this.profile.levels[subjectId]);
        if (!stored) return config.exercises.defaultLevel;
        return Math.min(config.exercises.levels, Math.max(1, stored));
    },

    setLevel(subjectId, level) {
        const clamped = Math.min(config.exercises.levels, Math.max(1, level));
        this.patch({ levels: { ...this.profile.levels, [subjectId]: clamped } });
        return clamped;
    },

    logRound(round) {
        this.patch({ exerciseLog: this.profile.exerciseLog.concat([round]).slice(-config.exercises.logLimit) });
    },

    pack() {
        return getLocale(this.profile.uiLang);
    },

    explainPack() {
        return getLocale(this.profile.explainLang);
    },
};
