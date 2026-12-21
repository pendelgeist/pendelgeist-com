import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anilistRequest } from '../scripts/anilistClient.js';

test('anilistRequest reports the status when the answer is a page rather than JSON', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('<html>blocked</html>', { status: 403 }));
  await assert.rejects(anilistRequest('{ x }', {}), /HTTP 403 from AniList/);
});

test('anilistRequest reports the messages AniList sends with an error', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ errors: [{ message: 'Not Found.' }] }, { status: 404 }));
  await assert.rejects(anilistRequest('{ x }', {}), /Not Found\./);
});
