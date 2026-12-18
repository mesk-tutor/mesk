// The language registry. Adding a language means adding one file in /i18n and one
// import line here: every string, direction, font choice and numeral set comes from
// that file, so no user-facing text lives in code.
import arEG from '../i18n/ar-EG.js';
import arMSA from '../i18n/ar.js';
import en from '../i18n/en.js';
import fr from '../i18n/fr.js';
import es from '../i18n/es.js';

export const LOCALES = [arEG, arMSA, en, fr, es];

// Arabic is the primary language, so Egyptian colloquial Arabic is the default.
export const DEFAULT_UI_LANG = 'ar-EG';

export function getLocale(code) {
    return LOCALES.find((pack) => pack._meta.code === code) || LOCALES[0];
}

function lookup(pack, key) {
    return key.split('.').reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), pack);
}

// Numerals follow the language: each pack carries its own digits, and an empty
// string keeps Latin digits.
export function localizeDigits(text, pack) {
    const digits = pack._meta.digits;
    if (!digits || digits.length < 10) return text;
    return String(text).replace(/[0-9]/g, (digit) => digits[Number(digit)]);
}

export function t(pack, key, vars) {
    const value = lookup(pack, key);
    // A missing key shows its own path, so a gap is visible instead of blank.
    if (typeof value !== 'string') return key;
    // The pack's own numerals change with its language; a value substituted in, such
    // as the student's own question, is left exactly as written.
    const template = localizeDigits(value, pack);
    if (!vars) return template;
    return template.replace(/\{(\w+)\}/g, (whole, name) => {
        const value = vars[name];
        if (value === undefined) return whole;
        // A number the app counted (a step, a total) follows the language; a value
        // the student wrote, such as their own question, is echoed exactly.
        return typeof value === 'number' ? localizeDigits(String(value), pack) : String(value);
    });
}

export function tList(pack, key) {
    const value = lookup(pack, key);
    return Array.isArray(value) ? value.map((item) => localizeDigits(item, pack)) : [];
}

export function tRecord(pack, key) {
    const value = lookup(pack, key);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).map(([id, label]) => [id, localizeDigits(String(label), pack)]));
}

// A model instruction is not interface text: its digits stay Latin, so a prompt can
// never say "the 0-based index" with an Arabic-Indic zero the model may misread.
export function translateRaw(pack, key, vars) {
    const value = lookup(pack, key);
    if (typeof value !== 'string') return key;
    if (!vars) return value;
    return value.replace(/\{(\w+)\}/g, (whole, name) => (vars[name] === undefined ? whole : String(vars[name])));
}

// The raw value under a key, for data such as the demo exercise sets.
export function raw(pack, key) {
    return lookup(pack, key);
}

export function stageLabel(pack, stage) {
    return stage ? t(pack, `stages.${stage}`) : '';
}

export function gradeLabel(pack, stage, grade) {
    if (!stage || grade === '' || grade === null || grade === undefined) return '';
    return tList(pack, `grades.${stage}`)[Number(grade)] || '';
}

export function subjectLabel(pack, id) {
    return tRecord(pack, 'subjectNames')[id] || id;
}

// The Arabic face is bundled and used for any Arabic text, wherever it appears.
export function fontClass(pack) {
    return pack._meta.font === 'arabic' ? 'ml-arabic' : 'ml-latin';
}
