#!/usr/bin/env node
'use strict';
// Usage: copy-lint [--brand default|td|gtr-v3|mick] [--forbid <term>]... [--json] <file or dir>...
const { lintPaths, formatFindings, BRANDS } = require('../src/index');

const args = process.argv.slice(2);
let brand = 'default', json = false;
const forbid = [];
const paths = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--brand') brand = args[++i];
  else if (a.startsWith('--brand=')) brand = a.slice(8);
  else if (a === '--json') json = true;
  else if (a === '--forbid') forbid.push(args[++i]);
  else if (a === '--list-brands') { for (const [k, v] of Object.entries(BRANDS)) console.log(`${k}\t${v.label}\t${v.rules.join(', ')}`); process.exit(0); }
  else if (a === '-h' || a === '--help') { console.log('copy-lint [--brand <name>] [--forbid <term>]... [--json] [--list-brands] <file or dir>...'); process.exit(0); }
  else paths.push(a);
}
if (!paths.length) { console.error('copy-lint: give at least one file or directory'); process.exit(2); }
let findings;
try { findings = lintPaths(paths, { brand, forbid }); } catch (e) { console.error(`copy-lint: ${e.message}`); process.exit(2); }
if (json) console.log(JSON.stringify(findings, null, 2));
else if (findings.length) console.log(formatFindings(findings));
if (!json) console.error(`copy-lint (${brand}): ${findings.length} finding${findings.length === 1 ? '' : 's'}`);
process.exit(findings.length ? 1 : 0);
