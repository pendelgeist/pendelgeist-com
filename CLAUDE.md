# CLAUDE.md

Pendelgeist's personal site: static pages in `public/` and a GraphQL API in `src/`, on one Cloudflare
Worker. The README has the data shapes and the reasoning behind each decision.

## Commands

- `npm run check` runs everything CI does: the tests, and a trial bundle of the Worker.
- `node --test test/theme.test.js` runs one test file.
- `npm run dev` serves the site and the API locally.

Merging to `main` deploys to pendelgeist.com through Cloudflare, so there's no need to run
`npm run deploy`. Each pull request gets its own preview link from Cloudflare. The repository is public.

After pushing commits to a feature branch, open a pull request for it without asking, or update the
one that's already open.

## Procedures

Read the matching file before starting, even if it isn't listed as a skill:

- Anime reviews, watched dates, liked OPs/EDs: `.claude/skills/anime-review/SKILL.md`
- Anime seasons, their lists, AniList data: `.claude/skills/anime-season/SKILL.md`
- Game reviews: `.claude/skills/game-review/SKILL.md`
- Checking a page or API change in a browser: `.claude/skills/verify/SKILL.md`

The reviews are the user's own opinions. Ask for a rating they haven't given, and don't mark a show or
game finished unless they said so.

## Generated files

Change the source and rerun the script, because the next run overwrites a hand edit:

- `public/vqar/data/index.json`: `npm run build-vqar-index`, after any change to a season file.
- `anilist` on a show: `npm run fetch-anilist-tags`.
- `public/nasubi/data/entries-*.json` and `winnings-japan.json`: `node scripts/nasubi/generate-data.js`.
  The prose in `content.json` quotes their numbers and is updated by hand.

## Conventions

- **No build step for `public/`.** Browsers run those files as committed, so they need to be plain ES
  modules: no JSX, TypeScript syntax or bare imports. Types are JSDoc comments.
- **Shared code.** When two pages need the same behavior, move the JS to a shared module in `public/`
  or `public/vqar/`; look there before writing a helper. Page CSS is the opposite: each page keeps its
  own copy, so restyling one never changes another.
- **Fetching committed JSON.** Use `cache: 'no-cache'` alone. It revalidates, so an unchanged file is a
  304. A `?t=` query string would force a full download, and a `localStorage` copy would hide edits
  from returning readers.
- **`localStorage`.** Reader preferences only, with reads and writes in `try`/`catch`: when site data is
  blocked even a read throws, and at module scope that takes the page down.
- **Rendering.** Build nodes with `createElement` and `textContent`, not `innerHTML`, because the
  committed prose contains characters like `<` that have to stay text.
- **Color.** On a `--color-chrome` background, use `--color-nav-link` for text and borders, because in some
  themes chrome is the same color as the accent. For quieter text use `--color-muted` rather than
  `opacity`, which can drop it below WCAG AA. `:disabled` controls are exempt.
- **Clickable things** are a `<button>` or `<a href>`, so they work from the keyboard.
- **Motion** has to respect `prefers-reduced-motion`. The rule at the end of `public/styles.css` covers
  CSS animations but not scrolling from JS.
- **The Worker** can't do async I/O or build the GraphQL schema at module scope, and can't call
  AniList, which blocks Cloudflare.

## Tests

- For a bug, write the test first and see it fail on the old code.
- Build shows, seasons and games with `test/fixtures.js`, so a change to the data's shape lands in one
  place. Validator tests are the exception, since the shape is what they test.
- Page tests load the real HTML and script in jsdom. `test/helpers.js` has the stubs.
