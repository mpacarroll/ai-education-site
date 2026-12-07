'use strict';
const { BRITISH } = require('./spelling');

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Each rule: (text, options) => [{ index, length, match, message }]
const RULES = {
  'em-dash': (text) => {
    const out = [];
    const re = /—|(?<=\S) -- (?=\S)/g;
    let m;
    while ((m = re.exec(text))) {
      out.push({ index: m.index, length: m[0].length, match: m[0], message: m[0] === '—' ? 'em dash; use a comma, colon, period or parentheses' : 'double hyphen used as a dash' });
    }
    return out;
  },

  exclamation: (text) => {
    const out = [];
    // A "!" that ends a word or sentence. Not "!=", not markdown "![", not "<!".
    const re = /(?<=[\p{L}\p{N})\]"'’”*_])!+(?=$|[\s"'’”)\]*_.,;:?<])/gu;
    let m;
    while ((m = re.exec(text))) out.push({ index: m.index, length: m[0].length, match: m[0], message: 'exclamation point' });
    return out;
  },

  'american-spelling': (text, opts = {}) => {
    const allow = new Set((opts.allow || []).map((w) => w.toLowerCase()));
    const out = [];
    for (const [stem, want] of BRITISH) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}_\\-./@])${stem}(?![\\p{L}\\p{N}_]|\\.[a-z])`, 'giu');
      let m;
      while ((m = re.exec(text))) {
        if (allow.has(m[0].toLowerCase())) continue;
        out.push({ index: m.index, length: m[0].length, match: m[0], message: `British spelling; American is "${want}"` });
      }
    }
    return out;
  },

  'forbidden-terms': (text, terms = []) => {
    const out = [];
    for (const t of terms) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}_])${esc(t.term)}(?![\\p{L}\\p{N}_])`, t.caseSensitive ? 'gu' : 'giu');
      let m;
      while ((m = re.exec(text))) out.push({ index: m.index, length: m[0].length, match: m[0], message: `"${t.term}": ${t.why}` });
    }
    return out;
  },

  'required-spelling': (text, list = []) => {
    const out = [];
    for (const r of list) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}_])${r.pattern}(?![\\p{L}\\p{N}_])`, 'giu');
      let m;
      while ((m = re.exec(text))) out.push({ index: m.index, length: m[0].length, match: m[0], message: `this brand writes "${r.want}"` });
    }
    return out;
  },
};

module.exports = { RULES };
