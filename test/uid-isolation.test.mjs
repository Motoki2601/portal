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

const { useApi } = await vite.load('/src/useApi.ts');
const { default: App } = await vite.load('/src/App.tsx');

const user = uid => ({ uid, getIdToken: async () => uid });
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

// Requests stay open until the test answers them, even after the page aborts them.
function holdRequests() {
  const requests = [];
  globalThis.fetch = (url, { headers }) => {
    const answer = deferred();
    requests.push({ uid: headers.Authorization.slice(7), path: new URL(url).pathname,
      succeed: body => act(async () => answer.resolve(new Response(JSON.stringify(body)))),
      refuse: () => act(async () => answer.resolve(new Response('', { status: 403 }))) });
    return answer.promise;
  };
  return requests;
}

// Records what every render returned, including the first one after a switch.
function recordHook(hook) {
  const renders = [];
  const view = mount(function Probe(props) { renders.push(hook(props)); return null; });
  return { ...view, renders, last: () => renders.at(-1) };
}

async function apiShowingA(t) {
  const requests = holdRequests();
  const view = recordHook(props => useApi(props.user, props.path));
  t.after(view.unmount);
  await view.render({ user: user('A'), path: '/x' });
  await requests[0].succeed('data of A');
  assert.deepEqual(view.last(), { data: 'data of A', failed: false });
  view.renders.length = 0;
  return { requests, view };
}

test('API: B never sees data of A while loading, and sees only B after success', async t => {
  const { requests, view } = await apiShowingA(t);
  await view.render({ user: user('B'), path: '/x' });
  assert.deepEqual(view.last(), { data: null, failed: false });
  await requests[1].succeed('data of B');
  assert.deepEqual(view.last(), { data: 'data of B', failed: false });
  assert(view.renders.every(render => render.data !== 'data of A'));
});

test('API: a refused request of B shows a failure without data of A', async t => {
  const { requests, view } = await apiShowingA(t);
  await view.render({ user: user('B'), path: '/x' });
  await requests[1].refuse();
  assert.deepEqual(view.last(), { data: null, failed: true });
  assert(view.renders.every(render => render.data === null));
});

test('API: late answers of A, success or failure, are ignored', async t => {
  for (const late of ['succeed', 'refuse']) {
    const requests = holdRequests();
    const view = recordHook(props => useApi(props.user, props.path));
    t.after(view.unmount);
    await view.render({ user: user('A'), path: '/x' });
    await view.render({ user: user('B'), path: '/x' });
    await requests[0][late]('data of A');
    assert.deepEqual(view.last(), { data: null, failed: false });
    await requests[1].succeed('data of B');
    assert.deepEqual(view.last(), { data: 'data of B', failed: false });
  }
});

test('API: a failure of A does not carry over to B, nor a result to another path', async t => {
  const requests = holdRequests();
  const view = recordHook(props => useApi(props.user, props.path));
  t.after(view.unmount);
  const b = user('B');
  await view.render({ user: user('A'), path: '/x' });
  await requests[0].refuse();
  await view.render({ user: b, path: '/x' });
  assert.deepEqual(view.last(), { data: null, failed: false });
  await requests[1].succeed('data of /x');
  assert.deepEqual(view.last(), { data: 'data of /x', failed: false });
  await view.render({ user: b, path: '/y' });
  assert.deepEqual(view.last(), { data: null, failed: false });
});

test('API: a new User object of the same UID refetches but keeps showing its own data', async t => {
  const { requests, view } = await apiShowingA(t);
  await view.render({ user: user('A'), path: '/x' });
  assert.equal(requests.length, 2);
  assert(view.renders.every(render => render.data === 'data of A'));
});

test('app: the lists of A disappear when the account switches to B', async t => {
  for (const [menu, path] of [['欲しいもの', '/life/wishlist'], ['食事', '/life/recipes']]) {
    const requests = holdRequests();
    const view = mount(App);
    t.after(view.unmount);
    await view.render({});
    await act(async () => bus.auth(user('A')));
    const click = text => act(async () => [...view.container.querySelectorAll('button')].find(b => b.textContent === text).click());
    history.replaceState(null, '');
    await click('リスト');
    if (menu !== '欲しいもの') await click(menu);
    await requests.find(request => request.path === path).succeed({ items: [{ id: 'a', name: 'gift of A', tags: [], rank: 1, price: 0, url: '', memo: '', ingredients: '', purchased: false, cooked: false, createdAt: 'v1', updatedAt: 'v1' }] });
    assert(view.text().includes('gift of A'));
    await act(async () => bus.auth(user('B')));
    assert(!view.text().includes('gift of A'));
    assert.equal(requests.filter(request => request.path === path).at(-1).uid, 'B');
  }
});

test('app: a drink of A, list and details, disappears when the account switches to B', async t => {
  const requests = holdRequests();
  const view = mount(App);
  t.after(view.unmount);
  await view.render({});
  await act(async () => bus.auth(user('A')));
  const click = text => act(async () => [...view.container.querySelectorAll('button')].find(b => b.textContent === text).click());
  await click('リスト');
  await click('お酒');
  await requests.find(request => request.path === '/life/alcohols').succeed({ items: [{ id: '2000-001', number: 1, name: 'drink of A', type: 'ジン', again: '◎', hasPhoto: false }] });
  await click('drink of A');
  assert(view.text().includes('また飲みたい'));
  await act(async () => bus.auth(user('B')));
  assert(!view.text().includes('drink of A'));
});

test('app: back and forward restore the drink that was open', async t => {
  history.replaceState(null, '');
  const requests = holdRequests();
  const view = mount(App);
  t.after(view.unmount);
  await view.render({});
  await act(async () => bus.auth(user('A')));
  const click = text => act(async () => [...view.container.querySelectorAll('button')].find(b => b.textContent === text).click());
  const move = steps => act(async () => {
    const moved = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    history.go(steps);
    await moved;
  });
  const answer = () => requests.filter(request => request.path === '/life/alcohols').at(-1)
    .succeed({ items: [{ id: '2000-001', number: 1, name: 'drink of A', type: 'ジン', again: '◎', hasPhoto: false }] });
  await click('リスト');
  await click('お酒');
  await answer();
  await click('drink of A');
  await move(-2);
  await move(1);
  await answer();
  assert(view.text().includes('drink of A'));
  await move(1);
  assert(view.text().includes('また飲みたい'));
});

test('API: a screen opened again shows its last result at once, then the new one, and keeps it on failure', async t => {
  const requests = holdRequests();
  const a = user('A');
  const open = async who => {
    const view = recordHook(props => useApi(props.user, props.path));
    await view.render({ user: who, path: '/x' });
    return view;
  };
  let view = await open(a);
  await requests[0].succeed('old');
  await view.unmount();
  view = await open(a);
  assert.deepEqual(view.renders[0], { data: 'old', failed: false });
  await requests[1].succeed('new');
  assert.deepEqual(view.last(), { data: 'new', failed: false });
  await view.unmount();
  view = await open(a);
  await requests[2].refuse();
  assert.deepEqual(view.last(), { data: 'new', failed: true });
  await view.unmount();
  // Neither another user nor a later sign-in of the same user sees it.
  for (const next of [user('B'), user('A')]) {
    view = await open(next);
    t.after(view.unmount);
    assert.deepEqual(view.last(), { data: null, failed: false });
  }
});
