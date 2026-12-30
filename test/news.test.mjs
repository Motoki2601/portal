import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, mount, startVite } from './render.mjs';

const vite = await startVite();
after(() => vite.close());
const { default: News } = await vite.load('/src/News.tsx');

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

async function open(t, answer) {
  globalThis.fetch = async url => answer(new URL(url).pathname);
  const view = mount(News);
  t.after(view.unmount);
  await view.render({ user: { uid: 'A', getIdToken: async () => 'A' } });
  for (let i = 0; i < 3; i += 1) await act(async () => {});
  return view;
}

test('the newest page is shown first, another day can be chosen, and the frame runs no script', async t => {
  const view = await open(t, path => Response.json(path === '/news' ? { dates: ['2026-12-31', '2026-12-30'] } : { html: `<p>${path}</p>` }));
  const frame = () => view.container.querySelector('iframe');
  assert.equal(frame().getAttribute('srcdoc'), '<p>/news/2026-12-31</p>');
  assert.equal(frame().getAttribute('sandbox'), 'allow-popups allow-popups-to-escape-sandbox');
  const buttons = [...view.container.querySelectorAll('button')];
  assert.deepEqual(buttons.map(b => b.textContent), ['12/31(木)', '12/30(水)']);
  await act(async () => buttons[1].click());
  for (let i = 0; i < 3; i += 1) await act(async () => {});
  assert.equal(frame().getAttribute('srcdoc'), '<p>/news/2026-12-30</p>');
  assert.equal(buttons[1].getAttribute('aria-pressed'), 'true');
});

test('no news and a failure are told apart', async t => {
  const empty = await open(t, () => Response.json({ dates: [] }));
  assert(empty.text().includes('まとめはありません'));
  const failed = await open(t, () => new Response('', { status: 500 }));
  assert(failed.text().includes('取得できませんでした'));
  assert(!failed.text().includes('まとめはありません'));
});
