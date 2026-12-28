import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApi } from '../http.mjs';
import { createLifeReadingReader, createLifeSuppliesReader } from '../life-reading.mjs';

test('reading requires authorized user and never accepts a path', async t => {
  let calls = 0;
  const server = createApi({ application: {}, allowedUids: ['owner'], allowedOrigins: ['https://portal.example'], verifyToken: async token => ({ uid: token }), readLifeReading: async () => { calls++; return 'sample'; } });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}/life/reading`;
  const get = (suffix, token) => fetch(base + suffix, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  assert.equal((await get('', null)).status, 401);
  assert.equal((await get('', 'other')).status, 403);
  assert.equal((await get('?path=other', 'owner')).status, 400);
  assert.equal(calls, 0);
  const result = await get('', 'owner');
  assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await result.json(), { content: 'sample' });
  assert.equal(calls, 1);
});

test('Git reader uses fixed repository and file', async () => {
  assert.equal(createLifeReadingReader(''), null);
  const calls = [];
  const read = createLifeReadingReader('fixture', async (command, args) => {
    calls.push([command, args]);
    return { stdout: 'sample' };
  });
  assert.equal(await read(), 'sample');
  assert(calls[0][1].includes('git@github.com:Motoki2601/Personal-OS-Life.git'));
  assert(calls[1][1].includes('HEAD:notes/reading_log.md'));
});

test('supplies returns only due items with names and dates', async () => {
  const estimate = (item_id, date, extra = {}) => ({ item_id, estimated_reorder_date: date, confidence: 'medium', tracking_enabled: true, snooze_until: null, ...extra });
  const files = {
    'inventory/derived/estimates.json': { as_of: '2026-12-28', items: [
      estimate('later', '2027-01-20'), estimate('soon', '2027-01-03'), estimate('past', '2026-12-20'),
      estimate('low', '2026-12-30', { confidence: 'low' }), estimate('held', '2026-12-30'),
      estimate('snoozed', '2026-12-30', { snooze_until: '2027-01-05' }), estimate('off', '2026-12-30', { tracking_enabled: false }),
    ] },
    'inventory/master/items.json': ['later', 'soon', 'past', 'low', 'held', 'snoozed', 'off'].map(id => ({ item_id: id, name: id })),
    'inventory/state/sync_state.json': { pending: [{ item_id: 'held' }] },
  };
  const read = createLifeSuppliesReader('fixture', async (command, args) => ({ stdout: args.includes('show') ? JSON.stringify(files[args.at(-1).slice(5)]) : '' }), () => new Date('2026-12-28T16:00:00Z'));
  assert.deepEqual(await read(), { estimatedOn: '2026-12-28', items: [
    { name: 'past', date: '2026-12-20', daysLeft: -9, confidence: 'medium' },
    { name: 'soon', date: '2027-01-03', daysLeft: 5, confidence: 'medium' },
  ] });
});
