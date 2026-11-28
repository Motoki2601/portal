import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { generateKeyPairSync, verify } from 'node:crypto';
import { createApplication } from '../application.mjs';
import { createApi } from '../http.mjs';
import { createReadingSource } from '../reading-shelf.mjs';

const orders = [{ id: 'order-a', orderedOn: '2026-07-01', revision: 2, userOverrides: { orderedOn: { value: '2026-07-04', observationId: 'correction-a' } } }, { id: 'order-b', orderedOn: '2026-07-03', revision: 1 }];
const lines = [{ id: 'line-a', orderId: 'order-a', productId: 'product-a', quantity: 2, amountMinor: 900 }, { id: 'line-b', orderId: 'order-b', productId: 'product-b', quantity: null, amountMinor: null }];
const products = [{ id: 'product-a', canonicalName: '架空クリーナー' }, { id: 'product-b', canonicalName: '架空石けん' }];
test('HTTP authentication, origin, validation and uid boundary', async t => {
  const calls = [];
  const application = createApplication({ readHistory: async uid => { calls.push(uid); return { orders, lines, products }; }, recordState: async (uid, value) => { calls.push(uid); return { observationId: value.observationId }; } }, () => new Date('2026-10-05T00:00:00Z'));
  const server = createApi({ application, allowedUids: ['owner'], allowedOrigins: ['https://motoki2601.github.io'], verifyToken: async token => {
    if (['expired', 'wrong-project', 'revoked'].includes(token)) throw Object.assign(Error(), { code: token === 'expired' ? 'auth/id-token-expired' : token === 'revoked' ? 'auth/id-token-revoked' : 'auth/argument-error' });
    if (token === 'unavailable') throw Object.assign(Error(), { code: 'auth/internal-error' });
    return { uid: token === 'owner-token' ? 'owner' : 'other' };
  } });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const url = `http://127.0.0.1:${server.address().port}`;
  const get = (path, token, extra = {}) => fetch(url + path, { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra } });
  assert.equal((await get('/health')).status, 200);
  assert.equal((await get('/me')).status, 401);
  for (const token of ['expired', 'wrong-project', 'revoked']) assert.equal((await get('/purchase-history', token)).status, 401);
  assert.equal((await get('/me', 'unavailable')).status, 503);
  assert.equal((await get('/me', 'other-token')).status, 403);
  assert.equal((await get('/me', 'owner-token', { Origin: 'https://evil.invalid' })).status, 403);
  assert.equal((await get('/me', 'owner-token')).status, 200);
  assert.deepEqual(await (await get('/me', 'owner-token')).json(), { uid: 'owner' });
  for (const query of ['uid=other', 'productId=..%2Fother', 'limit=101', 'limit=0', 'limit=2&limit=3', 'fromOn=2026-02-30', 'cursor=garbage']) assert.equal((await get('/purchase-history?' + query, 'owner-token')).status, 400);
  const first = await (await get('/purchase-history?limit=1', 'owner-token')).json();
  assert.equal(first.items[0].order.orderedOn, '2026-07-04');
  assert.equal(first.items[0].origins.order.orderedOn.kind, 'user');
  const second = await (await get('/purchase-history?limit=1&cursor=' + first.nextCursor, 'owner-token')).json();
  assert.equal(second.items[0].line.quantity, null); assert.equal(second.nextCursor, null);
  assert.equal((await get('/purchase-history?productId=product-a&cursor=' + first.nextCursor, 'owner-token')).status, 400);
  const body = { clientMutationId: 'mutation-a', productId: 'product-a', kind: 'state', value: 'spare_available' };
  const post = value => fetch(url + '/user-observations', { method: 'POST', headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
  assert.equal((await post({ ...body, uid: 'other' })).status, 400);
  assert.equal((await post({ ...body, kind: 'correction' })).status, 400);
  assert.equal((await post({ ...body, observedAt: '2026-02-30T00:00:00Z' })).status, 400);
  for (const observedAt of ['2026-09-01T24:00:00Z', '2026-09-01T12:60:00Z', '2026-09-01T12:00:60Z', '2026-09-01T12:00:00+24:00', '2026-09-01T12:00:00+01:60']) {
    assert.equal((await post({ ...body, observedAt })).status, 400);
  }
  assert.equal((await post({ ...body, observedAt: '2026-09-01T23:59:59.999+09:00' })).status, 200);
  assert.equal((await post({ ...body, note: 'x'.repeat(10000) })).status, 413);
  assert.equal((await post(body)).status, 200);
  assert(calls.every(uid => uid === 'owner'));
  const preflight = await fetch(url + '/purchase-history', { method: 'OPTIONS', headers: { Origin: 'https://motoki2601.github.io', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' } });
  assert.equal(preflight.status, 204); assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), 'https://motoki2601.github.io');
  assert.equal((await get('/arbitrary-db-query', 'owner-token')).status, 404);
});

test('reading shelf only returns the latest Git log to its owner', async t => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const token = 'fixture-installation-token';
  let markdown = '架空の読書記録';
  let unauthorizedGitResponse = false;
  let reads = 0;
  const read = createReadingSource({
    appId: '17',
    installationId: '42',
    privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    fetcher: async (url, init) => {
      assert.equal(init.redirect, 'error');
      if (init.method === 'POST') {
        assert.equal(url, 'https://api.github.com/app/installations/42/access_tokens');
        assert.deepEqual(JSON.parse(init.body), { repositories: ['life'], permissions: { contents: 'read' } });
        const [header, claims, signature] = init.headers.Authorization.slice(7).split('.');
        assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).iss, '17');
        assert(verify('RSA-SHA256', Buffer.from(`${header}.${claims}`), publicKey, Buffer.from(signature, 'base64url')));
        return Response.json({ token });
      }
      assert.equal(url, 'https://api.github.com/repos/Motoki2601/life/contents/notes/reading_log.md?ref=main');
      assert.equal(init.headers.Authorization, `Bearer ${token}`);
      reads++;
      if (unauthorizedGitResponse) return Response.json({ message: 'secret upstream details' }, { status: 403 });
      const content = Buffer.from(markdown);
      return Response.json({ type: 'file', encoding: 'base64', size: content.length, content: content.toString('base64') });
    },
  });
  const logs = [];
  const server = createApi({
    application: {},
    allowedOrigins: ['https://motoki2601.github.io'],
    allowedUids: ['owner', 'other-commerce-user'],
    verifyToken: async token => ({ uid: token }),
    readingShelf: { ownerUid: 'owner', read },
    log: entry => logs.push(entry),
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const endpoint = `http://127.0.0.1:${server.address().port}/reading-shelf`;
  const get = (uid, query = '') => fetch(endpoint + query, { headers: uid ? { Authorization: `Bearer ${uid}` } : {} });
  assert.equal((await get()).status, 401);
  assert.equal((await get('other-commerce-user')).status, 403);
  assert.equal((await get('owner', '?path=private.md')).status, 400);
  assert.equal(reads, 0);
  const initial = await get('owner');
  assert.equal(initial.status, 200);
  assert.equal(initial.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await initial.json(), { markdown });
  markdown = 'Gitで更新した架空の読書記録';
  assert.deepEqual(await (await get('owner')).json(), { markdown });
  unauthorizedGitResponse = true;
  const failed = await get('owner');
  assert.equal(failed.status, 503);
  assert.doesNotMatch(await failed.text(), /secret upstream details|fixture-installation-token/);
  assert(logs.every(entry => Object.keys(entry).sort().join(',') === 'code,requestId'));
});
