/**
 * Tiny inline-markdown parser shared by the pages that render curated prose
 * from committed JSON (/nasubi). Supports **bold**, *italic*, and
 * [text](url) links - deliberately not real Markdown, just the three things
 * hand-written body text actually needs.
 *
 * Everything here builds DOM nodes rather than assigning innerHTML, so a
 * stray '<' in a review body is text, never markup. A link has to be http(s)
 * or within the site; anything else stays as its source text.
 */

/**
 * An allowlist, not a check for `javascript:`, since browsers ignore the
 * whitespace and control characters that would hide one from a blocklist. The
 * prose is committed by hand, so what this mostly catches is a typo.
 * @param {string} url
 */
function isSafeHref(url) {
  return /^(https?:\/\/|[/#])/i.test(url);
}

/**
 * @param {string} text
 * @returns {Node[]}
 */
export function parseInline(text) {
  const nodes = [];
  const pattern = /\*\*(.+?)\*\*|\*(.+?)\*|\[(.+?)\]\((.+?)\)/g;
  let lastIndex = 0;
  let match;
  while ((match = pattern.exec(text))) {
    if (match.index > lastIndex) {
      nodes.push(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    if (match[1] !== undefined) {
      const strong = document.createElement('strong');
      strong.textContent = match[1];
      nodes.push(strong);
    } else if (match[2] !== undefined) {
      const em = document.createElement('em');
      em.textContent = match[2];
      nodes.push(em);
    } else if (isSafeHref(match[4])) {
      const a = document.createElement('a');
      a.href = match[4];
      a.textContent = match[3];
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      nodes.push(a);
    } else {
      // Left visible so the mistake shows on the page instead of vanishing.
      nodes.push(document.createTextNode(match[0]));
    }
    lastIndex = pattern.lastIndex;
  }
  if (lastIndex < text.length) {
    nodes.push(document.createTextNode(text.slice(lastIndex)));
  }
  return nodes;
}

/** @param {string} text */
export function createParagraph(text) {
  const p = document.createElement('p');
  p.append(...parseInline(text));
  return p;
}

/**
 * @param {HTMLElement} container
 * @param {string[]} paragraphs
 */
export function renderProse(container, paragraphs) {
  container.replaceChildren(...(paragraphs ?? []).map(createParagraph));
}
