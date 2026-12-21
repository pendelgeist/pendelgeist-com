---
name: anime-season
description: Start or switch the current anime season on /vqar, fill its To Be Reviewed and Not Reviewing lists from AniList, or fetch AniList ids, tags and air dates for shows.
---

AniList work goes through the scripts here, not new queries, because their rules are the ones the
user settled on. In a cloud session, prefix them with `NODE_USE_ENV_PROXY=1`, since Node's `fetch`
otherwise skips the proxy. If AniList still can't be reached, print the query, ask the user to run it
at https://anilist.co/graphiql, and import what they save with `--from`.

## Fill a season's lists

```
npm run fetch-season-lineup -- winter-2027 --dry-run   # report only
npm run fetch-season-lineup -- winter-2027             # creates the file if needed, only ever adds
npm run fetch-season-lineup -- winter-2027 --print-query
npm run fetch-season-lineup -- winter-2027 --from=saved.json
```

It leaves out Chinese, Korean and Taiwanese shows, adult titles, OceanVeil exclusives and obscure
shows (`scripts/seasonLineup.js`). Check the titles it lists as unmatched, and check `premieres`:
AniList has the Japanese broadcast day, which can be a day after the US stream. The order of
reasons for not reviewing a show is in the README under "Which reason".

## Make a season current

Filling in the next season doesn't make it current. Switch only when the user says to, because it
changes what `/vqar` opens on. Then move `"current": true` from the old season file to the new one.

## AniList data

For a show with no `anilistId`, search for it and link the result:

```
npm run fetch-anilist-tags -- --print-search-queries      # add --any-season to retry a miss
npm run fetch-anilist-tags -- --link-from=s1.json,s2.json
```

A match reported with `?` is a guess. Confirm it's the same show before passing `--accept=<alias>`.

For shows that have an `anilistId`, `npm run fetch-anilist-tags` fills in `anilist`, and `aired`
where it's missing. `--dry-run`, `--print-queries` and `--from` work here too.

`npm run validate-anilist -- <file>` checks one season's titles and ids. Name a file, because with
none it looks up every title in every season at 1.5 seconds each.

## Finish

1. `npm run build-vqar-index`
2. `npm run check`
