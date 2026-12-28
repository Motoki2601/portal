import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApi } from '../http.mjs';
import { createCalendarReader } from '../calendar.mjs';

test('reads seven days from the Japanese date and returns only titles and times', async () => {
  assert.equal(createCalendarReader(''), null);
  const urls = [];
  const read = createCalendarReader('owner@example.com', {
    now: () => new Date('2026-12-28T16:00:00Z'),
    request: async url => {
      urls.push(new URL(url));
      return new Response(JSON.stringify(url.startsWith('http://metadata') ? { access_token: 't' } : { items: [
        { summary: '通院', description: 'private', start: { dateTime: '2026-12-29T10:00:00+09:00' }, end: { dateTime: '2026-12-29T11:00:00+09:00' } },
        { start: { date: '2026-12-30' }, end: { date: '2026-12-31' } },
      ] }));
    },
  });
  const result = await read();
  assert.equal(urls[1].searchParams.get('timeMin'), '2026-12-28T15:00:00.000Z');
  assert.equal(urls[1].searchParams.get('timeMax'), '2027-01-04T15:00:00.000Z');
  assert.deepEqual(result.events, [
    { title: '通院', allDay: false, start: '2026-12-29T10:00:00+09:00', end: '2026-12-29T11:00:00+09:00' },
    { title: '（タイトルなし）', allDay: true, start: '2026-12-30', end: '2026-12-31' },
  ]);
});

test('a failed calendar request is an error, not an empty week', async () => {
  const read = createCalendarReader('owner@example.com', { request: async () => new Response('', { status: 404 }) });
  await assert.rejects(read());
});

test('events require the allowed user', async t => {
  const server = createApi({ application: {}, allowedUids: ['owner'], allowedOrigins: ['https://portal.example'], verifyToken: async token => ({ uid: token }), readCalendar: async () => ({ events: [] }) });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const get = token => fetch(`http://127.0.0.1:${server.address().port}/calendar/events`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  assert.equal((await get()).status, 401);
  assert.equal((await get('other')).status, 403);
  assert.deepEqual(await (await get('owner')).json(), { events: [] });
});
