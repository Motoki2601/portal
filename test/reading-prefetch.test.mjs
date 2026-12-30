import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, deferred, mount, startVite } from './render.mjs';

const bus = globalThis.portalTest = { auth: null, current: null };
const vite = await startVite({
  './firebase': 'export const auth = { get currentUser() { return globalThis.portalTest.current; } }; export const googleProvider = {};',
  'firebase/auth': `export const onAuthStateChanged = (auth, next) => { globalThis.portalTest.auth = next; return () => {}; };
    export const signInWithPopup = () => {}; export const signOut = () => {};`,
});
after(() => vite.close());
const { default: App } = await vite.load('/src/App.tsx');

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const log = title => ({ content: `| 書名 | 著者等 | 状態 | メモ |\n| --- | --- | --- | --- |\n| ${title} | 架空の著者 | 読み終わった |  |` });

// Only requests for the reading log are kept; everything else on the page fails.
async function open(t) {
  const requests = [];
  globalThis.fetch = async (url, { headers }) => {
    if (new URL(url).pathname !== '/life/reading') return new Response('', { status: 503 });
    const answer = deferred();
    requests.push({ uid: headers.Authorization.slice(7),
      succeed: title => act(async () => answer.resolve(new Response(JSON.stringify(log(title))))),
      refuse: () => act(async () => answer.resolve(new Response('', { status: 503 }))) });
    return answer.promise;
  };
  const view = mount(App);
  const signIn = uid => act(async () => { bus.current = uid && { uid, getIdToken: async () => uid }; bus.auth(bus.current); });
  t.after(async () => { await signIn(null); await view.unmount(); });
  await view.render({});
  const press = text => act(async () => [...view.container.querySelectorAll('button')].find(b => b.textContent === text).click());
  // The shelf is a tab under リスト.
  const go = async tab => { await press('リスト'); await press(tab); };
  return { view, requests, signIn, go };
}

test('books fetched on the home screen are there when the shelf opens, and are then refreshed', async t => {
  const { view, requests, signIn, go } = await open(t);
  await signIn('A');
  assert.equal(requests.length, 1);
  await requests[0].succeed('古い本');
  await go('読書');
  assert(view.text().includes('古い本'));
  assert.equal(requests.length, 2);
  await requests[1].succeed('新しい本');
  assert(view.text().includes('新しい本') && !view.text().includes('古い本'));
});

test('opening the shelf during the fetch waits for it instead of asking twice', async t => {
  const { view, requests, signIn, go } = await open(t);
  await signIn('A');
  await go('読書');
  assert(view.text().includes('読み込んでいます'));
  await requests[0].succeed('本');
  assert.equal(requests.length, 1);
  assert(view.text().includes('架空の著者'));
});

test('a failed fetch on the home screen is retried by the shelf', async t => {
  const { view, requests, signIn, go } = await open(t);
  await signIn('A');
  await requests[0].refuse();
  await go('読書');
  await requests[1].succeed('本');
  assert(view.text().includes('架空の著者'));
  assert.equal(view.container.querySelector('[role=alert]'), null);
});

test('a failed refresh keeps the earlier books and says so', async t => {
  const { view, requests, signIn, go } = await open(t);
  await signIn('A');
  await requests[0].succeed('前の本');
  await go('読書');
  await requests[1].refuse();
  assert(view.text().includes('前の本'));
  assert(view.container.querySelector('[role=alert]').textContent.includes('前に取得した内容'));
});

test('books of A, finished or still loading, never reach B or a later session', async t => {
  const { view, requests, signIn, go } = await open(t);
  await signIn('A');
  await requests[0].succeed('Aの本');
  await go('読書');
  await signIn('B');
  assert(!view.text().includes('Aの本'));
  await requests[1].succeed('Aの遅い本');
  assert(!view.text().includes('Aの'));
  const own = requests.filter(request => request.uid === 'B');
  assert.equal(own.length, 1);
  await own[0].succeed('Bの本');
  assert(view.text().includes('Bの本'));
  await signIn(null);
  await signIn('B');
  assert(!view.text().includes('Bの本'));
});

test('the other lists are fetched after the reading log, and not after signing out', async t => {
  const { requests, signIn } = await open(t);
  const lists = [];
  const inner = globalThis.fetch;
  globalThis.fetch = (url, options) => {
    const { pathname } = new URL(url);
    if (['/life/wishlist', '/life/recipes', '/life/alcohols'].includes(pathname)) lists.push(pathname);
    return inner(url, options);
  };
  await signIn('A');
  await signIn(null);
  await requests[0].succeed('本');
  assert.deepEqual(lists, []);
  await signIn('A');
  assert.deepEqual(lists, []);
  await requests[1].succeed('本');
  assert.deepEqual(lists, ['/life/wishlist', '/life/recipes', '/life/alcohols']);
});
