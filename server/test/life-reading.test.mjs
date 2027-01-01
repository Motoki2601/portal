import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../http.mjs';
import { createExpenseReader, createLifeExplainersReader, createLifeInsightsReader, createLifeReadingReader, createLifeRecipesReader, createLifeSource, createLifeSuppliesReader, createLifeUpdatesReader, createLifeWishlistReader } from '../life-reading.mjs';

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
  assert.equal(createLifeReadingReader(createLifeSource('')), null);
  const calls = [];
  const read = createLifeReadingReader(createLifeSource('fixture', async (command, args) => {
    calls.push([command, args]);
    return { stdout: 'sample' };
  }));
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
  const read = createLifeSuppliesReader(createLifeSource('fixture', async (command, args) => ({ stdout: args.includes('show') ? JSON.stringify(files[args.at(-1).slice(5)]) : '' }), () => new Date('2026-12-28T16:00:00Z')));
  assert.deepEqual(await read(), { estimatedOn: '2026-12-28', items: [
    { name: 'past', date: '2026-12-20', daysLeft: -9, confidence: 'medium' },
    { name: 'soon', date: '2027-01-03', daysLeft: 5, confidence: 'medium' },
  ] });
});

const minutes = count => count * 60000;

// A fake git: counts clones, holds them while `gate` is pending and fails while `broken` is set.
function fakeGit(files) {
  const git = { clones: 0, broken: false, gate: null, files };
  git.run = async (command, args) => {
    if (args.includes('ls-tree')) return { stdout: Object.keys(git.files).filter(path => path.startsWith(args.at(-1))).join('\n') };
    if (!args.includes('show')) {
      git.clones++;
      await git.gate;
      if (git.broken) throw Error('clone failed');
      return { stdout: '' };
    }
    const path = args.at(-1).slice(5);
    if (!(path in git.files)) throw Error(`missing ${path}`);
    return { stdout: git.files[path] };
  };
  return git;
}

const suppliesFiles = (estimate, name = 'soap') => ({
  'inventory/derived/estimates.json': JSON.stringify({ as_of: '2026-12-28', items: [{ item_id: 'a', estimated_reorder_date: '2026-12-31', confidence: 'high', tracking_enabled: true, snooze_until: null, ...estimate }] }),
  'inventory/master/items.json': JSON.stringify([{ item_id: 'a', name }]),
  'inventory/state/sync_state.json': '{}',
});

test('a successful read is reused for five minutes and then read again', async () => {
  let time = Date.parse('2026-12-28T03:00:00Z');
  const git = fakeGit({ 'notes/reading_log.md': 'first' });
  const read = createLifeReadingReader(createLifeSource('fixture', git.run, () => new Date(time)));
  assert.equal(await read(), 'first');
  git.files = { 'notes/reading_log.md': 'second' };
  time += minutes(5) - 1;
  assert.equal(await read(), 'first');
  assert.equal(git.clones, 1);
  time += 1;
  assert.equal(await read(), 'second');
  assert.equal(git.clones, 2);
});

test('simultaneous requests share one clone and leave no key or clone behind', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'life-test-'));
  const previous = process.env.TMPDIR;
  process.env.TMPDIR = directory;
  t.after(async () => {
    if (previous === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = previous;
    await rm(directory, { recursive: true });
  });
  const git = fakeGit({ 'notes/reading_log.md': 'sample' });
  let open; git.gate = new Promise(resolve => { open = resolve; });
  const read = createLifeReadingReader(createLifeSource('fixture', git.run));
  const reads = [read(), read(), read()];
  while (git.clones === 0) await new Promise(resolve => setTimeout(resolve, 1));
  assert.equal((await readdir(directory)).length, 1);
  open();
  assert.deepEqual(await Promise.all(reads), ['sample', 'sample', 'sample']);
  assert.equal(git.clones, 1);
  assert.deepEqual(await readdir(directory), []);

  const broken = fakeGit({}); broken.broken = true;
  await assert.rejects(createLifeReadingReader(createLifeSource('fixture', broken.run))());
  assert.deepEqual(await readdir(directory), []);
});

test('a failure reaches every waiting request, is not kept, and never serves an expired result', async () => {
  let time = Date.parse('2026-12-28T03:00:00Z');
  const git = fakeGit({ 'notes/reading_log.md': 'sample' });
  const read = createLifeReadingReader(createLifeSource('fixture', git.run, () => new Date(time)));
  git.broken = true;
  const results = await Promise.allSettled([read(), read()]);
  assert.deepEqual(results.map(result => result.status), ['rejected', 'rejected']);
  assert.equal(git.clones, 1);
  git.broken = false;
  assert.equal(await read(), 'sample');
  assert.equal(git.clones, 2);
  time += minutes(5);
  git.broken = true;
  await assert.rejects(read());
  git.broken = false;
  assert.equal(await read(), 'sample');
  assert.equal(git.clones, 4);
});

test('unusable supplies files are a failure, not a result to keep', async () => {
  for (const broken of ['{', '{}']) {
    const git = fakeGit({ ...suppliesFiles(), 'inventory/derived/estimates.json': broken });
    const read = createLifeSuppliesReader(createLifeSource('fixture', git.run, () => new Date('2026-12-28T03:00:00Z')));
    await assert.rejects(read());
    git.files = suppliesFiles();
    assert.equal((await read()).items.length, 1);
  }
});

test('every route shares one clone, also while it is running, and gets its own file', async () => {
  let time = Date.parse('2026-12-28T03:00:00Z');
  const git = fakeGit({ ...suppliesFiles(), 'notes/reading_log.md': 'sample', 'docs/updates.json': '[]', 'lists/wishlist.json': JSON.stringify([wish]), 'lists/recipes.json': JSON.stringify([recipe]) });
  const source = createLifeSource('fixture', git.run, () => new Date(time));
  const readers = [createLifeReadingReader, createLifeSuppliesReader, createLifeUpdatesReader, createLifeWishlistReader, createLifeRecipesReader].map(create => create(source));
  const readAll = () => Promise.all(readers.map(read => read()));
  const [reading, supplies, updates, wishlist, recipes] = await readAll();
  assert.equal(reading, 'sample');
  assert.equal(supplies.items[0].name, 'soap');
  assert.deepEqual([updates, wishlist, recipes], [{ items: [] }, { items: [wish] }, { items: [recipe] }]);
  await readAll();
  assert.equal(git.clones, 1);
  time += minutes(5);
  await readAll();
  assert.equal(git.clones, 2);
});

test('a missing or unusable file fails only its own route, and is read again once corrected', async () => {
  for (const broken of [{}, { 'docs/updates.json': '{' }]) {
    const git = fakeGit({ 'notes/reading_log.md': 'sample', ...broken });
    const source = createLifeSource('fixture', git.run);
    const reading = createLifeReadingReader(source), updates = createLifeUpdatesReader(source);
    const [first, second] = await Promise.allSettled([reading(), updates()]);
    assert.deepEqual([first.value, second.status], ['sample', 'rejected']);
    git.files = { ...git.files, 'docs/updates.json': '[]' };
    assert.deepEqual(await updates(), { items: [] });
    assert.equal(await reading(), 'sample');
    assert.equal(git.clones, 2);
  }
});

test('days left and snoozing follow midnight in Japan even when the files are reused', async () => {
  let time = Date.parse('2026-12-28T14:59:00Z'); // 23:59 in Japan
  const now = () => new Date(time);
  const due = fakeGit(suppliesFiles()), snoozed = fakeGit(suppliesFiles({ snooze_until: '2026-12-29' }));
  const readDue = createLifeSuppliesReader(createLifeSource('fixture', due.run, now)), readSnoozed = createLifeSuppliesReader(createLifeSource('fixture', snoozed.run, now));
  assert.equal((await readDue()).items[0].daysLeft, 3);
  assert.deepEqual((await readSnoozed()).items, []);
  time += minutes(1);
  assert.equal((await readDue()).items[0].daysLeft, 2);
  assert.equal((await readSnoozed()).items[0].daysLeft, 2);
  assert.deepEqual([due.clones, snoozed.clones], [1, 1]);
});

test('every request is authorized even when the result is reused', async t => {
  const git = fakeGit({ 'notes/reading_log.md': 'sample' });
  let verified = 0, revoked = false;
  const server = createApi({ application: {}, allowedUids: ['owner'], allowedOrigins: ['https://portal.example'],
    verifyToken: async token => { verified++; if (revoked) throw Object.assign(Error(), { code: 'auth/id-token-revoked' }); return { uid: token }; },
    readLifeReading: createLifeReadingReader(createLifeSource('fixture', git.run)) });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const get = token => fetch(`http://127.0.0.1:${server.address().port}/life/reading`, { headers: { Authorization: `Bearer ${token}` } });
  assert.deepEqual(await (await get('owner')).json(), { content: 'sample' });
  assert.deepEqual(await (await get('owner')).json(), { content: 'sample' });
  assert.equal((await get('other')).status, 403);
  revoked = true;
  assert.equal((await get('owner')).status, 401);
  assert.equal(verified, 4);
  assert.equal(git.clones, 1);
});

const update = extra => ({ date: '2026-12-29', area: 'Life', title: 'a', summary: 'b', usage: 'c', ...extra });

test('updates returns known fields only, newest first, keeping the order within a day', async () => {
  assert.equal(createLifeUpdatesReader(createLifeSource('')), null);
  const git = fakeGit({ 'docs/updates.json': JSON.stringify([
    update({ title: 'old', date: '2026-11-29' }), update({ title: 'first', secret: 'x' }), update({ title: 'second', note: 'd', sources: [{ title: 's', url: 'https://example.com/a', secret: 'x' }] }),
  ]) });
  assert.deepEqual(await createLifeUpdatesReader(createLifeSource('fixture', git.run))(), { items: [
    update({ title: 'first', sources: [] }), update({ title: 'second', note: 'd', sources: [{ title: 's', url: 'https://example.com/a' }] }), update({ title: 'old', date: '2026-11-29', sources: [] }),
  ] });
});

test('an unusable updates file is a failure, not a result to keep', async () => {
  const git = fakeGit({});
  const read = createLifeUpdatesReader(createLifeSource('fixture', git.run));
  for (const broken of ['{', '{}', '[null]', JSON.stringify([update({ usage: '' })]), JSON.stringify([update({ date: '12/29' })]), JSON.stringify([update({ note: 1 })]),
    ...['x', [null], [{ title: 's' }], [{ title: 's', url: 'javascript:alert(1)' }], [{ title: '', url: 'https://example.com' }]].map(sources => JSON.stringify([update({ sources })]))]) {
    git.files = { 'docs/updates.json': broken };
    await assert.rejects(read());
  }
  git.files = { 'docs/updates.json': '[]' };
  assert.deepEqual(await read(), { items: [] });
});

test('updates requires an authorized user and never accepts a path', async t => {
  let calls = 0;
  const server = createApi({ application: {}, allowedUids: ['owner'], allowedOrigins: ['https://portal.example'], verifyToken: async token => ({ uid: token }), readLifeUpdates: async () => { calls++; return { items: [] }; } });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const get = (suffix, token) => fetch(`http://127.0.0.1:${server.address().port}/life/updates${suffix}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  assert.equal((await get('', null)).status, 401);
  assert.equal((await get('', 'other')).status, 403);
  assert.equal((await get('?path=other', 'owner')).status, 400);
  assert.equal(calls, 0);
  assert.deepEqual(await (await get('', 'owner')).json(), { items: [] });
});

const entry = { id: 'a', name: '架空の品', url: '', tags: ['x'], rank: 3, memo: '1\n2', createdAt: '2026-12-29T03:00:00.000Z', updatedAt: '2026-12-29T03:00:00.000Z' };
const wish = { ...entry, price: 0, purchased: false }, recipe = { ...entry, ingredients: '', cooked: true };

test('wishlist and recipes come from their own file with every item unchanged', async () => {
  assert.equal(createLifeWishlistReader(createLifeSource('')), null);
  assert.equal(createLifeRecipesReader(createLifeSource('')), null);
  const wishes = [wish, { ...wish, id: 'b', price: 1.5, url: 'https://example.com/a?b=c', purchased: true }];
  const git = fakeGit({ 'lists/wishlist.json': JSON.stringify(wishes), 'lists/recipes.json': JSON.stringify([recipe]) });
  const readWishes = createLifeWishlistReader(createLifeSource('fixture', git.run));
  assert.deepEqual(await readWishes(), { items: wishes });
  assert.deepEqual(await createLifeRecipesReader(createLifeSource('fixture', git.run))(), { items: [recipe] });
  await readWishes();
  assert.equal(git.clones, 2);
});

const candidate = { name: '架空の候補', url: '', price: 0, checkedOn: '2026-01-31' };

test('a wish may add a status, a reason, a next step and candidates', async () => {
  const wishes = [wish, { ...wish, id: 'b', status: 'comparing', why: '理由', next: '次', candidates: [candidate] }, { ...wish, id: 'c', status: 'bought', purchased: true }];
  const read = createLifeWishlistReader(createLifeSource('fixture', fakeGit({ 'lists/wishlist.json': JSON.stringify(wishes) }).run));
  assert.deepEqual(await read(), { items: wishes });
});

test('an unusable list is a failure, not a result to keep', async () => {
  const changes = [{ id: ' ' }, { name: '' }, { url: 'javascript:alert(1)' }, { url: 'https://' }, { tags: 'x' }, { tags: [''] }, { rank: 0 }, { rank: 2.5 }, { rank: '3' },
    { price: '1' }, { price: -1 }, { purchased: 'true' }, { memo: null }, { createdAt: '2026-12-29' }, { updatedAt: 'x' }, { memo: undefined }, { cooked: true },
    { status: 'other' }, { status: 'bought' }, { status: 'dropped', purchased: true }, { why: 1 }, { next: null }, { candidates: {} }, { candidates: [null] },
    ...[{ name: '' }, { url: 'javascript:alert(1)' }, { price: -1 }, { checkedOn: '2026-02-30' }, { shop: 'x' }, { price: undefined }].map(change => ({ candidates: [{ ...candidate, ...change }] }))];
  const broken = ['{', '{}', '[null]', JSON.stringify([wish, wish]), ...changes.map(change => JSON.stringify([wish, { ...wish, id: 'b', ...change }]))];
  const git = fakeGit({});
  const read = createLifeWishlistReader(createLifeSource('fixture', git.run));
  for (const text of broken) {
    git.files = { 'lists/wishlist.json': text };
    await assert.rejects(read(), undefined, text);
  }
  await assert.rejects(createLifeRecipesReader(createLifeSource('fixture', fakeGit({ 'lists/recipes.json': JSON.stringify([{ ...recipe, cooked: 1 }]) }).run))());
  git.files = { 'lists/wishlist.json': '[]' };
  assert.deepEqual(await read(), { items: [] });
});

test('lists require an authorized user, never accept a path, and do not mix', async t => {
  const calls = [];
  const reader = name => async () => { calls.push(name); return { items: [name] }; };
  const server = createApi({ application: {}, allowedUids: ['owner'], allowedOrigins: ['https://portal.example'], verifyToken: async token => ({ uid: token }), readExpenses: reader('expenses'), readLifeWishlist: reader('wishlist'), readLifeRecipes: reader('recipes') });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const get = (path, token) => fetch(`http://127.0.0.1:${server.address().port}/life/${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  for (const name of ['wishlist', 'recipes', 'expenses']) {
    calls.length = 0;
    assert.equal((await get(name, null)).status, 401);
    assert.equal((await get(name, 'other')).status, 403);
    assert.equal((await get(`${name}?path=other`, 'owner')).status, 400);
    assert.deepEqual(calls, []);
    assert.deepEqual(await (await get(name, 'owner')).json(), { items: [name] });
    assert.deepEqual(calls, [name]);
  }
});

test('insights passes the page on as it is and rejects anything that is not one', async () => {
  const html = '<!doctype html>\n<p>sample</p>';
  const git = fakeGit({ 'docs/insights.html': html });
  assert.deepEqual(await createLifeInsightsReader(createLifeSource('fixture', git.run))(), { html });
  for (const broken of [{}, { 'docs/insights.html': '' }, { 'docs/insights.html': '{}' }]) {
    git.files = broken;
    await assert.rejects(createLifeInsightsReader(createLifeSource('fixture', git.run))());
  }
});

test('expense summaries require complete Sunday weeks, matching totals and only aggregate fields', async () => {
  const week = { start: '2026-01-04', end: '2026-01-10', total: 20, previous: 0, categories: { A: 20 }, insights: ['a','b','c'], action: 'try' };
  const read = weeks => createExpenseReader(createLifeSource('fixture', fakeGit({ 'finance/weekly.json': JSON.stringify({ weeks }) }).run))();
  assert.deepEqual(await read([week]), { weeks: [week], months: [] });
  for (const patch of [{ total: 15 }, { start: week.end }, { end: week.start }, { details: [] }, { insights: [] }]) {
    await assert.rejects(read([{ ...week, ...patch }]));
  }
  await assert.rejects(read([week, week]));
});

test('monthly income and expense are optional, sorted newest first and checked', async () => {
  const read = months => createExpenseReader(createLifeSource('fixture', fakeGit({ 'finance/weekly.json': JSON.stringify({ weeks: [], months }) }).run))();
  const january = { month: '2026-01', through: '2026-01-31', income: 300, expense: 200 };
  const february = { month: '2026-02', through: '2026-02-07', income: 0, expense: 50 };
  assert.deepEqual(await read([january, february]), { weeks: [], months: [february, january] });
  for (const patch of [{ month: '2026-13', through: '2026-13-01' }, { through: '2026-02-01' }, { through: '2026-01-32' }, { through: undefined }, { income: -1 }, { income: 1.5 }, { expense: '200' }, { balance: 100 }]) {
    await assert.rejects(read([{ ...january, ...patch }]), /month 1/);
  }
  const split = { ...january, categories: { A: 150, B: 50 } };
  assert.deepEqual(await read([split, february]), { weeks: [], months: [february, split] });
  assert.deepEqual(await read([{ ...february, expense: 0, categories: {} }]), { weeks: [], months: [{ ...february, expense: 0, categories: {} }] });
  for (const categories of [{ A: 150 }, { A: 250, B: -50 }, { A: 199.5, B: 0.5 }, { ' ': 200 }, { A: '200' }, [200], null]) {
    await assert.rejects(read([{ ...january, categories }]), /month 1/);
  }
  await assert.rejects(read([{ ...split, details: [] }]), /month 1/);
  await assert.rejects(read([january, january]), /month 2/);
  await assert.rejects(read([null]), /month 1/);
  await assert.rejects(read({}), /months must be an array/);
});

test('the clone made at startup serves the first request, and its failure does not reach a request', async () => {
  const git = fakeGit({ 'notes/reading_log.md': 'sample' });
  let open; git.gate = new Promise(resolve => { open = resolve; });
  const source = createLifeSource('fixture', git.run);
  source.warm();
  const first = createLifeReadingReader(source)();
  open();
  assert.equal(await first, 'sample');
  assert.equal(git.clones, 1);

  const broken = fakeGit({ 'notes/reading_log.md': 'sample' });
  broken.broken = true;
  broken.gate = new Promise(resolve => { open = resolve; });
  const other = createLifeSource('fixture', broken.run);
  other.warm();
  const second = createLifeReadingReader(other)();
  while (broken.clones === 0) await new Promise(resolve => setTimeout(resolve, 1));
  open();
  await new Promise(resolve => setImmediate(resolve));
  broken.broken = false;
  assert.equal(await second, 'sample');
  assert.equal(broken.clones, 2);
});

test('the log names the file, entry and field of an unusable record, never its content', async t => {
  const secret = '秘密の内容';
  const good = { id: 'a', name: secret, url: '', tags: [], rank: 3, memo: '', price: 0, purchased: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };
  const logs = [];
  const git = fakeGit({});
  const source = createLifeSource('fixture', git.run);
  const server = createApi({ application: {}, allowedUids: ['owner'], allowedOrigins: ['https://portal.example'], verifyToken: async token => ({ uid: token }),
    readLifeWishlist: createLifeWishlistReader(source), readLifeSupplies: createLifeSuppliesReader(source), readLifeUpdates: createLifeUpdatesReader(source), readExpenses: createExpenseReader(source), log: entry => logs.push(entry) });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const wishlist = list => ({ 'lists/wishlist.json': JSON.stringify(list) });
  for (const [route, files, reason] of [
    ['wishlist', wishlist([good, { ...good, id: 'b', price: secret }]), 'lists/wishlist.json: entry 2: price'],
    ['wishlist', wishlist([{ ...good, status: secret }]), 'lists/wishlist.json: entry 1: status'],
    ['wishlist', wishlist([{ ...good, [secret]: 1 }]), 'lists/wishlist.json: entry 1: a field that is not known'],
    ['wishlist', { 'lists/wishlist.json': `[{"name": ${secret}}]` }, 'lists/wishlist.json: the file is not valid JSON'],
    ['wishlist', {}, 'lists/wishlist.json: lists/wishlist.json is missing or could not be read'],
    ['updates', { 'docs/updates.json': JSON.stringify([{ date: '2026-01-01', area: secret, title: secret, summary: '', usage: secret }]) }, 'docs/updates.json: entry 1: summary'],
    ['expenses', { 'finance/weekly.json': JSON.stringify({ weeks: [{ start: '2026-01-04', action: secret }] }) }, 'finance/weekly.json: week 1'],
    ['supplies', { ...suppliesFiles(), 'inventory/master/items.json': secret }, 'inventory/derived/estimates.json, inventory/master/items.json, inventory/state/sync_state.json: inventory/master/items.json is not valid JSON'],
  ]) {
    git.files = files;
    const response = await fetch(`http://127.0.0.1:${server.address().port}/life/${route}`, { headers: { Authorization: 'Bearer owner' } });
    assert.equal(response.status, 500);
    assert.equal((await response.json()).message, 'Internal error');
    const { requestId, ...entry } = logs.at(-1);
    assert.deepEqual(entry, { code: 'INTERNAL', reason: `life: ${reason}` });
  }
  git.broken = true;
  await fetch(`http://127.0.0.1:${server.address().port}/life/wishlist`, { headers: { Authorization: 'Bearer owner' } });
  assert.equal(logs.at(-1).reason, 'life: clone failed');
  assert(!JSON.stringify(logs).includes(secret));
});

const explainer = { id: 'sample', title: '架空の解説', date: '2026-01-05' };

test('explainers are listed newest first, and only a listed page is returned', async () => {
  const html = '<!DOCTYPE html><p>sample</p>';
  const older = { ...explainer, id: 'older', date: '2025-01-05' };
  const git = fakeGit({ 'explainers/index.json': JSON.stringify([older, explainer]), 'explainers/sample.html': html, 'explainers/hidden.html': html });
  const reader = createLifeExplainersReader(createLifeSource('fixture', git.run));
  assert.deepEqual(await reader.list(), { items: [explainer, older] });
  assert.deepEqual(await reader.page('sample'), { html });
  assert.equal(await reader.page('hidden'), null);
  assert.equal(git.clones, 1);
  await assert.rejects(reader.page('older'), /explainers\/older.html is missing/);
});

test('an unusable explainer list or page is a failure, and other files stay readable', async () => {
  const source = files => createLifeSource('fixture', fakeGit({ 'notes/reading_log.md': 'log', ...files }).run);
  const index = value => ({ 'explainers/index.json': JSON.stringify(value) });
  for (const files of [{}, { 'explainers/index.json': '{' }, index({}), index([null]), index([explainer, explainer]), index([{ ...explainer, id: '../secret' }]),
    index([{ ...explainer, title: ' ' }]), index([{ ...explainer, date: '2026-02-30' }]), index([{ ...explainer, memo: 'x' }])]) {
    const life = source(files);
    await assert.rejects(createLifeExplainersReader(life).list());
    assert.equal(await createLifeReadingReader(life)(), 'log');
  }
  await assert.rejects(createLifeExplainersReader(source({ ...index([explainer]), 'explainers/sample.html': 'text' })).page('sample'), /not an HTML page/);
  assert.equal(createLifeExplainersReader(null), null);
});

test('explainers require an authorized user and a plain id', async t => {
  const calls = [];
  const explainersReader = { list: async () => { calls.push('list'); return { items: [] }; }, page: async id => { calls.push(id); return id === 'sample' ? { html: 'x' } : null; } };
  const server = createApi({ application: {}, allowedUids: ['owner'], allowedOrigins: ['https://portal.example'], verifyToken: async token => ({ uid: token }), explainersReader });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const get = (suffix, token) => fetch(`http://127.0.0.1:${server.address().port}/life/explainers${suffix}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  for (const suffix of ['', '/sample']) {
    assert.equal((await get(suffix, null)).status, 401);
    assert.equal((await get(suffix, 'other')).status, 403);
    assert.equal((await get(`${suffix}?path=x`, 'owner')).status, 400);
  }
  assert.equal((await get('/..%2Fsecret', 'owner')).status, 404);
  assert.deepEqual(calls, []);
  assert.deepEqual(await (await get('', 'owner')).json(), { items: [] });
  assert.deepEqual(await (await get('/sample', 'owner')).json(), { html: 'x' });
  assert.equal((await get('/other', 'owner')).status, 404);
});
