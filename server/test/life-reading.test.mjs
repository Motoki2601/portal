import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApi } from '../http.mjs';
import { createLifeReadingReader } from '../life-reading.mjs';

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
  assert(calls[0][1].includes('git@github.com:Motoki2601/life.git'));
  assert(calls[1][1].includes('HEAD:notes/reading_log.md'));
});
