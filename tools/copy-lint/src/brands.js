'use strict';
// Brand profiles. Each lists the rules it runs and the options those rules take.
// Sources (hq): CLAUDE.md "Language: American English only"; ai-instructions
// global/02-communication.md (no em dashes, no exclamation points, no decorative
// emoji); trip-deputy CLAUDE.md (Western, never police; affiliate firewall);
// marketing/personas/ground-truth-racing.md (v3 cards: "tyre", no "!", no em dash);
// notes/ai-persona-research-2026-09-30.md (Mick Cairn: no real-name surface).

const BASE = ['em-dash', 'exclamation', 'american-spelling'];

// The exact lists trip-deputy's build enforces (scripts/build.js, POLICE_TERMS and
// the firewall loop). Keep them in step with that file.
const TD_POLICE_TERMS = ['sheriff', 'sheriffs', 'badge', 'badges', 'police', 'law enforcement', 'lawman', 'marshal', 'marshals', 'cop', 'cops', 'arrest', 'handcuffs', 'patrol', 'officer'];
const TD_FIREWALL = ['travel insurance', 'credit card', 'no-fee card', 'travel card'];

const BRANDS = {
  default: {
    label: 'Fleet house style',
    rules: [...BASE],
    options: {},
  },
  td: {
    label: 'TripDeputy (Western, never police)',
    rules: [...BASE, 'forbidden-terms'],
    options: {
      'forbidden-terms': [
        ...TD_POLICE_TERMS.map((t) => ({ term: t, why: 'police word; TripDeputy is Western, never police' })),
        ...TD_FIREWALL.map((t) => ({ term: t, why: 'affiliate firewall phrase' })),
      ],
    },
  },
  'gtr-v3': {
    label: 'Ground Truth Racing v3 cards',
    rules: [...BASE, 'required-spelling'],
    options: {
      // GTR writes "tyre" (the sport's own word) and is otherwise American.
      'american-spelling': { allow: ['tyre', 'tyres'] },
      'required-spelling': [{ pattern: 'tires?', want: 'tyre' }],
    },
  },
  mick: {
    label: 'Mick Cairn (pen name)',
    // The identity rule is "no real-name surface on a Mick property". The
    // names are never written into this package, because adopters vendor it into
    // repos that are served in public. The adopter passes them at run time:
    // `forbid` in the API or `--forbid` on the CLI (for example from a CI variable).
    rules: [...BASE, 'forbidden-terms'],
    options: { 'forbidden-terms': [] },
    requiresForbid: true,
  },
};

function getBrand(name) {
  const b = BRANDS[name || 'default'];
  if (!b) throw new Error(`unknown brand "${name}"; known: ${Object.keys(BRANDS).join(', ')}`);
  return b;
}

module.exports = { BRANDS, getBrand, TD_POLICE_TERMS, TD_FIREWALL };
