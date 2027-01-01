import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, mount, startVite } from './render.mjs';

const vite = await startVite();
after(() => vite.close());
const { default: WishlistPage } = await vite.load('/src/WishlistPage.tsx');
const { default: RecipePage } = await vite.load('/src/RecipePage.tsx');

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; window.localStorage.clear(); });

async function open(t, Page, path, items) {
  globalThis.fetch = async url => {
    assert.equal(new URL(url).pathname, path);
    return new Response(JSON.stringify({ items }), { status: items ? 200 : 500 });
  };
  const view = mount(Page);
  t.after(view.unmount);
  await view.render({ user: { uid: 'A', getIdToken: async () => 'A' } });
  await act(async () => {});
  const change = (node, value) => act(async () => {
    if (node.type === 'checkbox') return node.click();
    node.value = value;
    node.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  return { ...view, change, names: () => [...view.container.querySelectorAll('h2')].map(h => h.textContent),
    get: label => view.container.querySelector(`[aria-label="${label}"]`), done: () => view.container.querySelector('input[type=checkbox]') };
}

const entry = (name, extra) => ({ id: name, name, url: '', tags: [], rank: 3, memo: '', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...extra });

test('wishlist sorts, filters and shows bought items only when asked', async t => {
  const wish = (name, extra) => entry(name, { price: 0, purchased: false, ...extra });
  const view = await open(t, WishlistPage, '/life/wishlist', [
    wish('椅子', { price: 3000, rank: 2, tags: ['家具'], memo: '1行目\n2行目' }),
    wish('机', { price: 1000, rank: 5, tags: ['家具'], url: 'https://example.com/desk', createdAt: '2026-01-02T00:00:00.000Z' }),
    wish('鉛筆', { price: 2000, rank: 1, purchased: true, createdAt: '2026-01-03T00:00:00.000Z' }),
  ]);
  assert.deepEqual(view.names(), ['机', '椅子']);
  assert(view.text().includes('2件合計 ¥4,000'));
  assert.equal(view.get('机：商品ページを開く').href, 'https://example.com/desk');
  await view.change(view.done());
  assert.deepEqual(view.names(), ['机', '椅子', '鉛筆']);
  assert(view.text().includes('合計 ¥4,000'));
  for (const [key, names] of [['price_asc', ['机', '鉛筆', '椅子']], ['price_desc', ['椅子', '鉛筆', '机']], ['createdAt', ['鉛筆', '机', '椅子']]]) {
    await view.change(view.get('並び替え'), key);
    assert.deepEqual(view.names(), names);
  }
  await view.change(view.get('タグで絞り込み'), '家具');
  assert.deepEqual(view.names(), ['机', '椅子']);
  const memos = [...view.container.querySelectorAll('button')].filter(b => b.textContent === 'メモ');
  assert.equal(memos.length, 1);
  await act(async () => memos[0].click());
  assert(view.text().includes('1行目\n2行目'));
});

test('sorting by price puts items without a price last', async t => {
  const wish = (name, price) => entry(name, { price, purchased: false });
  const view = await open(t, WishlistPage, '/life/wishlist', [wish('未定', 0), wish('高い', 5000), wish('安い', 100)]);
  for (const [key, names] of [['price_asc', ['安い', '高い', '未定']], ['price_desc', ['高い', '安い', '未定']]]) {
    await view.change(view.get('並び替え'), key);
    assert.deepEqual(view.names(), names);
  }
});

test('wishlist shows each state, the reason, the next step and candidates without opening a card', async t => {
  const wish = (name, extra) => entry(name, { price: 0, purchased: false, ...extra });
  const view = await open(t, WishlistPage, '/life/wishlist', [
    wish('架空の器', { status: 'comparing', why: '理由の例', next: '次の例', candidates: [
      { name: '候補A', url: 'https://example.com/a', price: 1200, checkedOn: '2026-01-31' },
      { name: '候補B', url: '', price: 0, checkedOn: '2026-01-31' },
    ] }),
    wish('架空の棚', { price: 500, status: 'decided' }),
    wish('架空の布'),
    wish('架空の箱', { status: 'bought', purchased: true, price: 100 }),
    wish('架空の傘', { status: 'dropped' }),
  ]);
  assert.deepEqual(view.names(), ['架空の器', '架空の棚', '架空の布']);
  for (const text of ['比較中', '買うと決めた', '気になる', '理由の例', '次の例', '候補A', '¥1,200（2026-01-31確認）', '値段未定（2026-01-31確認）', '合計 ¥500、値段未定 2件']) {
    assert(view.text().includes(text), text);
  }
  assert.equal(view.get('候補A：商品ページを開く').href, 'https://example.com/a');
  assert.equal(view.get('候補B：商品ページを開く'), null);
  await view.change(view.done());
  assert.deepEqual(view.names(), ['架空の器', '架空の棚', '架空の布', '架空の箱', '架空の傘']);
  assert(view.text().includes('買った') && view.text().includes('やめた'));
  assert(view.text().includes('合計 ¥500、値段未定 2件'));
});

test('recipes show ingredients and cooked dishes only when asked', async t => {
  const recipe = (name, extra) => entry(name, { ingredients: '', cooked: false, ...extra });
  const view = await open(t, RecipePage, '/life/recipes', [recipe('汁物', { ingredients: '水' }), recipe('焼き物', { rank: 4, cooked: true })]);
  assert.deepEqual(view.names(), ['汁物']);
  assert(!view.text().includes('作った') || view.text().includes('作った済み'));
  await act(async () => view.container.querySelector('button').click());
  assert(view.text().includes('材料水'));
  await view.change(view.done());
  assert.deepEqual(view.names(), ['焼き物', '汁物']);
});

test('an empty list and a failure are told apart', async t => {
  assert((await open(t, WishlistPage, '/life/wishlist', [])).text().includes('まだ何もありません'));
  const failure = await open(t, RecipePage, '/life/recipes', null);
  assert(failure.text().includes('Lifeから取得できませんでした'));
  assert(!failure.text().includes('まだ何もありません'));
});
