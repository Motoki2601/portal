import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { act, mount, startVite } from './render.mjs';

const lists = globalThis.exportTest = {};
const vite = await startVite({
  './storage': `const subscribe = name => (uid, change) => { globalThis.exportTest[name] = change; return () => {}; };
    export const subscribeItems = subscribe('wishlist'), subscribeRecipes = subscribe('recipes');
    export const saveItems = async () => {}, saveRecipes = async () => {};`,
});
after(() => vite.close());
const { default: ListExport } = await vite.load('/src/ListExport.tsx');

const dates = { createdAt: '2026-01-02T03:04:05.678Z', updatedAt: '2026-02-03T04:05:06.789Z' };
const wish = { id: 'w1', name: '架空の椅子', price: 1200.5, url: '', tags: ['家具'], rank: 4, memo: '1行目\n2行目 "引用"', purchased: true, legacy: '型にない項目', ...dates };
const recipe = { id: 'r1', name: '架空のスープ', url: 'https://example.com/r', tags: [], rank: 2, ingredients: '水', memo: '', cooked: false, ...dates };
const show = async (view, wishlist, recipes) => {
  await view.render({ user: { uid: 'A' } });
  await act(async () => { lists.wishlist(wishlist); lists.recipes(recipes); });
};
const buttons = view => [...view.container.querySelectorAll('button')];

test('nothing can be exported until both lists have come from the server', async t => {
  const view = mount(ListExport);
  t.after(view.unmount);
  for (const [first, second] of [[false, false], [true, false], [false, true]]) {
    await show(view, { items: [wish], ready: first }, { items: [], ready: second });
    assert(buttons(view).every(button => button.disabled));
  }
});

test('both ways export every stored field unchanged, finished items included', async t => {
  const copied = [], blobs = [], realCreate = URL.createObjectURL, realClick = window.HTMLAnchorElement.prototype.click;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied.push(text); } } });
  URL.createObjectURL = blob => { blobs.push(blob); return 'blob:test'; };
  window.HTMLAnchorElement.prototype.click = () => {};
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => { URL.createObjectURL = realCreate; window.HTMLAnchorElement.prototype.click = realClick; delete navigator.clipboard; });

  const view = mount(ListExport);
  t.after(view.unmount);
  await show(view, { items: [wish], ready: true }, { items: [recipe], ready: true });
  for (const button of buttons(view)) await act(async () => button.click());
  assert.deepEqual([copied.length, blobs.length], [1, 1]);
  for (const text of [copied[0], await blobs[0].text()]) {
    const { exportedAt, ...lists } = JSON.parse(text);
    assert(!Number.isNaN(Date.parse(exportedAt)));
    assert.deepEqual(lists, { wishlist: [wish], recipes: [recipe] });
  }
});
