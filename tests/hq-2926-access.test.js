'use strict';

// Checks for hq#2926: what a keyboard or a screen reader needs on every page.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('assets/site.css');

function color(name) { return css.match(new RegExp('--' + name + ':\\s*(#[0-9A-Fa-f]{6})'))[1]; }
function light(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('the focus ring can be seen on paper and on the dark bands', () => {
  assert.match(css, /\n:focus-visible\{outline:3px solid var\(--ink\)/);
  assert.match(css, /\.top :focus-visible,.*\{outline-color:var\(--pencil\)\}/);
  assert.ok(contrast(color('ink'), color('paper')) >= 3);
  assert.ok(contrast(color('pencil'), color('board')) >= 3);
});

test('every page has a main part and the script that adds the skip link', () => {
  const pages = fs.readdirSync(root, { recursive: true }).map(String)
    .filter((f) => f.endsWith('.html') && !/(^|[\\/])(node_modules|\.git)[\\/]/.test(f));
  for (const page of pages) {
    const html = read(page);
    assert.match(html, /<main[ >]/, page);
    // The practice room is its own app and carries the link in its page.
    if (!/<a class="skip" href="#main"/.test(html)) assert.match(html, /assets\/site\.js/, page);
  }
  assert.match(read('assets/site.js'), /Skip to content/);
});
