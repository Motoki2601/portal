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
const answers = title => ({
  '/calendar/events': { fetchedAt: new Date().toISOString(), truncated: false, events: [{ title, allDay: true, start: today, end: today }] },
  '/life/supplies': { estimatedOn: today, items: [{ name: '架空の石けん', date: today, daysLeft: 0, confidence: 'high' }] },
  '/life/expenses': { weeks: [{ start: '2025-12-28', end: '2026-01-03', total: 98765, previous: 0, categories: { A: 98765 }, insights: ['a', 'b', 'c'], action: 'try' }] },
  '/life/reading': { content: '| 書名 | 著者等 | 状態 | メモ |\n| --- | --- | --- | --- |\n| 架空の本 | 架空の著者 | 読み終わった |  |' },
  '/life/wishlist': { items: [] },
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

test('only the schedule and supplies are kept', async t => {
  await visit(t, answers('予定'));
  await signIn('A');
  const kept = JSON.stringify(Object.entries({ ...window.localStorage }));
  assert(kept.includes('架空の石けん'));
  assert(!kept.includes('98765') && !kept.includes('架空の本'));
  assert.deepEqual(Object.keys(JSON.parse(window.localStorage.getItem('portal-today:1')).results).sort(), ['/calendar/events', '/life/supplies']);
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
