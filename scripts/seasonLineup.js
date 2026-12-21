/**
 * What goes in a new season's To Be Reviewed / Not Reviewing lists: the
 * AniList query for a whole season, and the rules that sort its results.
 * Pure (no network, no files) so it can be tested; fetch-season-lineup.js is
 * the command that runs it.
 *
 * Which shows count, the same rules the Winter 2010-Fall 2025 lists were
 * filled in with:
 *   - Japanese TV and ONA series only: no Chinese, Korean or Taiwanese shows,
 *     films, specials or shorts
 *   - no adult titles: nothing AniList marks adult, and nothing that's only on
 *     OceanVeil, whose exclusives are mostly racy shows AniList doesn't mark
 *   - nothing obscure: at least MIN_POPULARITY AniList users, unless it's on a
 *     US service (a show that hasn't aired yet can have few users)
 */
import { STREAMING_URL_FIELDS } from '../public/streaming.js';
import { entryTitle } from '../public/vqar/list-entries.js';
import { normalizeTitle } from './anilistMatch.js';
import { seasonFilter } from './anilistTags.js';

export const MIN_POPULARITY = 1000;

/** AniList's most per page. */
const PAGE_SIZE = 50;

/** Pages asked for in the one query: 200 shows, where a season has 60-100. */
const PAGES = 4;

/**
 * AniList's site names for the services a badge exists for. YouTube is left
 * out: AniList lists a show's official channel there, which usually only has trailers.
 */
const SERVICE_BY_SITE = {
  Crunchyroll: 'crunchyroll',
  HIDIVE: 'hidive',
  Netflix: 'netflix',
  Hulu: 'hulu',
  'Amazon Prime Video': 'prime',
  OceanVeil: 'oceanveil',
};

/**
 * The whole season in one query, with nothing to fill in, so the same text
 * runs from the script and pasted into https://anilist.co/graphiql.
 * @param {string} seasonId - `winter-2027`
 */
export function lineupQuery(seasonId) {
  const filter = seasonFilter(seasonId);
  if (!filter) throw new Error(`"${seasonId}" isn't a <season>-<year> id like winter-2027`);
  const args = [
    `season: ${filter.season}`, `seasonYear: ${filter.seasonYear}`, 'type: ANIME', 'format_in: [TV, ONA]',
    'countryOfOrigin: "JP"', 'isAdult: false', 'sort: POPULARITY_DESC',
  ].join(', ');
  const pages = Array.from({ length: PAGES }, (_, i) => (
    `  page${i + 1}: Page(page: ${i + 1}, perPage: ${PAGE_SIZE}) { media(${args}) { ...Show } }`
  ));
  return `{
${pages.join('\n')}
}

fragment Show on Media {
  id
  title { romaji english }
  format
  countryOfOrigin
  isAdult
  popularity
  startDate { year month day }
  externalLinks { site url type }
  relations { edges { relationType node { type } } }
}`;
}

/**
 * @param {any} response - parsed JSON, a whole response or just its `data`
 * @returns {any[]} every show in it, once each
 */
export function mediaFromLineup(response) {
  if (response?.errors?.length) {
    throw new Error(`the AniList response has errors: ${response.errors.map(e => e.message).join('; ')}`);
  }
  const data = response?.data ?? response;
  if (!Array.isArray(data?.page1?.media)) throw new Error('no season lineup in the response - was it run with --print-query?');
  const pages = Array.from({ length: PAGES }, (_, i) => data[`page${i + 1}`]?.media ?? []);
  // A full last page means there may be more that was never asked for.
  if (pages.at(-1).length === PAGE_SIZE) throw new Error(`the season has more than ${PAGES * PAGE_SIZE} shows - raise PAGES`);
  return [...new Map(pages.flat().map(media => [media.id, media])).values()];
}

/** The services a show streams on, with a direct link where AniList has one. */
function streamingFields(media) {
  const streaming = [];
  const urls = {};
  for (const link of media.externalLinks ?? []) {
    const key = link.type === 'STREAMING' ? SERVICE_BY_SITE[link.site] : undefined;
    if (!key) continue;
    if (!streaming.includes(key)) streaming.push(key);
    const field = STREAMING_URL_FIELDS[key];
    // Before a show's page exists the link is often just the service's home page.
    if (field && !urls[field] && hasShowPath(link.url)) urls[field] = link.url;
  }
  return { streaming, urls };
}

/** @param {string} url */
function hasShowPath(url) {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    return parts.length > 1;
  } catch {
    return false;
  }
}

/**
 * Whether a show belongs in the lists at all. The query already filters on
 * country, format and adult; checking again covers a response from a query
 * someone edited by hand.
 */
export function isWanted(media) {
  if (media.countryOfOrigin !== 'JP' || media.isAdult) return false;
  if (media.format !== 'TV' && media.format !== 'ONA') return false;
  const { streaming } = streamingFields(media);
  if (streaming.length === 1 && streaming[0] === 'oceanveil') return false;
  return streaming.length > 0 || (media.popularity ?? 0) >= MIN_POPULARITY;
}

/** `{ year: 2027, month: 1, day: 9 }` -> `2027-01-09`, or undefined without a day. */
function premiereDay({ year, month, day } = {}) {
  if (!year || !month || !day) return undefined;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** A sequel or spin-off of another anime, which the standing rule skips. */
function isContinuing(media) {
  return (media.relations?.edges ?? []).some(edge => (
    edge.node?.type === 'ANIME' && (edge.relationType === 'PREQUEL' || edge.relationType === 'PARENT')
  ));
}

/**
 * Where a show goes and the entry for it. The reasons follow the README's
 * order ("Which reason a show not being reviewed gets").
 * @returns {{ list: 'toReview'|'notReviewing', entry: import('../public/vqar/list-entries.js').ListEntryDetails }}
 */
export function lineupEntry(media) {
  const title = media.title?.english || media.title?.romaji;
  const { streaming, urls } = streamingFields(media);
  const services = streaming.length > 0 ? { streaming, ...urls } : {};
  const skip = (reason) => ({ list: /** @type {const} */ ('notReviewing'), entry: { title, reason, ...services } });

  if (isContinuing(media)) return skip('Continuing series');
  if (streaming.length === 0) return skip('Not streaming in the US');
  const premieres = premiereDay(media.startDate);
  return { list: 'toReview', entry: { title, ...services, ...(premieres ? { premieres } : {}) } };
}

/**
 * Adds a season's wanted shows to its lists. A show the season already has,
 * in any list, is left exactly as it is, so a rerun never undoes a hand edit
 * or a move. `unmatched` is the reverse: listed titles that aren't among the
 * wanted shows, for a person to check.
 * @param {any} season
 * @param {any[]} allMedia
 */
export function applyLineup(season, allMedia) {
  const wanted = allMedia.filter(isWanted);
  const titlesOf = (media) => [media.title?.english, media.title?.romaji].map(normalizeTitle).filter(Boolean);
  const wantedTitles = new Set(wanted.flatMap(titlesOf));
  const wantedIds = new Set(wanted.map(media => media.id));

  const shows = season.shows ?? [];
  const listed = [...(season.toReview ?? []), ...(season.notReviewing ?? [])].map(entryTitle);
  const known = new Set([...shows.map(show => show.titleEN), ...listed].map(normalizeTitle));
  const knownIds = new Set(shows.map(show => show.anilistId).filter(Boolean));

  const added = { toReview: [], notReviewing: [] };
  for (const media of wanted) {
    if (knownIds.has(media.id) || titlesOf(media).some(title => known.has(title))) continue;
    const { list, entry } = lineupEntry(media);
    added[list].push(entry);
  }
  // Undated last, the way the page groups them.
  added.toReview.sort((a, b) => (a.premieres ?? '9999').localeCompare(b.premieres ?? '9999'));

  return {
    season: {
      ...season,
      toReview: [...(season.toReview ?? []), ...added.toReview],
      notReviewing: [...(season.notReviewing ?? []), ...added.notReviewing],
    },
    added,
    unmatched: [
      ...listed.filter(title => !wantedTitles.has(normalizeTitle(title))),
      ...shows.filter(show => !wantedIds.has(show.anilistId) && !wantedTitles.has(normalizeTitle(show.titleEN))).map(show => show.titleEN),
    ],
  };
}
