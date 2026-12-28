import test from 'node:test';
import assert from 'node:assert/strict';
import { createGithubClient } from '../src/github.ts';
import { createCollectionStorage } from '../src/collectionStorage.ts';

const PATH = 'portal/wishlist.json';
const item = (id, name = id, updatedAt = 'v1') => ({ id, name, tags: [], purchased: false, createdAt: 'created', updatedAt });

// Mimics the contents API: a write must name the version it replaces.
function fakeGithub(initial) {
  const state = { files: new Map(), version: 0, access: true, commits: [], beforePut: null };
  const put = (path, text) => state.files.set(path, { text, sha: `sha${++state.version}` });
  if (initial) put(PATH, JSON.stringify({ items: initial }));
  const reply = (status, body = {}) => new Response(JSON.stringify(body), { status });
  const request = async (url, init = {}) => {
    if (init.headers.Authorization !== 'Bearer good') return reply(401);
    if (!state.access) return reply(404);
    const path = new URL(url).pathname.split('/contents/')[1];
    if (!path) return reply(200);
    if (init.method !== 'PUT') {
      const file = state.files.get(path);
      return file ? reply(200, { sha: file.sha, encoding: 'base64', content: Buffer.from(file.text).toString('base64').replace(/(.{60})/g, '$1\n') }) : reply(404);
    }
    await state.beforePut?.();
    const body = JSON.parse(init.body);
    const file = state.files.get(path);
    assert.equal(body.branch, 'main');
    if (file && !body.sha) return reply(422);
    if (file?.sha !== body.sha) return reply(409);
    put(path, Buffer.from(body.content, 'base64').toString());
    state.commits.push(body.message);
    return reply(200);
  };
  const storage = (token = 'good', onUnauthorized) =>
    createCollectionStorage(createGithubClient(() => token, onUnauthorized, request), 'wishlist', async () => {});
  const ids = () => JSON.parse(state.files.get(PATH).text).items.map(x => x.id).sort();
  return { state, put, storage, ids };
}

test('missing file is an empty list and the first save creates it with Japanese text intact', async () => {
  const github = fakeGithub();
  assert.deepEqual(await github.storage().load(), []);
  await github.storage().save({ kind: 'add', item: item('a', '珈琲☕') });
  assert.equal((await github.storage().load())[0].name, '珈琲☕');
  assert.deepEqual(github.state.commits, ['portal: wishlist add']);
});

test('simultaneous additions from two devices and from one device are all kept', async () => {
  for (const initial of [undefined, [item('old')]]) {
    const github = fakeGithub(initial);
    const [first, second] = [github.storage(), github.storage()];
    await Promise.all([
      first.save({ kind: 'add', item: item('a') }),
      second.save({ kind: 'add', item: item('b') }),
      first.save({ kind: 'add', item: item('c') }),
    ]);
    assert.deepEqual(github.ids(), ['a', 'b', 'c', ...(initial ? ['old'] : [])]);
  }
});

test('a conflicting edit found on retry is rejected instead of overwritten', async () => {
  const github = fakeGithub([item('a')]);
  github.state.beforePut = () => {
    github.state.beforePut = null;
    github.put(PATH, JSON.stringify({ items: [item('a', 'other device', 'v2')] }));
  };
  await assert.rejects(github.storage().save({ kind: 'edit', id: 'a', expectedUpdatedAt: 'v1', data: { name: 'stale' }, updatedAt: 'v3' }), /changed/);
  assert.equal((await github.storage().load())[0].name, 'other device');
});

test('endless conflicts stop, and a failed save does not block the next one', async () => {
  const github = fakeGithub([item('a')]);
  const storage = github.storage();
  let puts = 0;
  github.state.beforePut = () => { puts++; github.put(PATH, JSON.stringify({ items: [item('a')] })); };
  await assert.rejects(storage.save({ kind: 'add', item: item('b') }), error => error.status === 409);
  assert.equal(puts, 4);
  github.state.beforePut = null;
  await storage.save({ kind: 'add', item: item('b') });
  assert.deepEqual(github.ids(), ['a', 'b']);
});

test('lost repository access is an error, not an empty list', async () => {
  const github = fakeGithub([item('a')]);
  github.state.access = false;
  await assert.rejects(github.storage().load(), error => error.status === 404);
});

test('an invalid token is reported and never writes', async () => {
  const github = fakeGithub([item('a')]);
  let reported;
  await assert.rejects(github.storage('bad', token => { reported = token; }).load(), error => error.status === 401);
  assert.equal(reported, 'bad');
});

test('broken files are never overwritten', async () => {
  for (const text of ['{', '{}', 'null', '{"items":[{}]}']) {
    const github = fakeGithub();
    github.put(PATH, text);
    await assert.rejects(github.storage().load());
    await assert.rejects(github.storage().save({ kind: 'add', item: item('a') }));
    assert.equal(github.state.files.get(PATH).text, text);
  }
});

test('import only fills a missing list', async () => {
  const github = fakeGithub();
  assert.equal(await github.storage().importOnce([item('a')]), true);
  assert.equal(await github.storage().importOnce([item('b')]), false);
  assert.deepEqual(github.ids(), ['a']);
});
