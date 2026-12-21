---
name: verify
description: Check a change to this site by running it in a browser. Use before opening a pull request that changes a page, a theme, shared browser code or the GraphQL API.
---

The tests use jsdom, which has no layout, no real CSS and no Worker runtime. Skip this for a
change to review data alone, which `npm run check` covers.

## Run it

```
npm ci                                       # fresh clone only
npx wrangler dev --port 8787 > /tmp/wrangler.log 2>&1 &   # no Cloudflare login needed
curl -s --retry 20 --retry-connrefused --retry-delay 1 -o /dev/null -w '%{http_code}\n' localhost:8787/
```

It serves the committed data, so there's nothing to seed. Stop it when done with
`pkill -f '[d]ev --port 8787'`, as a command of its own: killing only the `npx` process leaves the
server running.

## Look at it

Playwright is preinstalled in cloud sessions and isn't a dependency of this repo. Save this outside
the repo as `/tmp/shot.cjs` and run `node /tmp/shot.cjs '/vqar?season=all' /tmp/vqar.png`:

```js
const { chromium } = require('playwright');
(async () => {
  const [path, out, width = '1280'] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: Number(width), height: 900 } });
  page.on('pageerror', (error) => console.log('PAGE ERROR', error.message));
  page.on('response', (r) => { if (r.status() >= 400) console.log(r.status(), r.url()); });
  await page.goto(`http://localhost:8787${path}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !/LOADING/.test(document.body.innerText));
  await page.screenshot({ path: out });
  await browser.close();
})();
```

Then, for the part that changed:

1. Use it the way a reader would, by adding clicks to the script, and look at the screenshot.
2. Try something that should fail: an unknown `?season=`, a search with no results, a malformed query.
3. For a layout change, repeat at width 390. For a color or theme change, repeat with
   `?theme=dark`, `?theme=gameboy` and `?theme=manga-seinen-cinema`, which differ the most.

For the API:

```
curl -s localhost:8787/graphql -H 'content-type: application/json' -d '{"query":"{ currentSeason { name } }"}'
curl -s localhost:8787/graphql -H 'content-type: application/json' -d '{"query":123}'   # a 400 with a clear message
```

Report what you tried and what you saw, with a screenshot of any visible change. After pushing, the
Cloudflare check on the pull request links a preview of the branch.
