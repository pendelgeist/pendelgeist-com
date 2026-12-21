---
name: game-review
description: Add or change a game review on /games. Use for first impressions of a game, an update after playing more, a final verdict, or marking a game finished.
---

Every game is in `public/games/data.json`. Fields are in the README under "Game shape", and
`scripts/validateGameReviews.js` checks them.

1. If the user hasn't given a rating, ask for one, because the latest review's rating becomes the
   game's. The tiers: 5 Peak, Nice Game Broh / 4 Yeah, Here's Hoping / 3 Meh, Might Load the Save
   Again / 2 Trash, for Second Screen Only / 1 Never, Please No More Like This Ever / 0 Dead,
   El-Hazard 2 Over This. Set `ratingText` only for a label the user wrote.
2. If the game is already there, append to its `reviews`. Otherwise add a game with a slug `id`,
   which becomes its shareable link (`/games?game=<id>`).
3. Stamp `dateReviewed` with `TZ=America/New_York date +%Y-%m-%dT%H:%M:%S%:z`, because the page shows
   the date exactly as written. Add `hoursPlayed` if the user gave it.
4. Set `"played": { "finished": true }` only when the user says they finished it. A `"final": true`
   review requires it.
5. `npm run check`
