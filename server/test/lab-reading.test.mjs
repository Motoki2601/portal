import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApi } from '../http.mjs';
import { createLabReader, createLifeAlcoholReader, parseRecord } from '../lab-reading.mjs';

const record = '# 架空の一本\n\n- 種類：ジン\n- 味：\n- また飲みたい：◎\n';
const fakeGit = async (command, args) => {
  if (args.includes('ls-tree')) return { stdout: 'alcohols/records/README.md\nalcohols/records/2000-001.md\nalcohols/records/photos/2000-001.jpg\n' };
  if (args.at(-1).endsWith('.jpg')) return { stdout: Buffer.from([0xff, 0xd8]) };
  return { stdout: record };
};

test('a record keeps known fields and needs a name', () => {
  assert.deepEqual([parseRecord('2000-001', record).type, parseRecord('2000-001', record).again, parseRecord('2000-001', record).taste], ['ジン', '◎', '']);
  assert.throws(() => parseRecord('2000-001', '- 種類：ジン'));
});

test('sections are read apart from the fields, and only https sources pass', () => {
  const parsed = parseRecord('2000-001', `${record}- ひとこと説明：架空の説明\n\n## 言葉の意味\n- 味：架空の意味\n\n## ネットの情報\n- 架空の情報\n- 参考：[良い](https://example.com/a)、[だめ](http://example.com/b)、[だめ](javascript:alert)\n\n[一覧に戻る](README.md)\n`);
  assert.equal(parsed.summary, '架空の説明');
  assert.equal(parsed.taste, '');
  assert.deepEqual(parsed.words, [{ term: '味', meaning: '架空の意味' }]);
  assert.deepEqual(parsed.notes, ['架空の情報']);
  assert.deepEqual(parsed.sources, [{ title: '良い', url: 'https://example.com/a' }]);
});

test('a drink not yet tasted carries its status', () => {
  assert.equal(parseRecord('2000-001', record).status, '');
  assert.equal(parseRecord('2000-001', `${record}- 状態：飲みたい\n`).status, '飲みたい');
});

test('each route reads its own repository', async t => {
  const cloned = [];
  const reader = create => create('fixture', async (command, args) => {
    if (args[0] === 'clone') cloned.push(args.at(-2));
    return fakeGit(command, args);
  });
  const server = createApi({ application: {}, allowedUids: ['owner'], allowedOrigins: ['https://portal.example'], verifyToken: async token => ({ uid: token }), labReader: reader(createLabReader), alcoholReader: reader(createLifeAlcoholReader) });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  for (const name of ['life', 'lab']) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/${name}/alcohols`, { headers: { Authorization: 'Bearer owner' } });
    assert.equal(response.status, 200);
  }
  assert.deepEqual(cloned, ['git@github.com:Motoki2601/Personal-OS-Life.git', 'git@github.com:Motoki2601/lab.git']);
});

for (const [name, create, option] of [['lab', createLabReader, 'labReader'], ['life', createLifeAlcoholReader, 'alcoholReader']]) test(`${name} records and photos require the allowed user`, async t => {
  assert.equal(create(''), null);
  const server = createApi({ application: {}, allowedUids: ['owner'], allowedOrigins: ['https://portal.example'], verifyToken: async token => ({ uid: token }), [option]: create('fixture', fakeGit) });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}/${name}/alcohols`;
  const get = (suffix, token) => fetch(base + suffix, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  for (const suffix of ['', '/2000-001/photo']) {
    assert.equal((await get(suffix, null)).status, 401);
    assert.equal((await get(suffix, 'other')).status, 403);
  }
  const list = await (await get('', 'owner')).json();
  assert.deepEqual(list.items.map(item => [item.number, item.name, item.hasPhoto]), [[1, '架空の一本', true]]);
  const photo = await get('/2000-001/photo', 'owner');
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(new Uint8Array(await photo.arrayBuffer()), new Uint8Array([0xff, 0xd8]));
  assert.equal((await get('/2000-002/photo', 'owner')).status, 404);
});

test('many records are read a few at a time, and an unreadable photo does not hide the list', async () => {
  const ids = Array.from({ length: 30 }, (_, i) => `2000-${String(i + 1).padStart(3, '0')}`);
  let running = 0, most = 0;
  const reader = createLabReader('fixture', async (command, args) => {
    most = Math.max(most, ++running);
    await new Promise(resolve => setImmediate(resolve));
    running--;
    if (args.includes('ls-tree')) return { stdout: ids.flatMap(id => [`alcohols/records/${id}.md`, `alcohols/records/photos/${id}.jpg`]).join('\n') };
    if (args.at(-1).endsWith('2000-002.jpg')) throw Error('maxBuffer length exceeded');
    return { stdout: args.at(-1).endsWith('.jpg') ? Buffer.from([0xff, 0xd8]) : record };
  });
  const { items } = await reader.list();
  assert.deepEqual(items.map(item => item.id), ids);
  assert(items.every(item => item.hasPhoto));
  assert(most <= 4);
  assert.equal(await reader.photo('2000-002'), null);
  assert.equal((await reader.photo('2000-003')).length, 2);
});
