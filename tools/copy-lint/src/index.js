'use strict';
const fs = require('fs');
const path = require('path');
const { RULES } = require('./rules');
const { BRANDS, getBrand } = require('./brands');

// Replace a span with spaces, keeping newlines, so every index still maps to the
// same line and column in the original file.
const blank = (s) => s.replace(/[^\n]/g, ' ');
function maskRe(text, re, keep) {
  return text.replace(re, (...a) => (keep ? keep(...a) : blank(a[0])));
}

function maskDisabled(text) {
  const lines = text.split('\n');
  let off = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/copy-lint-enable/.test(l)) { off = false; lines[i] = blank(l); continue; }
    if (/copy-lint-disable(?!-)/.test(l)) { off = true; lines[i] = blank(l); continue; }
    if (off || /copy-lint-disable-line/.test(l)) lines[i] = blank(l);
    if (/copy-lint-disable-next-line/.test(l)) { lines[i] = blank(l); if (i + 1 < lines.length) lines[i + 1] = blank(lines[i + 1]); i++; }
  }
  return lines.join('\n');
}

const URL_RE = /\b(?:https?:\/\/|mailto:|www\.)[^\s<>"')\]]+|[\w.+-]+@[\w-]+\.[\w.-]+/g;
const KEEP_ATTRS = /\s(alt|title|aria-label|placeholder|content)\s*=\s*("([^"]*)"|'([^']*)')/gi;

function maskHtml(text) {
  let t = maskRe(text, /<(script|style|code|pre|svg)\b[\s\S]*?<\/\1\s*>/gi);
  t = maskRe(t, /<!--[\s\S]*?-->/g);
  // Tags: blank everything except the human-readable attribute values.
  t = maskRe(t, /<[^>]*>/g, (tag) => {
    let out = blank(tag);
    let m;
    KEEP_ATTRS.lastIndex = 0;
    while ((m = KEEP_ATTRS.exec(tag))) {
      const val = m[3] !== undefined ? m[3] : m[4];
      const at = m.index + m[0].length - val.length - 1;
      out = out.slice(0, at) + val + out.slice(at + val.length);
    }
    return out;
  });
  // Entities that are dashes or bangs count as the character itself.
  t = t.replace(/&(mdash|#8212|#x2014);/gi, (e) => '—' + ' '.repeat(e.length - 1));
  t = t.replace(/&(excl|#33|#x21);/gi, (e) => '!' + ' '.repeat(e.length - 1));
  t = t.replace(/&[a-z0-9#]+;/gi, blank);
  return t;
}

function maskMarkdown(text) {
  let t = maskRe(text, /^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm);
  t = maskRe(t, /`[^`\n]+`/g);
  t = maskRe(t, /<!--[\s\S]*?-->/g);
  t = maskRe(t, /\]\([^)\s]*(?:\s+"[^"]*")?\)/g, (s) => ']' + blank(s.slice(1)));
  t = maskRe(t, /<\/?[a-z][^>]*>/gi);
  return t;
}

function formatOf(file) {
  const ext = path.extname(file || '').toLowerCase();
  if (['.html', '.htm', '.svg', '.xml'].includes(ext)) return 'html';
  if (['.md', '.markdown', '.mdx'].includes(ext)) return 'md';
  return 'txt';
}

function prepare(text, format) {
  let t = maskDisabled(text);
  if (format === 'html') t = maskHtml(t);
  else if (format === 'md') t = maskMarkdown(t);
  return maskRe(t, URL_RE);
}

function position(text, index) {
  let line = 1, last = -1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) { line++; last = i; }
  return { line, column: index - last };
}

function lintText(text, { brand = 'default', format = 'txt', file, forbid = [] } = {}) {
  const b = getBrand(brand);
  if (b.requiresForbid && !forbid.length) throw new Error(`brand "${brand}" needs the terms it forbids (forbid / --forbid)`);
  const extra = forbid.map((t) => (typeof t === 'string' ? { term: t, why: `forbidden on ${b.label}`, caseSensitive: false } : t));
  const prose = prepare(text, format);
  const ids = extra.length && !b.rules.includes('forbidden-terms') ? [...b.rules, 'forbidden-terms'] : b.rules;
  const findings = [];
  for (const id of ids) {
    const rule = RULES[id];
    if (!rule) throw new Error(`brand "${brand}" names unknown rule "${id}"`);
    const o = id === 'forbidden-terms' ? [...(b.options[id] || []), ...extra] : b.options[id];
    for (const f of rule(prose, o)) {
      findings.push({ file, rule: id, ...position(text, f.index), match: f.match, message: f.message });
    }
  }
  findings.sort((a, b2) => a.line - b2.line || a.column - b2.column);
  return findings;
}

function lintFile(file, opts = {}) {
  return lintText(fs.readFileSync(file, 'utf8'), { format: formatOf(file), ...opts, file });
}

const TEXT_EXT = new Set(['.html', '.htm', '.md', '.markdown', '.mdx', '.txt']);
function walk(target, exts = TEXT_EXT, out = []) {
  const st = fs.statSync(target);
  if (st.isFile()) { out.push(target); return out; }
  for (const name of fs.readdirSync(target).sort()) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = path.join(target, name);
    const s = fs.statSync(p);
    if (s.isDirectory()) walk(p, exts, out);
    else if (exts.has(path.extname(name).toLowerCase())) out.push(p);
  }
  return out;
}

function lintPaths(paths, opts = {}) {
  const files = paths.flatMap((p) => walk(p));
  return files.flatMap((f) => lintFile(f, opts));
}

function formatFindings(findings) {
  return findings.map((f) => `${f.file || '<text>'}:${f.line}:${f.column}  ${f.rule}  ${JSON.stringify(f.match)}  ${f.message}`).join('\n');
}

module.exports = { lintText, lintFile, lintPaths, formatFindings, formatOf, prepare, BRANDS, RULES };
