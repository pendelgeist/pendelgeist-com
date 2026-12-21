import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lineupQuery, mediaFromLineup, isWanted, lineupEntry, applyLineup, MIN_POPULARITY } from '../scripts/seasonLineup.js';
import { validateSeason } from '../scripts/validateSeason.js';
import { makeSeason, makeShow } from './fixtures.js';

const crunchyroll = { site: 'Crunchyroll', type: 'STREAMING', url: 'https://www.crunchyroll.com/series/ABC/a-show' };

let nextId = 1;
/** A new Japanese TV show on Crunchyroll, unless told otherwise. */
function makeMedia(overrides = {}) {
  return {
    id: nextId++,
    title: { english: 'A Show', romaji: 'Aru Bangumi' },
    format: 'TV',
    countryOfOrigin: 'JP',
    isAdult: false,
    popularity: MIN_POPULARITY,
    startDate: { year: 2027, month: 1, day: 9 },
    externalLinks: [crunchyroll],
    relations: { edges: [] },
    ...overrides,
  };
}

test('the season query asks for Japanese, non-adult TV and ONA shows of that season', () => {
  const query = lineupQuery('winter-2027');
  assert.match(query, /season: WINTER, seasonYear: 2027/);
  assert.match(query, /countryOfOrigin: "JP"/);
  assert.match(query, /isAdult: false/);
  assert.match(query, /format_in: \[TV, ONA\]/);
  assert.throws(() => lineupQuery('backlog'), /isn't a <season>-<year> id/);
});

test('mediaFromLineup joins the pages, and refuses a response that is wrong or cut short', () => {
  const [a, b] = [makeMedia(), makeMedia()];
  const pages = { page1: { media: [a, b] }, page2: { media: [b] }, page3: { media: [] }, page4: { media: [] } };
  assert.deepEqual(mediaFromLineup({ data: pages }), [a, b]);
  assert.deepEqual(mediaFromLineup(pages), [a, b]);
  assert.throws(() => mediaFromLineup({ data: { Page: { media: [] } } }), /no season lineup/);
  assert.throws(() => mediaFromLineup({ errors: [{ message: 'Too Many Requests.' }] }), /Too Many Requests/);
  const full = { media: Array.from({ length: 50 }, () => makeMedia()) };
  assert.throws(() => mediaFromLineup({ ...pages, page4: full }), /raise PAGES/);
});

test('Chinese and Korean shows, adult titles, OceanVeil exclusives and films are left out', () => {
  assert.equal(isWanted(makeMedia()), true);
  assert.equal(isWanted(makeMedia({ countryOfOrigin: 'CN' })), false);
  assert.equal(isWanted(makeMedia({ countryOfOrigin: 'KR' })), false);
  assert.equal(isWanted(makeMedia({ isAdult: true })), false);
  assert.equal(isWanted(makeMedia({ format: 'MOVIE' })), false);
  const oceanveil = { site: 'OceanVeil', type: 'STREAMING', url: 'https://oceanveil.net/a' };
  assert.equal(isWanted(makeMedia({ externalLinks: [oceanveil] })), false);
  assert.equal(isWanted(makeMedia({ externalLinks: [oceanveil, crunchyroll] })), true);
});

test('an obscure show is left out unless it is on a US service', () => {
  const obscure = { popularity: MIN_POPULARITY - 1 };
  assert.equal(isWanted(makeMedia(obscure)), true);
  assert.equal(isWanted(makeMedia({ ...obscure, externalLinks: [] })), false);
  assert.equal(isWanted(makeMedia({ ...obscure, externalLinks: [{ site: 'YouTube', type: 'STREAMING', url: 'https://www.youtube.com/@a' }] })), false);
  assert.equal(isWanted(makeMedia({ externalLinks: [] })), true);
});

test('a new show with a US stream is to be reviewed, with its service, link and premiere day', () => {
  assert.deepEqual(lineupEntry(makeMedia()), {
    list: 'toReview',
    entry: { title: 'A Show', streaming: ['crunchyroll'], crunchyrollUrl: crunchyroll.url, premieres: '2027-01-09' },
  });
});

test('a service home page is not used as the link, and a partial date is not a premiere day', () => {
  const media = makeMedia({
    externalLinks: [{ ...crunchyroll, url: 'https://www.crunchyroll.com' }],
    startDate: { year: 2027, month: 1, day: null },
  });
  assert.deepEqual(lineupEntry(media).entry, { title: 'A Show', streaming: ['crunchyroll'] });
});

test('sequels are continuing series, and a new show with no US stream says so', () => {
  const sequel = (relationType, type = 'ANIME') => makeMedia({ relations: { edges: [{ relationType, node: { type } }] } });
  assert.equal(lineupEntry(sequel('PREQUEL')).entry.reason, 'Continuing series');
  assert.equal(lineupEntry(sequel('PARENT')).entry.reason, 'Continuing series');
  assert.equal(lineupEntry(sequel('PREQUEL', 'MANGA')).list, 'toReview');
  assert.equal(lineupEntry(sequel('ALTERNATIVE')).list, 'toReview');
  assert.deepEqual(lineupEntry(makeMedia({ externalLinks: [], title: { english: null, romaji: 'Aru Bangumi' } })), {
    list: 'notReviewing',
    entry: { title: 'Aru Bangumi', reason: 'Not streaming in the US' },
  });
});

test('applyLineup adds only what the season lacks, leaves the rest alone, and reports strays', () => {
  const titled = (english, overrides) => makeMedia({ title: { english, romaji: `${english} romaji` }, ...overrides });
  const reviewed = titled('Reviewed Under Another Name');
  const season = makeSeason({
    id: 'winter-2027',
    name: 'Winter 2027',
    shows: [makeShow({ titleEN: 'Reviewed', anilistId: reviewed.id, ratingNumber: 3, text: 'Fine.', dateReviewed: '2026-01-05T12:00:00-05:00' })],
    toReview: [{ title: 'Edited By Hand', premieres: '2027-01-02' }],
    notReviewing: ['moved here!', 'Not On AniList'],
  });
  const media = [
    reviewed, titled('Edited by Hand'), titled('Moved Here'), titled('Later'),
    titled('Sooner', { startDate: { year: 2027, month: 1, day: 3 } }), titled('Chinese Show', { countryOfOrigin: 'CN' }),
  ];

  const result = applyLineup(season, media);
  assert.deepEqual(result.added.toReview.map(e => e.title), ['Sooner', 'Later']);
  assert.deepEqual(result.season.toReview[0], season.toReview[0]);
  assert.deepEqual(result.season.notReviewing, season.notReviewing);
  assert.deepEqual(result.unmatched, ['Not On AniList']);
  assert.deepEqual(validateSeason(result.season), []);

  const again = applyLineup(result.season, media);
  assert.deepEqual(again.added, { toReview: [], notReviewing: [] });
});
