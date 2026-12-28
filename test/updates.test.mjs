import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, deferred, mount, startVite } from './render.mjs';

const vite = await startVite();
after(() => vite.close());
const { default: Updates } = await vite.load('/src/Updates.tsx');

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

async function open(t) {
  const answer = deferred();
  globalThis.fetch = url => { assert.equal(new URL(url).pathname, '/life/updates'); return answer.promise; };
  const view = mount(Updates);
  t.after(view.unmount);
  await view.render({ user: { uid: 'A', getIdToken: async () => 'A' }, onBack: () => {} });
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
