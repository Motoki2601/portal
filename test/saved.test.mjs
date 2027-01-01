import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, mount, startVite } from './render.mjs';

const bus = globalThis.portalTest = { auth: null, current: null };
const vite = await startVite({
  './firebase': 'export const auth = { get currentUser() { return globalThis.portalTest.current; } }; export const googleProvider = {};',
  'firebase/auth': `export const onAuthStateChanged = (auth, next) => { globalThis.portalTest.auth = next; return () => {}; };
    export const signInWithPopup = () => {}; export const signOut = () => {};`,
});
after(() => vite.close());
const { default: App } = await vite.load('/src/App.tsx');

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; window.localStorage.clear(); });

const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const wish = name => ({ id: name, name, url: '', tags: [], rank: 3, memo: '', price: 0, purchased: false, createdAt: '2030-01-01T00:00:00.000Z', updatedAt: '2030-01-01T00:00:00.000Z' });
const answers = title => ({
  '/calendar/events': { fetchedAt: new Date().toISOString(), truncated: false, events: [{ title, allDay: true, start: today, end: today }] },
  '/life/supplies': { estimatedOn: today, items: [{ name: '架空の石けん', date: today, daysLeft: 0, confidence: 'high' }] },
  '/life/expenses': { weeks: [{ start: '2025-12-28', end: '2026-01-03', total: 98765, previous: 0, categories: { A: 98765 }, insights: ['a', 'b', 'c'], action: 'try' }] },
  '/life/reading': { content: '| 書名 | 著者等 | 状態 | メモ |\n| --- | --- | --- | --- |\n| 架空の本 | 架空の著者 | 読み終わった |  |' },
  '/life/wishlist': { items: [wish('架空の椅子')] },
  '/life/recipes': { items: [{ ...wish('架空の汁物'), ingredients: '', cooked: false }] },
  '/life/alcohols': { items: [{ id: '2030-001', number: 1, name: '架空の酒', type: '', again: '', hasPhoto: true }] },
});
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => {}); };
const signIn = async uid => { await act(async () => { bus.current = uid && { uid, getIdToken: async () => uid }; bus.auth(bus.current); }); await flush(); };

// Opens the app as a new visit. Without answers the API never replies.
async function visit(t, data) {
  history.replaceState(null, '');
  const calls = [];
  globalThis.fetch = async url => {
    const { pathname } = new URL(url);
    calls.push(pathname);
    if (!data) return new Promise(() => {});
    return data[pathname] ? Response.json(data[pathname]) : new Response('', { status: 503 });
  };
  const view = mount(App);
  t.after(() => view.unmount().catch(() => {}));
  await view.render({});
  return { ...view, calls };
}

test('the last schedule and supplies are shown before the login is known, then replaced', async t => {
  const first = await visit(t, answers('前の予定'));
  assert(first.text().includes('読み込み中'));
  await signIn('A');
  assert(first.text().includes('前の予定') && !first.text().includes('前回の内容'));
  await first.unmount();

  const next = await visit(t, answers('新しい予定'));
  assert(next.text().includes('前の予定') && next.text().includes('架空の石けん') && next.text().includes('前回の内容、更新中'));
  assert.deepEqual(next.calls, []);
  await signIn('A');
  assert(next.text().includes('新しい予定') && !next.text().includes('前の予定') && !next.text().includes('前回の内容'));
});

test('only the schedule, supplies and the four lists are kept, without opening a list', async t => {
  await visit(t, answers('予定'));
  await signIn('A');
  const kept = JSON.stringify(Object.entries({ ...window.localStorage }));
  assert(kept.includes('架空の石けん'));
  assert(!kept.includes('98765'));
  assert.deepEqual(Object.keys(JSON.parse(window.localStorage.getItem('portal-today:1')).results).sort(), ['/calendar/events', '/life/alcohols', '/life/reading', '/life/recipes', '/life/supplies', '/life/wishlist']);
});

const TABS = [['欲しいもの', '架空の椅子'], ['食事', '架空の汁物'], ['お酒', '架空の酒'], ['読書', '架空の本']];
const press = (view, name) => act(async () => [...view.container.querySelectorAll('button')].find(b => b.textContent === name).click());

test('the lists are shown before the login is known and can be changed only after it', async t => {
  const first = await visit(t, answers('予定'));
  await signIn('A');
  await first.unmount();

  const next = await visit(t, null);
  await press(next, 'リスト');
  for (const [tab, text] of TABS) {
    await press(next, tab);
    assert(next.text().includes(text) && next.text().includes('更新中'), tab);
  }
  await press(next, '欲しいもの');
  const controls = () => [...next.container.querySelectorAll('article select, article button')].concat([...next.container.querySelectorAll('button')].find(b => b.textContent === '追加'));
  assert(controls().every(control => control.disabled));
  assert.deepEqual(next.calls, []);
  await signIn('A');
  assert(next.text().includes('架空の椅子') && next.text().includes('更新中'));
  assert(controls().every(control => !control.disabled));
  await signIn(null); // Drops the requests that are never answered.
});

test('a list that cannot be refreshed stays and is marked as old', async t => {
  const first = await visit(t, answers('予定'));
  await signIn('A');
  await first.unmount();
  const next = await visit(t, {});
  await signIn('A');
  await press(next, 'リスト');
  for (const [tab, text] of TABS) {
    await press(next, tab);
    await flush();
    assert(next.text().includes(text) && /前回の内容を表示|前に取得した内容/.test(next.text()) && !next.text().includes('更新中'), tab);
  }
});

test('a refreshed list replaces the kept one', async t => {
  const first = await visit(t, answers('予定'));
  await signIn('A');
  await first.unmount();
  const next = await visit(t, { ...answers('予定'), '/life/wishlist': { items: [wish('新しい椅子')] } });
  await press(next, 'リスト');
  assert(next.text().includes('架空の椅子'));
  await signIn('A');
  assert(next.text().includes('新しい椅子') && !next.text().includes('架空の椅子') && !next.text().includes('更新中'));
  assert(window.localStorage.getItem('portal-today:1').includes('新しい椅子'));
});

test('signing out removes the kept data, also when the login turns out to have ended', async t => {
  for (const reopened of [false, true]) {
    let view = await visit(t, answers('Aの予定'));
    await signIn('A');
    if (reopened) { await view.unmount(); view = await visit(t, null); assert(view.text().includes('Aの予定')); }
    await signIn(null);
    assert.equal(window.localStorage.getItem('portal-today:1'), null);
    assert(view.text().includes('Googleでログイン') && !view.text().includes('Aの予定'));
    await view.unmount();
  }
});

test('another user never sees the kept data once signed in, and it is removed', async t => {
  const view = await visit(t, answers('Aの予定'));
  await signIn('A');
  await view.unmount();
  const next = await visit(t, null);
  await signIn('B');
  assert(!next.text().includes('Aの予定'));
  assert.equal(window.localStorage.getItem('portal-today:1'), null);
});

test('broken kept data is ignored', async t => {
  window.localStorage.setItem('portal-today:1', '{');
  const view = await visit(t, answers('予定'));
  assert(view.text().includes('読み込み中'));
  await signIn('A');
  assert(view.text().includes('予定'));
});

test('an answer whose body arrives after signing out is not kept', async t => {
  const view = await visit(t, answers('予定'));
  const inner = globalThis.fetch;
  const release = [];
  globalThis.fetch = async (url, options) => {
    const response = await inner(url, options);
    const body = await response.json();
    return { ok: true, status: 200, json: () => new Promise(resolve => release.push(() => resolve(body))) };
  };
  await signIn('A');
  await flush();
  assert(release.length > 0);
  await signIn(null);
  await act(async () => release.forEach(go => go()));
  await flush();
  assert.equal(window.localStorage.getItem('portal-today:1'), null);
  await view.unmount();
});
