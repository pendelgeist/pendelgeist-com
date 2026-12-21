import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PAGES = {
  home: path.join(__dirname, '../public/index.html'),
  vqar: path.join(__dirname, '../public/vqar/index.html'),
  eva: path.join(__dirname, '../public/eva-tv/index.html'),
  'eva-sources': path.join(__dirname, '../public/eva-tv/sources/index.html'),
  graphql: path.join(__dirname, '../public/graphql/index.html'),
  nasubi: path.join(__dirname, '../public/nasubi/index.html'),
  'anime-stat-sheet': path.join(__dirname, '../public/anime-stat-sheet/index.html'),
  games: path.join(__dirname, '../public/games/index.html'),
};

/** The inline <head> script, whitespace-normalized so indentation isn't the diff. */
function prePaintScript(htmlPath) {
  const html = fs.readFileSync(htmlPath, 'utf-8');
  const { document } = new JSDOM(html).window;
  const script = [...document.querySelectorAll('head script:not([src])')]
    .find(s => s.textContent.includes('pendelgeist:theme'));
  return script?.textContent.replace(/\s+/g, ' ').trim() ?? null;
}

// The pre-paint script is duplicated into every page on purpose - it has to run
// before the first paint, so it can't be an external module. Nothing but this
// test stops the copies drifting once one of them is edited.
test('every page carries the same pre-paint theme script', () => {
  const [reference, ...rest] = Object.entries(PAGES);
  const expected = prePaintScript(reference[1]);
  assert.ok(expected, `expected ${reference[0]} to carry a pre-paint script`);

  for (const [name, htmlPath] of rest) {
    assert.equal(
      prePaintScript(htmlPath), expected,
      `${name}'s pre-paint theme script has drifted from ${reference[0]}'s`
    );
  }
});

// The script reads the same storage keys theme.js writes; a rename on one side
// only shows up as a flash of the wrong theme, which is easy to miss.
test('the pre-paint script and theme.js agree on the storage keys', () => {
  const themeJs = fs.readFileSync(path.join(__dirname, '../public/theme.js'), 'utf-8');
  const script = prePaintScript(PAGES.home);

  for (const key of ["'pendelgeist:theme'", "'pendelgeist:theme:palette:'"]) {
    assert.ok(themeJs.includes(key), `expected theme.js to use ${key}`);
    assert.ok(script.includes(key.replaceAll("'", '')), `expected the pre-paint script to use ${key}`);
  }
});

// A shared link names its theme as ?theme=, and the script has to honor it
// before first paint or the page flashes the reader's own theme first.
test('the pre-paint script reads the same ?theme= link parameter theme.js does', () => {
  const themeJs = fs.readFileSync(path.join(__dirname, '../public/theme.js'), 'utf-8');
  assert.ok(themeJs.includes("const LINK_PARAM = 'theme';"));
  assert.ok(prePaintScript(PAGES.home).includes(".get('theme')"));
});

// What used to sit behind a "Guide" link is said in place on each page (an intro
// line, a legend, a note beside what it qualifies), not in a hidden panel.
for (const [name, htmlPath] of Object.entries(PAGES)) {
  test(`${name} page has no Guide link or hidden guidelines panel`, () => {
    const { document } = new JSDOM(fs.readFileSync(htmlPath, 'utf-8')).window;
    assert.equal(document.getElementById('infoToggle'), null);
    assert.equal(document.getElementById('guidelines'), null);
  });
}

test('the Eva TV page shows its entry-type legend and spoiler warning up front', () => {
  const { document } = new JSDOM(fs.readFileSync(PAGES.eva, 'utf-8')).window;
  const legend = document.querySelector('.eva-legend');
  for (const kind of ['character', 'fact', 'theory', 'unknowable']) {
    assert.ok(legend.querySelector(`.legend-${kind}`), `expected a ${kind} dot in the legend`);
  }
  assert.match(legend.textContent, /Spoilers throughout/);
});

for (const [name, htmlPath] of Object.entries(PAGES)) {
  test(`${name} page loads the theme picker script and has a nav to attach it to`, () => {
    const html = fs.readFileSync(htmlPath, 'utf-8');
    const { document } = new JSDOM(html).window;

    assert.ok(document.querySelector('script[src="/theme.js"]'), 'expected a script tag loading /theme.js');
    assert.ok(document.querySelector('nav'), 'expected a <nav> for theme.js to attach the picker to');
  });

  test(`${name} page applies a saved theme before first paint`, () => {
    const html = fs.readFileSync(htmlPath, 'utf-8');
    const { document } = new JSDOM(html).window;

    const headScripts = [...document.querySelectorAll('head script:not([src])')].map(s => s.textContent);
    assert.ok(
      headScripts.some(s => s.includes('pendelgeist:theme') && s.includes('data-theme')),
      'expected an inline <head> script applying a saved theme before paint'
    );
  });
}

// PAGES is written out by hand, so a new page could otherwise skip every check here.
test('PAGES lists every page on the site', () => {
  const publicDir = path.join(__dirname, '../public');
  const found = fs.readdirSync(publicDir, { recursive: true })
    .filter(file => file.endsWith('.html'))
    .map(file => path.join(publicDir, file));
  assert.deepEqual(found.sort(), Object.values(PAGES).sort());
});

test('every page has its own meta description', () => {
  const seen = new Map();
  for (const [name, htmlPath] of Object.entries(PAGES)) {
    const { document } = new JSDOM(fs.readFileSync(htmlPath, 'utf-8')).window;
    const tags = document.querySelectorAll('head meta[name="description"]');
    assert.equal(tags.length, 1, `expected ${name} to have exactly one meta description`);

    const text = tags[0].content.trim();
    // Search results cut a description off at roughly 160 characters.
    assert.ok(text.length >= 50 && text.length <= 160, `${name}'s description is ${text.length} characters`);
    assert.ok(!seen.has(text), `${name} has the same description as ${seen.get(text)}`);
    seen.set(text, name);
  }
});
