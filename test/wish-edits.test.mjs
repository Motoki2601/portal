import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, deferred, mount, startVite } from './render.mjs';

const bus = globalThis.portalTest = { auth: null };
const vite = await startVite({
  './firebase': 'export const auth = {}; export const googleProvider = {};',
  'firebase/auth': `export const onAuthStateChanged = (auth, next) => { globalThis.portalTest.auth = next; return () => {}; };
    export const signInWithPopup = () => {}; export const signOut = () => {};`,
});
after(() => vite.close());
const { default: App } = await vite.load('/src/App.tsx');
const { changesOf, errorsOf, fieldsOf } = await vite.load('/src/wishForm.ts');

const KEY = 'portal-wishlist-edits:1';
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; window.localStorage.clear(); setHidden(false); });
function setHidden(hidden) { Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' }); }

const wish = (id, extra = {}) => ({ id, name: `架空の品${id}`, price: 100, url: '', tags: ['架空'], rank: 3, memo: '', purchased: false, createdAt: '2030-01-01T00:00:00.000Z', updatedAt: '2030-01-01T00:00:00.000Z', ...extra });
const flush = async () => { for (let i = 0; i < 12; i += 1) await act(async () => { await new Promise(resolve => setTimeout(resolve)); }); };

// Stands in for the API: saves like the server unless `answer` says otherwise.
function api(items) {
  const server = { items, posts: [], saves: 0, answer: null };
  server.save = body => {
    server.saves++;
    const at = `saved-${server.saves}`;
    if (body.add) server.items = [...server.items, wish(body.add.id, { name: body.add.name, price: 0, tags: [], status: 'interested', updatedAt: at })];
    else {
      const now = server.items.find(item => item.id === body.seen.id);
      if (JSON.stringify(now) !== JSON.stringify(body.seen)) return new Response('{}', { status: 409 });
      server.items = server.items.map(item => item === now ? { ...item, ...body.changes, ...(body.changes.status && { purchased: body.changes.status === 'bought' }), updatedAt: at } : item);
    }
    return Response.json({ items: server.items });
  };
  globalThis.fetch = async (url, options) => {
    if (new URL(url).pathname !== '/life/wishlist') return new Response('', { status: 503 });
    if (options.method !== 'POST') return Response.json({ items: server.items });
    const body = JSON.parse(options.body);
    server.posts.push(body);
    return server.answer ? server.answer(body) : server.save(body);
  };
  return server;
}

async function visit(t, uid = 'A') {
  history.replaceState(null, '');
  const view = mount(App);
  t.after(() => view.unmount().catch(() => {}));
  await view.render({});
  const signIn = async next => { await act(async () => bus.auth(next && { uid: next, getIdToken: async () => next })); await flush(); };
  const button = (name, root = view.container) => [...root.querySelectorAll('button')].find(b => b.textContent === name || b.getAttribute('aria-label') === name);
  const press = async (name, root) => { const node = button(name, root); assert(node, name); await act(async () => node.click()); await flush(); };
  const get = label => view.container.querySelector(`[aria-label="${label}"]`);
  const type = async (node, value) => {
    const proto = { INPUT: window.HTMLInputElement, TEXTAREA: window.HTMLTextAreaElement, SELECT: window.HTMLSelectElement }[node.tagName].prototype;
    await act(async () => {
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(node, value);
      node.dispatchEvent(new window.Event(node.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    });
    await flush();
  };
  const field = name => view.container.querySelector(`dialog [name=${name}]`);
  const open = async () => { await press('リスト'); };
  await signIn(uid);
  return { ...view, signIn, button, press, get, type, field, open, names: () => [...view.container.querySelectorAll('h2')].map(h => h.textContent), editing: () => !!view.container.querySelector('dialog') };
}
const kept = () => window.localStorage.getItem(KEY);

test('a chosen state is saved without a button, leaves the list and can be undone', async t => {
  const server = api([wish('1'), wish('2')]);
  const view = await visit(t); await view.open();
  await view.type(view.get('架空の品1の状態'), 'bought');
  assert.deepEqual(server.posts, [{ seen: wish('1'), changes: { status: 'bought' } }]);
  assert.deepEqual(view.names(), ['架空の品2']);
  assert(view.text().includes('「買った」にしました'));
  await view.press('元に戻す');
  assert.equal(server.items[0].status, 'interested');
  assert.deepEqual(view.names(), ['架空の品1', '架空の品2']);
  assert(!view.button('元に戻す'));
  assert.equal(kept(), null);
});

test('a change is shown before it is saved, and changes are sent one at a time', async t => {
  const server = api([wish('1'), wish('2')]);
  const gates = [deferred(), deferred(), deferred()];
  server.answer = async body => { await gates[server.posts.length - 1].promise; return server.save(body); };
  const view = await visit(t); await view.open();
  await view.type(view.get('架空の品1の状態'), 'comparing');
  await view.type(view.get('架空の品1の状態'), 'decided');
  await view.type(view.get('架空の品2の状態'), 'dropped');
  assert.equal(view.get('架空の品1の状態').value, 'decided');
  assert.deepEqual(view.names(), ['架空の品1']);
  assert(view.text().includes('保存中'));
  for (const [index, gate] of gates.entries()) {
    assert.equal(server.posts.length, index + 1);
    gate.resolve(); await flush();
  }
  assert.deepEqual(server.items.map(item => item.status), ['decided', 'dropped']);
  assert(!view.text().includes('保存中') && !view.text().includes('保存できません') && !view.text().includes('先に変更'));
});

test('closing the form saves what was changed, once, and nothing when nothing was', async t => {
  const server = api([wish('1', { candidates: [{ name: '架空の候補', url: '', price: 0, checkedOn: '2030-01-01' }] })]);
  const view = await visit(t); await view.open();
  await view.press('架空の品1を編集');
  await view.press('閉じる');
  assert(!view.editing());
  assert.equal(server.posts.length, 0);
  await view.press('架空の品1を編集');
  await view.type(view.field('memo'), '直した');
  await view.type(view.field('price'), '');
  await view.press('閉じる');
  assert.deepEqual(server.posts.map(post => post.changes), [{ price: 0, memo: '直した' }]);
  assert.equal(server.items[0].candidates.length, 1);
  assert(!history.state.wish);
  await view.press('架空の品1を編集');
  await view.type(view.field('name'), '別の名前');
  await view.press('変更をやめる');
  assert(!view.editing());
  assert.equal(server.posts.length, 1);
  assert.deepEqual(view.names(), ['架空の品1']);
  assert.equal(kept(), null);
});

test('going back to an earlier value while that value is being saved is not lost', async t => {
  const server = api([wish('1')]);
  const gates = [deferred(), deferred(), deferred()];
  server.answer = async body => { await gates[server.posts.length - 1].promise; return server.save(body); };
  const view = await visit(t); await view.open();
  const write = async memo => { await view.press('架空の品1を編集'); await view.type(view.field('memo'), memo); };
  await write('A'); await view.press('閉じる');
  await write('B'); await view.press('閉じる');
  await write('A');
  gates[0].resolve(); await flush(); // Life has A now, and B is still waiting.
  await view.press('閉じる');
  gates[1].resolve(); gates[2].resolve(); await flush();
  assert.equal(server.items[0].memo, 'A');
  assert(!view.text().includes('先に変更'));
});

test('the back gesture also saves, and the form stays open while something is wrong', async t => {
  const server = api([wish('1')]);
  const view = await visit(t); await view.open();
  await view.press('架空の品1を編集');
  await view.type(view.field('name'), ' ');
  await act(async () => history.back()); await flush();
  assert(view.editing() && view.text().includes('名前を入れてください'));
  assert.equal(server.posts.length, 0);
  await view.type(view.field('name'), '新しい名前');
  await act(async () => history.back()); await flush();
  assert(!view.editing());
  assert.deepEqual(view.names(), ['新しい名前']);
  assert.equal(server.items[0].name, '新しい名前');
});

test('a name is enough to add, and the item can be changed before it is saved', async t => {
  const server = api([wish('1')]);
  const gate = deferred();
  server.answer = async body => { await gate.promise; return server.save(body); };
  const view = await visit(t); await view.open();
  await view.type(view.get('追加するものの名前'), '架空の椅子');
  await view.press('追加');
  assert(view.names().includes('架空の椅子'));
  await view.type(view.get('架空の椅子の状態'), 'comparing');
  gate.resolve(); await flush();
  assert.deepEqual(server.items.map(item => item.status), [undefined, 'comparing']);
  assert.deepEqual(Object.keys(server.posts[0].add), ['id', 'name']);
  assert(!view.text().includes('先に変更'));
});

test('a failure brings the earlier content back and keeps the input for another try', async t => {
  const server = api([wish('1')]);
  server.answer = () => new Response('{}', { status: 500 });
  const view = await visit(t); await view.open();
  await view.press('架空の品1を編集');
  await view.type(view.field('name'), '新しい名前');
  await view.press('閉じる');
  assert.deepEqual(view.names(), ['架空の品1']);
  assert(view.text().includes('保存できませんでした'));
  assert(view.get('架空の品1の状態').disabled);
  assert.equal(server.posts.length, 1); // Not sent again by itself.
  await view.press('編集を開く');
  assert.equal(view.field('name').value, '新しい名前');
  await view.press('閉じる');
  server.answer = null;
  await view.press('もう一度保存');
  assert.deepEqual(view.names(), ['新しい名前']);
  assert(!view.text().includes('保存できませんでした'));

  server.answer = () => new Response('{}', { status: 500 });
  await view.type(view.get('新しい名前の状態'), 'bought');
  assert.deepEqual(view.names(), ['新しい名前']);
  await view.press('取り消す');
  assert(!view.button('元に戻す') && !view.button('もう一度保存'));
  assert.equal(kept(), null);
});

test('an item that changed elsewhere is not overwritten and its latest content is shown', async t => {
  const server = api([wish('1')]);
  const view = await visit(t); await view.open();
  server.items = [wish('1', { name: '会話で直した名前' })];
  await view.press('架空の品1を編集');
  await view.type(view.field('memo'), '画面で直した');
  await view.press('閉じる');
  assert.deepEqual(view.names(), ['会話で直した名前']);
  assert(view.text().includes('先に変更されています'));
  assert.equal(server.items[0].memo, '');
  await view.press('編集を開く');
  assert.deepEqual([view.field('name').value, view.field('memo').value], ['会話で直した名前', '画面で直した']);
  await view.press('閉じる');
  assert.deepEqual([server.items[0].name, server.items[0].memo], ['会話で直した名前', '画面で直した']);
});

test('changes left unsaved at the last visit are sent after the login, and the open form comes back', async t => {
  const server = api([wish('1'), wish('2')]);
  server.answer = () => new Promise(() => {});
  let view = await visit(t); await view.open();
  await view.type(view.get('架空の品1の状態'), 'bought');
  await view.press('架空の品2を編集');
  await view.type(view.field('memo'), '途中まで');
  await view.unmount();

  server.answer = null;
  view = await visit(t);
  assert.equal(server.items[0].status, 'bought'); // Without opening the list.
  await view.open();
  assert.equal(view.field('memo').value, '途中まで');
  await view.press('閉じる');
  assert.equal(server.items[1].memo, '途中まで');
  assert.equal(kept(), null);
});

test('a connection cut while the app was left is tried again on return, without a message', async t => {
  const server = api([wish('1')]);
  const gate = deferred();
  server.answer = () => gate.promise;
  const view = await visit(t); await view.open();
  await view.type(view.get('架空の品1の状態'), 'comparing');
  const turn = hidden => act(async () => { setHidden(hidden); document.dispatchEvent(new window.Event('visibilitychange')); });
  await turn(true);
  gate.reject(Error('cut')); await flush();
  assert.equal(server.posts.length, 1);
  server.answer = null;
  await turn(false); await flush();
  assert.equal(server.items[0].status, 'comparing');
  assert(!view.text().includes('保存できませんでした'));
});

test('signing out or another user removes what was kept, and nothing more is sent', async t => {
  for (const next of [null, 'B']) {
    const server = api([wish('1')]);
    const gate = deferred();
    server.answer = () => gate.promise;
    const view = await visit(t); await view.open();
    await view.type(view.get('架空の品1の状態'), 'bought');
    await view.type(view.get('追加するものの名前'), '秘密');
    await view.press('追加');
    assert(kept().includes('秘密'));
    await view.signIn(next);
    assert.equal(kept(), null);
    gate.resolve(Response.json({ items: [] })); await flush();
    assert.equal(server.posts.length, 1);
    assert.equal(kept(), null);
    await view.unmount();
  }
});

test('the form accepts ordinary ways to write a price and refuses what Life would refuse', () => {
  const item = wish('1', { price: 1.5, tags: ['a', 'b'] });
  const fields = fieldsOf(item);
  assert.deepEqual(changesOf(fields, fields), {});
  for (const [price, value] of [['１，２００円', 1200], ['¥3,000', 3000], ['', 0], ['0', 0]]) assert.deepEqual(changesOf(fields, { ...fields, price }), { price: value });
  assert.deepEqual(changesOf(fields, { ...fields, tags: ' a 、c，c', why: ' 理由 ' }), { tags: ['a', 'c'], why: '理由' });
  for (const wrong of [{ name: ' ' }, { price: '-1' }, { price: 'abc' }, { url: 'javascript:alert(1)' }, { url: 'example.com' }, { url: 'https://' }]) {
    assert.deepEqual(Object.keys(errorsOf({ ...fields, ...wrong })), Object.keys(wrong), JSON.stringify(wrong));
  }
  assert.deepEqual(errorsOf({ ...fields, price: '', url: 'https://example.com/a' }), {});
});
