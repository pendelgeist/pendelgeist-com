import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { parseInline, createParagraph, renderProse } from '../public/inline-markdown.js';

// The module builds DOM nodes, so it needs a document to build them with.
globalThis.document = new JSDOM('').window.document;

function render(source) {
  const div = document.createElement('div');
  div.append(...parseInline(source));
  return div;
}

test('renders bold and italic, and leaves other text alone', () => {
  assert.equal(render('some **bold** and *italic* prose').innerHTML,
    'some <strong>bold</strong> and <em>italic</em> prose');
});

test('markup in the source stays text', () => {
  const div = render('<b>a</b> < b');
  assert.equal(div.children.length, 0);
  assert.equal(div.textContent, '<b>a</b> < b');
});

test('an http(s) link opens in a new tab without an opener', () => {
  for (const url of ['https://anilist.co/anime/1', 'http://example.com/', 'HTTPS://example.com/']) {
    const a = render(`see [this](${url}).`).querySelector('a');
    assert.equal(a?.getAttribute('href'), url);
    assert.equal(a.textContent, 'this');
    assert.equal(a.target, '_blank');
    assert.equal(a.rel, 'noopener noreferrer');
  }
});

test('a link within the site is still a link', () => {
  for (const url of ['/vqar', '/vqar?season=fall-2026', '#browse-data']) {
    assert.equal(render(`[here](${url})`).querySelector('a')?.getAttribute('href'), url);
  }
});

test('any other link stays visible as its source text', () => {
  for (const url of [
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    '  javascript:alert(1)',
    'java\tscript:alert(1)',
    '\u0001javascript:alert(1)',
    'data:text/html,hi',
    'vbscript:x',
    'example.com/no-scheme',
  ]) {
    const source = `before [x](${url}) after`;
    const div = render(source);
    assert.equal(div.querySelector('a'), null, `${JSON.stringify(url)} should not become a link`);
    assert.equal(div.textContent, source);
  }
});

test('a rejected link does not stop the rest of the line from rendering', () => {
  const div = render('[x](data:hi) then [y](https://example.com/) and **z**');
  assert.deepEqual([...div.children].map(el => el.tagName), ['A', 'STRONG']);
});

test('createParagraph and renderProse go through the same parser', () => {
  assert.equal(createParagraph('*a* b').outerHTML, '<p><em>a</em> b</p>');

  const container = document.createElement('div');
  container.textContent = 'stale';
  renderProse(container, ['first', '[x](javascript:void 0)']);
  assert.equal(container.innerHTML, '<p>first</p><p>[x](javascript:void 0)</p>');

  renderProse(container, undefined);
  assert.equal(container.childNodes.length, 0);
});
