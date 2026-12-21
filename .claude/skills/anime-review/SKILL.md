---
name: anime-review
description: Add or change an anime review on /vqar. Use for a first impression, a revisit, a final verdict, a backfill of older shows, watched dates, a finished show, or a liked OP/ED.
---

Reviews live in `public/vqar/data/seasons/<id>.json`. Every field is described in the README under
"Show shape". `scripts/validateSeason.js` rejects a wrong shape, so this covers what it can't know.

## Before saving

Every review needs a `ratingNumber`. If the user hasn't given a rating, ask for one, because the
latest review's rating becomes the show's everywhere. Offer the tiers:

- 5 Peak, Nice Ep Broh
- 4 Yeah, Here's Hoping
- 3 Meh, Finishing the Ep
- 2 Trash, for Second Screen Only
- 1 Never, Please No More Like This Ever
- 0 Dead, El-Hazard 2 Over This

Set `ratingText` only when the user wrote their own label. It still needs the tier's number.

## Where it goes

Search every season file for the show first. If it's there, append to its `reviews`, even for a
second cour in a later season, because two entries would count twice in every stat.

A new show goes in:

- **First impression** (`"episodes": 1`): the season being reviewed now, even for an older show.
- **Backfill** (reviewed after watching a stretch of it, so no `episodes: 1`): the lineup of the
  season it aired in. Create that file without `current` if it doesn't exist.
- **Backfill with no aired season on AniList**: the lineup of the season it was watched in.

Take the title out of that season's `toReview` or `notReviewing` if it's there.

```json
{ "titleEN": "...", "reviews": [{ "episodes": 1, "ratingNumber": 3, "text": "...", "dateReviewed": "2026-10-08T10:30:00-04:00" }] }
```

A later review adds `episodes` when the user says how far in they are, or `"final": true` for their
verdict on the whole run.

## Dates

The page shows dates exactly as written, so a UTC stamp puts an evening review on tomorrow.

- `dateReviewed`: `TZ=America/New_York date +%Y-%m-%dT%H:%M:%S%:z`. If only the day is known, use
  noon Eastern.
- `watched.from` and `watched.to` (first and last episode watched): `TZ=America/New_York date +%F`.

## Only when the user says so

- `"watched": { ..., "finished": true }` means they watched the whole thing. Don't infer it from a
  revisit, which may cover an episode or two, or from a rating. A `final` review requires it.
- `"op": [2]` and `"ed": [1, 3]` name the openings and endings they liked. Use `[1]` if they
  didn't say which.
- For a show they dropped, `watched.episode` is the last episode reached, with `watched.season` if
  it ran across several.

## Finish

1. For a new show, link it to AniList: see "AniList data" in `.claude/skills/anime-season/SKILL.md`.
2. `npm run build-vqar-index`
3. `npm run check`
