import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { contrastRatio } from '../public/theme-palette.js';

/**
 * WCAG AA contrast check for every fixed (non-random) theme's real CSS color
 * pairings, read out of public/styles.css itself. The Random theme already
 * gets its own generated-palette coverage in theme-palette.test.js; this file is for the themes whose colors are
 * hand-picked and so can't self-correct the way rollPalette() does.
 *
 * Regression coverage for a real bug: several components render text/borders
 * on top of --color-chrome (nav bar, filter bars, eva's chrome-styled
 * buttons) using --color-text or --color-accent instead of --color-nav-link.
 * In the default Light theme, --color-chrome is intentionally
 * close to (or identical to) --color-accent, so that mismatch produces
 * unreadable or fully invisible text.
 */

const MIN_NORMAL = 4.5;
const MIN_LARGE = 3.0;
const MIN_UI = 3.0; // non-text UI component / border contrast, WCAG 1.4.11

function hex(spec) {
  const s = spec.replace('#', '');
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const css = fs.readFileSync(new URL('../public/styles.css', import.meta.url), 'utf-8');

/** The --color-* declarations of the one rule with exactly this selector. */
function colorsIn(selector) {
  const start = css.indexOf(`\n${selector} {`);
  assert.notEqual(start, -1, `styles.css has no "${selector}" rule`);
  const block = css.slice(start, css.indexOf('\n}', start));
  return Object.fromEntries([...block.matchAll(/--color-([a-z-]+):\s*([^;]+);/g)].map(([, key, value]) => [key, value]));
}

/** `light-dark(a, b)` as whichever side the theme's color-scheme picks. */
function resolve(colors, side) {
  return Object.fromEntries(Object.entries(colors).map(([key, value]) => {
    const pair = /^light-dark\((#\w+), (.+)\)$/.exec(value);
    return [key, pair ? pair[side] : value];
  }));
}

const base = colorsIn(':root');
const themed = (id) => colorsIn(`:root[data-theme="${id}"]`);
const manga = colorsIn(':root[data-theme^="manga"]');

/** Each fixed theme's colors, cascaded the way the browser would. */
const THEMES = {
  Light: resolve(base, 1),
  Dark: resolve(base, 2),
  Vaporwave: themed('vaporwave'),
  'FFVII Menu': themed('ffvii'),
  'Shoujo Manga': { ...manga, ...themed('manga-shoujo') },
  'Seinen Manga': { ...manga, ...themed('manga-seinen-cinema') },
  'Game Boy': themed('gameboy'),
  'Eva-01': themed('eva-01'),
};

test('every fixed theme the picker offers is checked here', () => {
  const themeJs = fs.readFileSync(new URL('../public/theme.js', import.meta.url), 'utf-8');
  const offered = [...themeJs.matchAll(/\{ id: '([\w-]+)'/g)].map(([, id]) => id).filter(id => id !== 'system' && id !== 'random');
  assert.equal(offered.length, Object.keys(THEMES).length, `the picker offers ${offered.join(', ')}`);
});

for (const [name, t] of Object.entries(THEMES)) {
  const bg = hex(t.bg);
  const surface = hex(t.surface);
  const chrome = hex(t.chrome);
  const text = hex(t.text);
  const accent = hex(t.accent);
  const muted = hex(t.muted);
  const navLink = hex(t['nav-link']);
  const title = hex(t.title);

  test(`${name}: page-level text/accent/muted meet AA against bg`, () => {
    assert.ok(contrastRatio(text, bg) >= MIN_NORMAL, `body text vs bg: ${contrastRatio(text, bg).toFixed(2)}`);
    assert.ok(contrastRatio(accent, bg) >= MIN_LARGE, `.section h2/.loading (accent) vs bg: ${contrastRatio(accent, bg).toFixed(2)}`);
    assert.ok(contrastRatio(muted, bg) >= MIN_NORMAL, `muted text vs bg: ${contrastRatio(muted, bg).toFixed(2)}`);
  });

  test(`${name}: nav-link meets AA against chrome (nav, filter bars, chrome-styled buttons)`, () => {
    assert.ok(
      contrastRatio(navLink, chrome) >= MIN_NORMAL,
      `nav-link vs chrome: ${contrastRatio(navLink, chrome).toFixed(2)} -- covers .nav-left a, .nav-title, ` +
      `.theme-picker, .theme-reroll, #runQuery, section summary h2, .filter-group label, eva's .jump-link/.detail-quote`
    );
  });

  test(`${name}: entry-node-badge's bg-on-accent/muted fill stays readable`, () => {
    assert.ok(contrastRatio(bg, accent) >= MIN_NORMAL, `badge text (bg) vs accent fill: ${contrastRatio(bg, accent).toFixed(2)}`);
    assert.ok(contrastRatio(bg, muted) >= MIN_NORMAL, `badge text (bg) vs muted fill: ${contrastRatio(bg, muted).toFixed(2)}`);
  });

  test(`${name}: surface-rendered text (cards, inputs, detail panel) meets AA against surface`, () => {
    assert.ok(contrastRatio(text, surface) >= MIN_NORMAL, `text vs surface: ${contrastRatio(text, surface).toFixed(2)}`);
    assert.ok(contrastRatio(title, surface) >= MIN_NORMAL, `title vs surface: ${contrastRatio(title, surface).toFixed(2)}`);
    assert.ok(contrastRatio(accent, surface) >= MIN_NORMAL, `accent vs surface: ${contrastRatio(accent, surface).toFixed(2)}`);
    assert.ok(contrastRatio(muted, surface) >= MIN_NORMAL, `muted vs surface: ${contrastRatio(muted, surface).toFixed(2)}`);
  });

  test(`${name}: eva timeline-node type-indicator borders meet UI contrast against surface`, () => {
    assert.ok(contrastRatio(accent, surface) >= MIN_UI, `character/theory border vs surface: ${contrastRatio(accent, surface).toFixed(2)}`);
    assert.ok(contrastRatio(muted, surface) >= MIN_UI, `fact/unknowable border vs surface: ${contrastRatio(muted, surface).toFixed(2)}`);
  });
}

// --- Theme decoration, which the variable pairings above can't see ---

test('theme decoration on body::before/::after paints under the content, not over it', () => {
  assert.match(css, /:root\[data-theme\] body \{\s*position: relative;\s*isolation: isolate;\s*\}/);
  assert.match(css, /:root\[data-theme\] body::before,\s*:root\[data-theme\] body::after \{\s*z-index: -1;\s*\}/);
});
