import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, deferred, mount, startVite } from './render.mjs';

const bus = globalThis.portalTest = { auth: null, lists: [] };
const vite = await startVite({
  './firebase': 'export const auth = {}; export const googleProvider = {};',
  'firebase/auth': `export const onAuthStateChanged = (auth, next) => { globalThis.portalTest.auth = next; return () => {}; };
    export const signInWithPopup = () => {}; export const signOut = () => {};`,
  './storage': `const subscribe = (uid, change, error) => { globalThis.portalTest.lists.push({ uid, change, error }); return () => {}; };
    export const subscribeItems = subscribe, subscribeRecipes = subscribe;
    export const saveItems = async () => {}, saveRecipes = async () => {};`,
});
after(() => vite.close());

const { useApi } = await vite.load('/src/useApi.ts');
const { useCollection } = await vite.load('/src/hooks/useCollection.ts');
const { default: App } = await vite.load('/src/App.tsx');

const user = uid => ({ uid, getIdToken: async () => uid });
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; bus.lists = []; });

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

const item = (id, name = id) => ({ id, name, tags: [], rank: 1, price: 0, url: '', memo: '', purchased: false, createdAt: 'v1', updatedAt: 'v1' });

function listOf(t) {
  const sources = [], saved = [];
  const subscribe = (uid, change, error) => { sources.push({ uid, change, error }); return () => {}; };
  const save = async (uid, operation) => { saved.push([uid, operation.kind]); };
  const view = recordHook(props => useCollection(props.uid, subscribe, save));
  t.after(view.unmount);
  return { sources, saved, view };
}

test('list: a first subscription error of B shows no items of A and blocks saving', async t => {
  const { sources, saved, view } = listOf(t);
  await view.render({ uid: 'A' });
  await act(async () => sources[0].change({ items: [item('a')], ready: true }));
  assert.equal(view.last().items.length, 1);
  view.renders.length = 0;
  await view.render({ uid: 'B' });
  await act(async () => sources[1].error());
  assert(view.renders.every(render => render.items.length === 0));
  assert.equal(view.last().loadError, true);
  assert.equal(view.last().ready, false);
  await act(async () => assert.equal(await view.last().upsert({ name: 'new' }, null), false));
  assert.deepEqual(saved, []);
  await act(async () => sources[0].change({ items: [item('a')], ready: true }));
  assert.deepEqual(view.last().items, []);
  await act(async () => sources[1].change({ items: [item('b')], ready: true }));
  assert.deepEqual(view.last().items.map(i => i.id), ['b']);
  await act(async () => assert.equal(await view.last().upsert({ name: 'new' }, null), true));
  assert.deepEqual(saved, [['B', 'add']]);
});

test('list: an error for the same UID keeps its own items but blocks saving', async t => {
  const { sources, view } = listOf(t);
  await view.render({ uid: 'A' });
  await act(async () => sources[0].change({ items: [item('a')], ready: true }));
  await act(async () => sources[0].error());
  assert.deepEqual(view.last().items.map(i => i.id), ['a']);
  assert.equal(view.last().ready, false);
  await act(async () => assert.equal(await view.last().upsert({ name: 'new' }, null), false));
});

test('app: an item of A open in the editor closes when the account switches to B', async t => {
  holdRequests();
  const view = mount(App);
  t.after(view.unmount);
  await view.render({});
  await act(async () => bus.auth(user('A')));
  const click = node => act(async () => node.click());
  await click([...view.container.querySelectorAll('button')].find(b => b.textContent.includes('欲しいもの')));
  // The home tiles subscribed first; the page that just opened is the latest subscriber.
  await act(async () => bus.lists.at(-1).change({ items: [item('a', 'gift of A')], ready: true }));
  await click(view.container.querySelector('.lucide-pencil').closest('button'));
  assert([...document.querySelectorAll('input')].some(input => input.value === 'gift of A'));
  await act(async () => bus.auth(user('B')));
  assert(![...document.querySelectorAll('input')].some(input => input.value === 'gift of A'));
  assert(!view.text().includes('gift of A'));
});
