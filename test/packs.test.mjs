// The language packs and the Pi seam.
//
//   node --test test/packs.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { LOCALES } from '../js/i18n.js';
import { config } from '../js/config.js';
import arEG from '../i18n/ar-EG.js';
import ar from '../i18n/ar.js';
import en from '../i18n/en.js';
import fr from '../i18n/fr.js';
import es from '../i18n/es.js';

const PACKS = { 'ar-EG': arEG, ar, en, fr, es };

function flatten(node, prefix = '', out = {}) {
    for (const [key, value] of Object.entries(node)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (Array.isArray(value)) out[path] = value.map((item) => (item && typeof item === 'object' ? JSON.stringify(item) : item));
        else if (value && typeof value === 'object') flatten(value, path, out);
        else out[path] = value;
    }
    return out;
}

function tokens(text) {
    return [...String(text).matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort().join(',');
}

test('every language carries exactly the same keys', () => {
    const reference = Object.keys(flatten(en)).sort();
    for (const [code, pack] of Object.entries(PACKS)) {
        const keys = Object.keys(flatten(pack)).sort();
        const missing = reference.filter((key) => !keys.includes(key));
        const extra = keys.filter((key) => !reference.includes(key));
        assert.deepEqual(missing, [], `${code} is missing keys`);
        assert.deepEqual(extra, [], `${code} has keys the others do not`);
    }
});

test('a translated string keeps the placeholders of the original', () => {
    const reference = flatten(en);
    for (const [code, pack] of Object.entries(PACKS)) {
        const flat = flatten(pack);
        for (const [key, value] of Object.entries(reference)) {
            if (typeof value !== 'string' || !value.includes('{')) continue;
            assert.equal(tokens(flat[key]), tokens(value), `${code}.${key} lost a placeholder`);
        }
    }
});

test('every language has a name, a direction and its own numerals setting', () => {
    for (const [code, pack] of Object.entries(PACKS)) {
        assert.equal(pack._meta.code, code);
        assert.ok(pack._meta.native);
        assert.ok(['rtl', 'ltr'].includes(pack._meta.dir));
        assert.equal(typeof pack._meta.digits, 'string');
        assert.ok(pack.app.name.length > 0);
    }
    // The registry the app actually uses must list all five.
    assert.deepEqual(LOCALES.map((pack) => pack._meta.code), ['ar-EG', 'ar', 'en', 'fr', 'es']);
    assert.equal(arEG._meta.dir, 'rtl');
    assert.equal(ar._meta.dir, 'rtl');
    for (const pack of [en, fr, es]) assert.equal(pack._meta.dir, 'ltr');
});

test('the contact line is one address, held in config, in every language', () => {
    // The address is the same for everybody, so it is not translated and not typed into
    // five packs: each pack carries the sentence that leads into it, and the screen
    // renders the address from config.
    assert.match(config.contact.email, /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i);
    for (const [code, pack] of Object.entries(PACKS)) {
        const flat = flatten(pack);
        for (const key of ['legal.privacy.contactBody', 'legal.terms.contactBody']) {
            assert.ok(flat[key] && flat[key].length > 5, `${code}.${key} is missing`);
            assert.ok(!flat[key].includes('@'), `${code}.${key} carries the address itself instead of using config`);
        }
    }
});

test('every language can explain the support payment', () => {
    // The payment screen has to say, in the student's own language, that this is one
    // payment and not a subscription, and it has to cover every outcome.
    const required = [
        'pay.title',
        'pay.intro',
        'pay.notSubscription',
        'pay.amountLabel',
        'pay.button',
        'pay.open',
        'pay.working',
        'pay.success',
        'pay.cancelled',
        'pay.failed',
        'pay.unavailable',
        'pay.notConfigured',
        'pay.testnet',
        'pay.backToApp',
        'pay.memo',
    ];
    for (const [code, pack] of Object.entries(PACKS)) {
        const flat = flatten(pack);
        for (const key of required) {
            assert.ok(typeof flat[key] === 'string' && flat[key].length > 0, `${code}.${key} is missing`);
        }
        // The memo is what the student sees in the Pi wallet, so it is in their language too.
        assert.ok(flat['pay.memo'].length > 3, `${code}.pay.memo is too short to be useful`);
    }
});

test('the legal pages say the things they have to say', () => {
    // These are the promises the app makes to a student in Egypt; every language has to
    // carry all of them.
    const required = [
        'legal.privacy.deviceBody',
        'legal.privacy.aiBody',
        'legal.privacy.freeBody',
        'legal.privacy.parentBody',
        'legal.terms.useBody',
        'legal.terms.aiBody',
    ];
    for (const [code, pack] of Object.entries(PACKS)) {
        const flat = flatten(pack);
        for (const key of required) {
            assert.ok(flat[key] && flat[key].length > 40, `${code}.${key} is missing or too short`);
        }
    }
});
