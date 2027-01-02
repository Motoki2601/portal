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
  for (let i = 0; i < 6; i += 1) await act(async () => {});
  return view;
}

const article = (title, extra = '') => `<article><h2>${title}</h2><p>要約</p>${extra}<p class="sub">参照元：<a href="https://example.com/1" target="_blank">https://example.com/1</a></p></article>`;
const page = body => `<!doctype html><html><head><style>h3{color:red}</style></head><body><main><h1>Claudeニュース</h1>${body}</main></body></html>`;
const inside = view => new window.DOMParser().parseFromString(view.container.querySelector('iframe').getAttribute('srcdoc'), 'text/html');
const texts = (root, selector) => [...root.querySelectorAll(selector)].map(element => element.textContent);

test('every day is in one frame that runs no script, newest first, with only the day of publication', async t => {
  const pages = {
    '/news/2026-12-31': page(`${article('新しい形', '<details><summary>詳細</summary><dl><dt>変わったこと</dt><dd>架空</dd></dl></details>')}`),
    '/news/2026-12-30': page(`<p class="sub">今日の一番：前の形</p><section><h3>12/24（木）発表</h3>${article('前の形')}</section>`),
  };
  const view = await open(t, path => Response.json(path === '/news' ? { dates: ['2026-12-31', '2026-12-30'] } : { html: pages[path] }));
  assert.equal(view.container.querySelectorAll('iframe').length, 1);
  assert.equal(view.container.querySelector('iframe').getAttribute('sandbox'), 'allow-popups allow-popups-to-escape-sandbox');
  assert.equal(view.container.querySelectorAll('button, [role=alert]').length, 0);
  const frame = inside(view);
  assert.deepEqual(texts(frame, 'h1, h2, h3'), ['12/31（木）', '新しい形', '12/30（水）', '前の形']);
  assert(!frame.body.textContent.includes('発表'));
  assert(!frame.body.textContent.includes('今日の一番：'));
  assert.deepEqual([...frame.querySelectorAll('a')].map(a => a.target), ['_blank', '_blank']);
  assert.deepEqual([...frame.querySelectorAll('details')].map(one => one.open), [false]);
});

test('an article in an unexpected form is still shown', async t => {
  const view = await open(t, path => Response.json(path === '/news' ? { dates: ['2026-12-31'] } : { html: '<p>架空の、型にない文章</p>' }));
  assert(inside(view).body.textContent.includes('架空の、型にない文章'));
});

test('a day that cannot be read is named and does not hide the others', async t => {
  window.localStorage.clear();
  const view = await open(t, path => path === '/news' ? Response.json({ dates: ['2026-12-31', '2026-12-30'] })
    : path.endsWith('31') ? new Response('', { status: 503 }) : Response.json({ html: page(article('読めた記事')) }));
  assert.deepEqual(texts(inside(view), 'h1, h2'), ['12/30（水）', '読めた記事']);
  assert.deepEqual(texts(view.container, '[role=alert]'), ['12/31（木）のまとめは取得できませんでした。']);
  assert.equal(window.localStorage.length, 0, 'the newest day was not shown, so it stays new');
  const none = await open(t, path => path === '/news' ? Response.json({ dates: ['2026-12-31'] }) : new Response('', { status: 503 }));
  assert(none.text().includes('取得できませんでした。時間をおいて'));
  assert.equal(none.container.querySelector('iframe'), null);
});

test('no news and a failure are told apart', async t => {
  const empty = await open(t, () => Response.json({ dates: [] }));
  assert(empty.text().includes('まとめはありません'));
  const failed = await open(t, () => new Response('', { status: 500 }));
  assert(failed.text().includes('取得できませんでした'));
  assert(!failed.text().includes('まとめはありません'));
});

test('a kept page says so once when the list, the page or both could not be refreshed', async () => {
  const user = { uid: 'stale', getIdToken: async () => 'stale' };
  const show = async (listOk, pageOk) => {
    globalThis.fetch = async url => {
      const list = new URL(url).pathname === '/news';
      if (!(list ? listOk : pageOk)) return new Response('', { status: 503 });
      return Response.json(list ? { dates: ['2000-01-02'] } : { date: '2000-01-02', html: '<p>架空</p>' });
    };
    const view = mount(News);
    await view.render({ user });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
    const result = [view.container.querySelectorAll('iframe').length, view.text().split('前回の内容').length - 1];
    await view.unmount();
    return result;
  };
  assert.deepEqual(await show(true, true), [1, 0]);
  assert.deepEqual(await show(true, false), [1, 1]);
  assert.deepEqual(await show(false, true), [1, 1]);
  assert.deepEqual(await show(false, false), [1, 1]);
});
