import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, deferred, mount, startVite } from './render.mjs';

const list = `(uid, change) => { change({ items: [{ id: 'a', name: '秘密の品', rank: 1 }], ready: true }); return () => {}; }`;
const vite = await startVite({
  './storage': `export const subscribeItems = ${list}, subscribeRecipes = ${list}; export const saveItems = async () => {}, saveRecipes = async () => {};`,
});
after(() => vite.close());
const { default: Updates } = await vite.load('/src/Updates.tsx');
const { default: Portal } = await vite.load('/src/Portal.tsx');

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

async function open(t) {
  const answer = deferred();
  globalThis.fetch = url => { assert.equal(new URL(url).pathname, '/life/updates'); return answer.promise; };
  const view = mount(Updates);
  t.after(view.unmount);
  await view.render({ user: { uid: 'A', getIdToken: async () => 'A' } });
  return { view, answer: (body, status = 200) => act(async () => answer.resolve(new Response(JSON.stringify(body), { status }))) };
}

const update = extra => ({ date: '2026-12-29', area: 'Life', title: '機能A', summary: '概要', usage: '使う', ...extra });

test('updates are grouped by day with the weekday, and a note appears only when there is one', async t => {
  const { view, answer } = await open(t);
  assert(view.text().includes('読み込み中'));
  await answer({ items: [update(), update({ title: '機能B', note: '未確認の点' }), update({ title: '機能C', date: '2026-11-29' })] });
  const sections = [...view.container.querySelectorAll('section')];
  assert.deepEqual(sections.map(s => s.querySelector('h2').textContent), ['2026年12月29日(火)', '2026年11月29日(日)']);
  assert.deepEqual(sections.map(s => [...s.querySelectorAll('h3')].map(h => h.textContent)), [['機能A', '機能B'], ['機能C']]);
  assert.equal(view.text().split('補足').length - 1, 1);
});

test('an empty list and a failure are told apart', async t => {
  const empty = await open(t);
  await empty.answer({ items: [] });
  assert(empty.view.text().includes('アップデートはまだありません'));
  const failure = await open(t);
  await failure.answer({}, 500);
  assert(failure.view.text().includes('取得できませんでした'));
  assert(!failure.view.text().includes('まだありません'));
});

test('sources are linked, a long list starts closed, and an older API without them still works', async t => {
  const { view, answer } = await open(t);
  const sources = count => Array.from({ length: count }, (_, i) => ({ title: `記事${i}`, url: `https://example.com/${i}` }));
  await answer({ items: [update({ title: '少ない', sources: sources(1) }), update({ title: '多い', sources: sources(4) }), update({ title: 'なし', sources: [] }), update({ title: '古いAPI' })] });
  assert.deepEqual([...view.container.querySelectorAll('details')].map(d => [d.open, d.querySelectorAll('a').length]), [[true, 1], [false, 4]]);
  assert.equal(view.container.querySelector('a').href, 'https://example.com/0');
});

test('home shows the three latest updates and no names from the lists', async t => {
  globalThis.fetch = async url => new URL(url).pathname === '/life/updates'
    ? new Response(JSON.stringify({ items: [1, 2, 3, 4].map(n => update({ title: `機能${n}`, date: '2026-12-09' })) })) : new Response('', { status: 500 });
  const view = mount(Portal);
  t.after(view.unmount);
  const opened = [];
  await view.render({ user: { uid: 'A', getIdToken: async () => 'A' }, onOpen: next => opened.push(next) });
  await act(async () => {});
  const button = [...view.container.querySelectorAll('button')].find(b => b.textContent.includes('アップデート状況'));
  assert.equal(button.textContent, 'アップデート状況12/9機能112/9機能212/9機能3');
  assert(view.text().includes('1件'));
  assert(!view.text().includes('秘密の品'));
  await act(async () => button.click());
  assert.deepEqual(opened, ['updates']);
});
