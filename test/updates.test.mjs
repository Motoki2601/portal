import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, deferred, mount, startVite } from './render.mjs';

const vite = await startVite();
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

test('home shows the three latest updates and repeats no destination of the menu', async t => {
  globalThis.fetch = async url => new URL(url).pathname === '/life/updates'
    ? new Response(JSON.stringify({ items: [1, 2, 3, 4].map(n => update({ title: `機能${n}`, date: '2026-12-09' })) })) : new Response('', { status: 500 });
  const view = mount(Portal);
  t.after(view.unmount);
  const opened = [];
  await view.render({ user: { uid: 'A', getIdToken: async () => 'A' }, onOpen: next => opened.push(next) });
  await act(async () => {});
  const button = [...view.container.querySelectorAll('button')].find(b => b.textContent.includes('アップデート状況'));
  assert.equal(button.textContent, 'アップデート状況12/9機能112/9機能212/9機能3');
  const buttons = [...view.container.querySelectorAll('button')];
  assert.equal(buttons.length, 4);
  for (const target of buttons) await act(async () => target.click());
  assert.deepEqual(opened, ['updates', 'news', 'insights', 'expenses']);
});

test('expense page keeps missing weeks blank and switches between saved reports', async t => {
  const { default: Expenses } = await vite.load('/src/Expenses.tsx');
  const week = { start: '2026-01-18', end: '2026-01-24', total: 1500, previous: 500, categories: { A: 900, B: 600 }, insights: ['a', 'b', 'c'], action: 'try' };
  const weeks = [week, { ...week, start: '2026-01-04', end: '2026-01-10', total: 0, categories: {}, action: 'earlier' }];
  globalThis.fetch = async url => {
    assert.equal(new URL(url).pathname, '/life/expenses');
    return Response.json({ weeks });
  };
  const view = mount(Expenses);
  t.after(view.unmount);
  await view.render({ user: { uid: 'A', getIdToken: async () => 'A' } });
  await act(async () => {});
  assert.match(view.text(), /1,000円増/);
  assert.match(view.text(), /60.0%/);
  assert.equal(view.container.querySelectorAll('button:disabled').length, 10);
  const plot = view.container.querySelector('[aria-label="週別の支出"]');
  const dates = () => [...plot.querySelectorAll('button:enabled')];
  const [first, last] = dates();
  await act(async () => first.click());
  assert.equal(first.getAttribute('aria-pressed'), 'true');
  assert.equal(dates()[1], last);
  const toggle = [...view.container.querySelectorAll('button')].find(b => b.textContent === '折れ線');
  await act(async () => toggle.click());
  assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  assert.equal(plot.querySelectorAll('svg line').length, 3); // gap: grid only
  await act(async () => last.click());
  assert.match(view.text(), /1,000円増/);
  await act(async () => first.click());
  assert.match(view.text(), /earlier/);
  assert.doesNotMatch(view.text(), /NaN|Infinity/);
});
