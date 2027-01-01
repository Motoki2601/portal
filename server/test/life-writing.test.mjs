import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createApi } from '../http.mjs';
import { createLifeSource, createLifeWishlistReader } from '../life-reading.mjs';
import { createLifeWishWriter } from '../life-writing.mjs';

const exec = promisify(execFile);
const LIST = 'lists/wishlist.json';
const ID = '00000000-0000-4000-8000-000000000001';
const TIME = '2030-02-01T00:00:00.000Z';
const wish = (id, extra = {}) => ({ id, name: `架空の品${id}`, price: 100, url: '', tags: ['架空'], rank: 3, memo: '', purchased: false, createdAt: '2030-01-01T00:00:00.000Z', updatedAt: '2030-01-01T00:00:00.000Z', ...extra });
const candidates = [{ name: '架空の候補', url: 'https://example.com/c', price: 1, checkedOn: '2030-01-01' }];

// A real repository on this machine stands in for Life.
async function life(t, items) {
  const folder = await mkdtemp(join(tmpdir(), 'life-test-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const remote = join(folder, 'life.git');
  const work = join(folder, 'work');
  const git = async (...args) => (await exec('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args])).stdout;
  await git('init', '-q', '--bare', '-b', 'main', remote);
  await git('init', '-q', '-b', 'main', work);
  await mkdir(join(work, 'lists'));
  await writeFile(join(work, 'other.txt'), '架空のほかのファイル\n');
  const edit = async next => {
    await writeFile(join(work, LIST), typeof next === 'string' ? next : `${JSON.stringify(next, null, 2)}\n`);
    await git('-C', work, 'add', '.');
    await git('-C', work, 'commit', '-qm', 'edit');
    await git('-C', work, 'push', '-q', remote, 'HEAD:main');
  };
  await edit(items);
  const log = { pushes: 0, clones: 0, beforePush: null, afterPush: null };
  const run = async (command, args, options) => {
    if (args[0] === 'clone') log.clones++;
    const pushing = args.includes('push');
    if (pushing) { log.pushes++; await log.beforePush?.(); }
    const result = await exec(command, args, options);
    if (pushing) await log.afterPush?.();
    return result;
  };
  const source = createLifeSource('fixture', async (command, args, options) => exec(command, args.map(arg => arg.startsWith('git@') ? `file://${remote}` : arg), options));
  return {
    log, edit, git: (...args) => git('-C', remote, ...args), source,
    pull: () => git('-C', work, 'pull', '-q', remote, 'main'),
    save: createLifeWishWriter('fixture', source, { run, repository: `file://${remote}`, now: () => new Date(TIME) }),
    items: async () => JSON.parse(await git('-C', remote, 'show', `main:${LIST}`)),
  };
}
const fails = (status, code) => error => error.status === status && error.code === code;

test('a change touches only the fields asked for and only the wishlist', async t => {
  const items = [wish('a', { candidates, why: '架空の理由', next: '架空の手順' }), wish('b')];
  const repo = await life(t, items);
  const result = await repo.save({ seen: items[0], changes: { memo: '直した', why: '', status: 'bought' } });
  const { why: _, ...rest } = items[0];
  const expected = [{ ...rest, memo: '直した', status: 'bought', purchased: true, updatedAt: TIME }, items[1]];
  assert.deepEqual(await repo.items(), expected);
  assert.deepEqual(result, { items: expected });
  assert.equal((await repo.git('diff', '--name-only', 'main~1', 'main')).trim(), LIST);
  assert.equal((await repo.git('log', '-1', '--format=%an|%s', 'main')).trim(), 'Portal|chore: update wishlist from portal');
  assert((await repo.git('show', `main:${LIST}`)).endsWith('\n]\n'));
});

test('an added item needs only a name, and asking twice adds it once', async t => {
  const repo = await life(t, [wish('a')]);
  const add = { add: { id: ID, name: '架空の椅子' } };
  await repo.save(add);
  await repo.save(add);
  assert.deepEqual((await repo.items()).slice(1), [{ id: ID, name: '架空の椅子', price: 0, url: '', tags: [], rank: 3, memo: '', purchased: false, status: 'interested', createdAt: TIME, updatedAt: TIME }]);
  assert.equal(repo.log.pushes, 1);
});

test('a change whose answer was lost succeeds when it is sent again', async t => {
  const repo = await life(t, [wish('a')]);
  repo.log.afterPush = () => { throw Error('connection lost'); };
  const change = { seen: wish('a'), changes: { status: 'dropped' } };
  await assert.rejects(repo.save(change), { logReason: 'life: saving the wishlist: push failed' });
  repo.log.afterPush = null;
  assert.equal((await repo.save(change)).items[0].status, 'dropped');
  assert.equal(repo.log.pushes, 1);
});

test('an item that changed meanwhile is not overwritten, even if updatedAt was left as it was', async t => {
  const repo = await life(t, [wish('a')]);
  const read = createLifeWishlistReader(repo.source);
  await read();
  await repo.edit([wish('a', { memo: '会話で直した' })]);
  await assert.rejects(repo.save({ seen: wish('a'), changes: { memo: '画面で直した' } }), fails(409, 'CONFLICT'));
  await assert.rejects(repo.save({ seen: wish('gone'), changes: { memo: 'x' } }), fails(409, 'CONFLICT'));
  assert.equal((await repo.items())[0].memo, '会話で直した');
  assert.equal((await read()).items[0].memo, '会話で直した'); // The page shows the latest at once.
});

test('a change to another item during the save is kept', async t => {
  const repo = await life(t, [wish('a'), wish('b')]);
  repo.log.beforePush = async () => { repo.log.beforePush = null; await repo.edit([wish('a'), wish('b', { memo: '会話で直した' })]); };
  await repo.save({ seen: wish('a'), changes: { memo: '画面で直した' } });
  assert.deepEqual((await repo.items()).map(item => item.memo), ['画面で直した', '会話で直した']);
  assert.equal(repo.log.pushes, 2);
});

test('the save gives up after three rejected pushes and never forces', async t => {
  const repo = await life(t, [wish('a'), wish('b')]);
  let count = 0;
  repo.log.beforePush = () => repo.edit([wish('a'), wish('b', { memo: `会話${++count}` })]);
  await assert.rejects(repo.save({ seen: wish('a'), changes: { memo: 'x' } }), { logReason: 'life: saving the wishlist: push failed' });
  assert.equal(repo.log.pushes, 3);
  assert.deepEqual((await repo.items()).map(item => item.memo), ['', '会話3']);
});

test('saves run one at a time, and a failure does not stop the next', async t => {
  const repo = await life(t, [wish('a'), wish('b')]);
  const results = await Promise.allSettled([
    repo.save({ seen: wish('a'), changes: { rank: 5 } }), repo.save({ seen: wish('a'), changes: { rank: 9 } }), repo.save({ seen: wish('b'), changes: { rank: 1 } }),
  ]);
  assert.deepEqual(results.map(result => result.status), ['fulfilled', 'rejected', 'fulfilled']);
  assert.deepEqual((await repo.items()).map(item => item.rank), [5, 1]);
  assert.equal(repo.log.pushes, 2); // No push was rejected.
});

test('requests outside the format are refused and nothing is pushed', async t => {
  const repo = await life(t, [wish('a')]);
  const seen = wish('a');
  for (const body of [
    null, [], {}, { add: { id: 'x', name: 'a' } }, { add: { id: ID } }, { add: { id: ID, name: ' ' } }, { add: { id: ID, name: 'a', price: 1 } },
    { seen, changes: {} }, { seen, changes: { candidates: [] } }, { seen, changes: { id: 'b' } }, { seen, changes: { purchased: true } },
    { seen, changes: { name: '' } }, { seen, changes: { price: -1 } }, { seen, changes: { url: 'javascript:alert(1)' } }, { seen, changes: { status: 'x' } },
    { seen, changes: { memo: 'x' }, path: 'other.txt' },
  ]) await assert.rejects(repo.save(body), fails(400, 'INVALID_ARGUMENT'), JSON.stringify(body));
  assert.equal(repo.log.pushes, 0);
});

test('a broken list in Life is left alone, and the log names no content', async t => {
  const repo = await life(t, '[{"name": "秘密"}]');
  await assert.rejects(repo.save({ add: { id: ID, name: 'a' } }), { logReason: `life: ${LIST}: entry 1: id` });
  assert.equal(repo.log.pushes, 0);
});

test('the list shows a saved change at once, also when a clone began before the push', async t => {
  const repo = await life(t, [wish('a')]);
  const read = createLifeWishlistReader(repo.source);
  assert.equal((await read()).items[0].memo, '');
  await repo.save({ seen: wish('a'), changes: { memo: '直した' } });
  assert.equal((await read()).items[0].memo, '直した');

  let release;
  const held = new Promise(resolve => { release = resolve; });
  const old = JSON.stringify([wish('a')]);
  const source = createLifeSource('fixture', async (command, args) => { if (args[0] === 'clone') await held; return { stdout: old }; });
  const reading = createLifeWishlistReader(source)();
  await new Promise(resolve => setImmediate(resolve));
  source.replace(LIST, JSON.stringify([wish('a', { memo: '直した' })]));
  release();
  assert.equal((await reading).items[0].memo, '直した');
});

test('saving needs the owner and the key, and reading works without the key', async t => {
  assert.equal(createLifeWishWriter('', {}), null);
  const saved = [];
  const start = async saveLifeWish => {
    const server = createApi({ application: {}, allowedUids: ['owner'], allowedOrigins: ['https://portal.example'], verifyToken: async token => ({ uid: token }), readLifeWishlist: async () => ({ items: [] }), saveLifeWish });
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    t.after(() => { server.closeAllConnections(); server.close(); });
    return (method, token, body, suffix = '') => fetch(`http://127.0.0.1:${server.address().port}/life/wishlist${suffix}`, { method, body, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) } });
  };
  const call = await start(async body => { saved.push(body); return { items: [] }; });
  assert.equal((await call('POST', null, '{}')).status, 401);
  assert.equal((await call('POST', 'other', '{}')).status, 403);
  assert.equal((await call('POST', 'owner', '{}', '?path=other')).status, 400);
  assert.equal((await call('POST', 'owner', '{')).status, 400);
  assert.equal((await call('POST', 'owner', JSON.stringify('x'.repeat(65536)))).status, 413);
  assert.deepEqual(saved, []);
  assert.equal((await call('POST', 'owner', '{"a":1}')).status, 200);
  assert.deepEqual(saved, [{ a: 1 }]);

  const without = await start(null);
  assert.equal((await without('POST', 'owner', '{}')).status, 503);
  assert.equal((await without('GET', 'owner')).status, 200);
});

test('the image contains every module that the server starts with', async () => {
  const read = name => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
  const copied = await read('Dockerfile');
  const seen = new Set(['index.mjs']);
  for (const name of seen) for (const [, next] of (await read(name)).matchAll(/from '\.\/([\w-]+\.mjs)'/g)) seen.add(next);
  for (const name of seen) assert(copied.includes(` ${name} `), name);
});
