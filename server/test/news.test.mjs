import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApi } from '../http.mjs';
import { createLifeReadingReader, createLifeSource } from '../life-reading.mjs';
import { createNewsReader } from '../news.mjs';

// 2026-12-30 16:00 UTC is already 2026-12-31 in Japan.
const now = () => new Date('2026-12-30T16:00:00Z');
const page = date => `news/${date}.html`;

// A fake git that holds `files` and fails to show those in `broken`.
function fakeGit(files, broken = []) {
  const git = { clones: 0, shown: [], files };
  git.run = async (command, args) => {
    const last = args.at(-1);
    if (args.includes('clone')) { git.clones++; assert(args.includes('git@github.com:Motoki2601/Personal-OS-Life.git')); return { stdout: '' }; }
    if (args.includes('ls-tree')) {
      if (broken.includes(last)) throw Error('failed');
      return { stdout: Object.keys(git.files).filter(path => path.startsWith(last)).join('\n') };
    }
    const path = last.slice(5);
    git.shown.push(path);
    if (broken.includes(path) || !(path in git.files)) throw Error('failed');
    return { stdout: git.files[path] };
  };
  return git;
}

test('lists the last 14 days of Life in Japan, newest first, and reads no other page', async () => {
  assert.equal(createNewsReader(null), null);
  const names = [page('2026-12-17'), page('2026-12-18'), page('2026-12-31'), page('2027-01-01'), page('2026-12-32'), 'news/README.md', 'news/2026-12-30.html.bak'];
  const git = fakeGit(Object.fromEntries(names.map(name => [name, 'x'])));
  const reader = createNewsReader(createLifeSource('fixture', git.run, now));
  assert.deepEqual(await reader.list(), { dates: ['2026-12-31', '2026-12-18'] });
  assert.deepEqual(git.shown.filter(path => path.startsWith('news/')).sort(), [page('2026-12-18'), page('2026-12-31')]);
  assert.deepEqual(await createNewsReader(createLifeSource('fixture', fakeGit({}).run, now)).list(), { dates: [] });
});

test('reads one page from the shared clone and returns null for a date that is not listed', async () => {
  const git = fakeGit({ [page('2026-12-30')]: '<p>架空</p>', [page('2026-12-17')]: 'old' });
  const reader = createNewsReader(createLifeSource('fixture', git.run, now));
  assert.deepEqual(await reader.page('2026-12-30'), { date: '2026-12-30', html: '<p>架空</p>' });
  for (const date of ['2026-12-29', '2026-12-17', '2026-02-30']) assert.equal(await reader.page(date), null);
  assert.equal(git.clones, 1);
});

test('a page published later appears after five minutes, and an old one leaves the list at midnight', async () => {
  let time = now().getTime();
  const git = fakeGit({ [page('2026-12-18')]: 'old' });
  const reader = createNewsReader(createLifeSource('fixture', git.run, () => new Date(time)));
  assert.deepEqual(await reader.list(), { dates: ['2026-12-18'] });
  git.files[page('2026-12-31')] = 'new';
  time += 5 * 60000;
  assert.deepEqual(await reader.list(), { dates: ['2026-12-31', '2026-12-18'] });
  time = Date.parse('2026-12-31T15:00:00Z');
  assert.deepEqual(await reader.list(), { dates: ['2026-12-31'] });
});

test('a news failure is not an empty list and does not reach the other files', async () => {
  const files = { 'notes/reading_log.md': 'log', [page('2026-12-30')]: 'a', [page('2026-12-31')]: 'b' };
  const unlisted = createLifeSource('fixture', fakeGit(files, ['news/']).run, now);
  await assert.rejects(createNewsReader(unlisted).list());
  assert.equal(await createLifeReadingReader(unlisted)(), 'log');
  const reader = createNewsReader(createLifeSource('fixture', fakeGit(files, [page('2026-12-31')]).run, now));
  await assert.rejects(reader.page('2026-12-31'), /news\/2026-12-31.html is missing/);
  assert.equal((await reader.page('2026-12-30')).html, 'a');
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
