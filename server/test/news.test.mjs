import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApi } from '../http.mjs';
import { createNewsReader } from '../news.mjs';

// 2026-12-30 16:00 UTC is already 2026-12-31 in Japan.
const now = () => new Date('2026-12-30T16:00:00Z');
const storage = answer => {
  const urls = [];
  const request = async url => {
    if (url.startsWith('http://metadata')) return Response.json({ access_token: 't' });
    urls.push(new URL(url));
    return answer(new URL(url));
  };
  return { urls, request };
};

test('lists the last 14 days in Japan, newest first, and ignores other objects', async () => {
  assert.equal(createNewsReader(''), null);
  const { urls, request } = storage(url => Response.json(url.searchParams.get('pageToken')
    ? { items: [{ name: 'news/2026-12-31.html' }] }
    : { nextPageToken: 'next', items: ['2026-12-17', '2026-12-18', '2027-01-01'].map(date => ({ name: `news/${date}.html` })).concat({ name: 'news/memo.txt' }, { name: 'news/2026-12-30.html.bak' }) }));
  assert.deepEqual(await createNewsReader('bucket', { request, now }).list(), { dates: ['2026-12-31', '2026-12-18'] });
  assert.equal(urls[0].searchParams.get('startOffset'), 'news/2026-12-18');
});

test('reads one page, tells a missing page from a failure, and rejects a bad date', async () => {
  const { urls, request } = storage(url => url.pathname.endsWith('2026-12-30.html') ? new Response('<p>架空</p>') : new Response('', { status: url.pathname.endsWith('2026-12-29.html') ? 404 : 403 }));
  const reader = createNewsReader('bucket', { request, now });
  assert.deepEqual(await reader.page('2026-12-30'), { date: '2026-12-30', html: '<p>架空</p>' });
  assert.equal(urls[0].pathname, '/storage/v1/b/bucket/o/news%2F2026-12-30.html');
  assert.equal(await reader.page('2026-12-29'), null);
  await assert.rejects(reader.page('2026-12-28'));
  assert.equal(await reader.page('2026-02-30'), null);
  assert.equal(urls.length, 3);
  await assert.rejects(reader.list());
});

test('news requires the allowed user', async t => {
  const newsReader = { list: async () => ({ dates: ['2026-12-30'] }), page: async date => date === '2026-12-30' ? { date, html: '<p>架空</p>' } : null };
  const server = createApi({ application: {}, allowedUids: ['owner'], allowedOrigins: ['https://portal.example'], verifyToken: async token => ({ uid: token }), newsReader });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const get = (path, token) => fetch(`http://127.0.0.1:${server.address().port}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  for (const path of ['/news', '/news/2026-12-30']) {
    assert.equal((await get(path)).status, 401);
    assert.equal((await get(path, 'other')).status, 403);
    assert.equal((await get(path, 'owner')).status, 200);
  }
  assert.equal((await get('/news/2026-12-29', 'owner')).status, 404);
  assert.equal((await get('/news/..%2Fsecret', 'owner')).status, 404);
  assert.equal((await get('/news?date=2026-12-30', 'owner')).status, 400);
});
