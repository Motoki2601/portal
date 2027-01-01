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

// Fictional answers. A test changes them to publish something new, or removes one to make it fail.
const answers = () => ({
  '/news': { dates: ['2026-01-05'] },
  '/news/2026-01-05': { html: '<p>news</p>' },
  '/life/updates': { items: [{ date: '2026-01-04', area: 'Life', title: '架空の機能', summary: '概要', usage: '使う' }] },
  '/life/expenses': { weeks: [{ start: '2025-12-28', end: '2026-01-03', total: 1234, previous: 0, categories: { A: 1234 }, insights: ['a', 'b', 'c'], action: 'try' }] },
  '/life/insights': { html: '<!doctype html><article><h2>1/2（金）の振り返り</h2></article>' },
});

const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => {}); };

async function open(t, data = answers()) {
  history.replaceState(null, '');
  globalThis.fetch = async url => {
    const body = data[new URL(url).pathname];
    return body ? Response.json(body) : new Response('', { status: 503 });
  };
  const view = mount(App);
  t.after(view.unmount);
  await view.render({});
  await act(async () => { bus.current = { uid: 'A', getIdToken: async () => 'A' }; bus.auth(bus.current); });
  await flush();
  const all = selector => [...view.container.querySelectorAll(selector)];
  const click = async (text, selector = 'button') => {
    await act(async () => all(selector).find(b => b.textContent === text).click());
    await flush();
  };
  return {
    ...view, data, click,
    menu: label => click(label, 'nav button'),
    tabs: () => all('[role=group][aria-label] > button[aria-pressed]').map(b => b.textContent),
    current: () => [all('nav [aria-current=page]')[0]?.textContent, all('main > [role=group] [aria-pressed=true]')[0]?.textContent],
    fresh: () => all('[aria-labelledby=fresh] li').map(li => li.textContent),
    note: () => view.container.querySelector('[aria-labelledby=fresh] > p')?.textContent,
    back: async () => {
      await act(async () => {
        const moved = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
        history.back();
        await moved;
      });
      await flush();
    },
  };
}

test('four menus, each opening its left tab, and back returns to the tab seen before', async t => {
  const view = await open(t);
  assert.deepEqual([...view.container.querySelectorAll('nav button')].map(b => b.textContent), ['今日', '読む', '振り返り', 'リスト']);
  assert.deepEqual(view.current(), ['今日', undefined]);
  await view.menu('読む');
  assert.deepEqual(view.tabs(), ['ニュース', '解説', 'アップデート']);
  assert.deepEqual(view.current(), ['読む', 'ニュース']);
  await view.menu('振り返り');
  assert.deepEqual(view.tabs().slice(0, 2), ['家計', '使い方']);
  await view.click('使い方', 'main > [role=group] button');
  await view.menu('リスト');
  assert.deepEqual(view.tabs().slice(0, 4), ['欲しいもの', '食事', 'お酒', '読書']);
  assert.deepEqual(view.current(), ['リスト', '欲しいもの']);
  await view.back();
  assert.deepEqual(view.current(), ['振り返り', '使い方']);
  await view.back();
  assert.deepEqual(view.current(), ['読む', 'ニュース']);
  await view.back();
  assert.deepEqual(view.current(), ['今日', undefined]);
});

test('the home screen is schedule, new reports and supplies, in that order', async t => {
  const view = await open(t);
  assert.deepEqual([...view.container.querySelectorAll('main h2')].map(h => h.textContent), ['今週の予定', '新着', '補充が近い消耗品']);
});

test('a first visit lists every report, and opening one removes it, also after a reload', async t => {
  const view = await open(t);
  assert.deepEqual(view.fresh(), ['ニュース1/5(月)', 'アップデート1/4(日)', '家計1/3(土)', '使い方1/2(金)']);
  await act(async () => view.container.querySelector('[aria-labelledby=fresh] li button').click());
  await flush();
  assert.deepEqual(view.current(), ['読む', 'ニュース']);
  await view.menu('今日');
  assert.deepEqual(view.fresh().map(row => row.slice(0, 2)), ['アッ', '家計', '使い']);
  // Opened from the menu and the tabs instead of the list.
  await view.menu('読む');
  await view.click('アップデート', 'main > [role=group] button');
  await view.menu('振り返り');
  await view.click('使い方', 'main > [role=group] button');
  await view.menu('今日');
  assert.deepEqual(view.fresh(), []);
  assert.equal(view.note(), '新着はありません。');

  const reloaded = await open(t);
  assert.deepEqual(reloaded.fresh(), []);
  const stored = window.localStorage.getItem('portal-seen:A');
  for (const content of ['架空の機能', '1234', '2026', '振り返り']) assert(!stored.includes(content), content);

  const next = answers();
  next['/life/expenses'].weeks[0].total = 2000;
  const updated = await open(t, next);
  assert.deepEqual(updated.fresh(), ['家計1/3(土)']);

  // The month changes while the newest week stays the same.
  await updated.menu('振り返り');
  next['/life/expenses'].months = [{ month: '2026-01', through: '2026-01-05', income: 300, expense: 200 }];
  const month = await open(t, next);
  assert.deepEqual(month.fresh(), ['家計1/5(月)']);
});

test('a report that could not be checked or shown is never reported as seen or as nothing new', async t => {
  const data = answers();
  delete data['/news/2026-01-05'];
  delete data['/life/updates'];
  const view = await open(t, data);
  assert.equal(view.note(), '確認できないものがありました。');
  await view.menu('読む');
  await view.menu('今日');
  assert(view.fresh()[0].startsWith('ニュース'));
});

test('an explainer opens from the list, and the back gesture, the button and the tab return to the list', async t => {
  const data = answers();
  data['/life/explainers'] = { items: [{ id: 'new', title: '架空の解説B', date: '2026-01-05' }, { id: 'old', title: '架空の解説A', date: '2025-01-04' }] };
  data['/life/explainers/new'] = { html: '<!doctype html><p>B</p>' };
  const view = await open(t, data);
  assert(!view.fresh().some(row => row.startsWith('解説')));
  await view.menu('読む');
  await view.click('解説', 'main > [role=group] button');
  const rows = () => [...view.container.querySelectorAll('main li')].map(li => li.textContent);
  const frame = () => view.container.querySelector('iframe');
  const list = ['架空の解説B2026年1月5日(月)', '架空の解説A2025年1月4日(土)'];
  assert.deepEqual(rows(), list);
  const openFirst = async () => { await act(async () => view.container.querySelector('main li button').click()); await flush(); };
  await openFirst();
  assert(frame().getAttribute('srcdoc').endsWith('<p>B</p>'));
  await view.back();
  assert.equal(frame(), null);
  for (const label of ['一覧', '解説']) {
    await openFirst();
    assert(frame());
    const moved = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    await view.click(label, label === '一覧' ? 'main button' : 'main > [role=group] button');
    await act(async () => { await moved; });
    assert.equal(frame(), null);
    assert.deepEqual(rows(), list);
  }
  // Leaving an open page for another tab leaves no extra entry behind.
  await openFirst();
  await view.click('アップデート', 'main > [role=group] button');
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 100)); });
  await flush();
  assert.deepEqual(view.current(), ['読む', 'アップデート']);
  await view.back();
  assert.deepEqual(view.current(), ['今日', undefined]);
});
