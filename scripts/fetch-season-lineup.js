#!/usr/bin/env node
/**
 * Fills a season's To Be Reviewed / Not Reviewing lists from AniList. The
 * query and the rules for what counts are in seasonLineup.js.
 *
 *   npm run fetch-season-lineup -- winter-2027              # fetch and write
 *   npm run fetch-season-lineup -- winter-2027 --dry-run    # report, write nothing
 *
 * Where this machine can't reach AniList, run the query by hand instead:
 *
 *   npm run fetch-season-lineup -- winter-2027 --print-query       # paste into https://anilist.co/graphiql
 *   npm run fetch-season-lineup -- winter-2027 --from=saved.json   # then import the saved response
 *
 * It creates the season file if there isn't one, without `current`: which
 * season is current is a separate choice. Shows already in the file are never
 * changed or removed. Then `npm run build-vqar-index` and `npm test`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SEASONS_DIR } from './build-vqar-index.js';
import { anilistRequest } from './anilistClient.js';
import { lineupQuery, mediaFromLineup, applyLineup } from './seasonLineup.js';

async function main() {
  const args = process.argv.slice(2);
  const seasonId = args.find(a => !a.startsWith('--'));
  if (!seasonId) throw new Error('name a season, e.g. npm run fetch-season-lineup -- winter-2027');

  const query = lineupQuery(seasonId);
  if (args.includes('--print-query')) {
    console.log(query);
    return;
  }

  const from = args.find(a => a.startsWith('--from='))?.slice('--from='.length);
  const response = from ? JSON.parse(fs.readFileSync(from, 'utf-8')) : await anilistRequest(query, {});

  const file = path.join(SEASONS_DIR, `${seasonId}.json`);
  const [name, year] = seasonId.split('-');
  const season = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, 'utf-8'))
    : { id: seasonId, name: `${name[0].toUpperCase()}${name.slice(1)} ${year}`, shows: [], toReview: [], notReviewing: [] };

  const result = applyLineup(season, mediaFromLineup(response));
  for (const [list, label] of [['toReview', 'To Be Reviewed'], ['notReviewing', 'Not Reviewing']]) {
    console.log(`${label}: ${result.added[list].length} added`);
    for (const entry of result.added[list]) console.log(`  + ${entry.title}${entry.reason ? ` (${entry.reason})` : ''}`);
  }
  if (result.unmatched.length > 0) {
    console.log('\nIn the file, but not among the shows AniList returned under the same title (check them):');
    for (const title of result.unmatched) console.log(`  ? ${title}`);
  }

  if (args.includes('--dry-run')) {
    console.log('\n--dry-run: nothing written.');
  } else if (result.added.toReview.length + result.added.notReviewing.length > 0) {
    fs.writeFileSync(file, `${JSON.stringify(result.season, null, 2)}\n`);
  }
}

main().catch(error => {
  console.error(`fetch-season-lineup failed: ${error.message}`);
  process.exitCode = 1;
});
