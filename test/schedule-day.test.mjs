import test, { after, afterEach, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { act, mount, startVite } from './render.mjs';

// User A is signed in, as in the app whenever these parts fetch something.
const vite = await startVite({ './firebase': "export const auth = { currentUser: { uid: 'A' } };" });
after(() => vite.close());
const { default: Schedule } = await vite.load('/src/Schedule.tsx');
const { default: Supplies } = await vite.load('/src/Supplies.tsx');

const realFetch = globalThis.fetch;
const realZone = process.env.TZ;
let visibility = 'visible';
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
const HOUR = 3600000;
const at = text => Date.parse(`${text}+09:00`);
const start = text => mock.timers.enable({ apis: ['Date', 'setTimeout'], now: at(text) });
const pass = ms => act(async () => mock.timers.tick(ms));
const show = state => act(async () => { visibility = state; document.dispatchEvent(new window.Event('visibilitychange')); });

beforeEach(() => { visibility = 'visible'; });
afterEach(() => {
  mock.timers.reset();
  window.localStorage.clear();
  globalThis.fetch = realFetch;
  if (realZone === undefined) delete process.env.TZ; else process.env.TZ = realZone;
});

// Answers like the server does: the calendar with its own clock, supplies with the days left today.
function serve(events = []) {
  const api = { calls: [], down: false, events };
  globalThis.fetch = async url => {
    const path = new URL(url).pathname;
    api.calls.push(path);
    if (api.down) return new Response('', { status: 503 });
    const now = new Date();
    const today = new Date(now.getTime() + 9 * HOUR).toISOString().slice(0, 10);
    return new Response(JSON.stringify(path === '/calendar/events'
      ? { fetchedAt: now.toISOString(), truncated: false, events: api.events }
      : { estimatedOn: '2026-12-28', items: [{ name: '洗剤', date: '2026-12-31', daysLeft: (Date.parse('2026-12-31') - Date.parse(today)) / (24 * HOUR), confidence: 'high' }] }));
  };
  return api;
}

const user = { uid: 'A', getIdToken: async () => 'A' };
async function open(t, Component) {
  const view = mount(Component);
  t.after(view.unmount);
  await view.render({ user });
  // { heading: [[time, title and period], ...] }
  view.days = () => Object.fromEntries([...view.container.querySelectorAll('h3')].map(heading => [heading.textContent,
    [...heading.parentElement.querySelectorAll('li')].map(row => [...row.children].map(cell => cell.textContent))]));
  return view;
}

const allDay = (title, from, until) => ({ title, allDay: true, start: from, end: until });
const timed = (title, from, until) => ({ title, allDay: false, start: `${from}:00+09:00`, end: `${until}:00+09:00` });

for (const zone of ['Asia/Tokyo', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
  test(`${zone}: periods over several days are explicit and one-day events stay short`, async t => {
    process.env.TZ = zone;
    start('2026-12-28T10:00:00');
    serve([
      allDay('旅行', '2026-12-28', '2026-12-31'), allDay('祝日', '2026-12-29', '2026-12-30'),
      timed('夜勤', '2026-12-28T23:00', '2026-12-29T06:00'), timed('会食', '2026-12-28T22:00', '2026-12-29T00:00'),
      timed('会議', '2026-12-29T10:00', '2026-12-29T11:00'), timed('保守', '2026-12-29T22:00', '2026-12-31T00:00'),
      timed('締切', '2026-12-30T00:00', '2026-12-30T00:00'),
    ]);
    const view = await open(t, Schedule);
    const days = view.days();
    assert.deepEqual(Object.keys(days), ['今日', '明日', '12/30(水)']);
    assert.deepEqual(days, {
      今日: [
        ['終日', '旅行12/28(月)〜12/30(水)'],
        ['23:00–', '夜勤12/28(月) 23:00〜12/29(火) 06:00'],
        ['22:00–24:00', '会食'],
      ],
      明日: [['終日', '祝日'], ['10:00–11:00', '会議'], ['22:00–', '保守12/29(火) 22:00〜12/30(水) 24:00']],
      '12/30(水)': [['00:00–00:00', '締切']],
    });
  });

  test(`${zone}: events that began before today are listed under today with their period`, async t => {
    process.env.TZ = zone;
    start('2026-12-29T05:00:00');
    serve([
      allDay('旅行', '2026-12-28', '2026-12-31'), timed('夜勤', '2026-12-28T23:00', '2026-12-29T06:00'),
      timed('合宿', '2026-12-28T09:00', '2026-12-30T12:00'),
    ]);
    const view = await open(t, Schedule);
    assert.deepEqual(view.days(), { 今日: [
      ['終日', '旅行12/28(月)〜12/30(水)'],
      ['–06:00', '夜勤12/28(月) 23:00〜12/29(火) 06:00'],
      ['継続中', '合宿12/28(月) 09:00〜12/30(水) 12:00'],
    ] });
  });

  test(`${zone}: an open page asks once for the new day at midnight in Japan`, async t => {
    process.env.TZ = zone;
    start('2026-12-28T23:58:00');
    const api = serve([allDay('祝日', '2026-12-29', '2026-12-30')]);
    const schedule = await open(t, Schedule), supplies = await open(t, Supplies);
    assert.deepEqual(Object.keys(schedule.days()), ['明日']);
    assert(supplies.text().includes('あと3日'));
    await pass(119999);
    assert.equal(api.calls.length, 2);
    await pass(1);
    assert.deepEqual(api.calls.slice(2).sort(), ['/calendar/events', '/life/supplies']);
    assert.deepEqual(Object.keys(schedule.days()), ['今日']);
    assert(supplies.text().includes('あと2日'));
    await show('visible');
    await pass(HOUR);
    assert.equal(api.calls.length, 4);
  });
}

test('returning on the same day asks again after five minutes, and at once after a failure', async t => {
  start('2026-12-28T10:00:00');
  const api = serve();
  const view = await open(t, Schedule);
  const leave = async ms => { await show('hidden'); await pass(ms); await show('visible'); };
  await leave(HOUR / 12 - 1);
  assert.equal(api.calls.length, 1);
  api.events = [timed('追加した予定', '2026-12-28T18:00', '2026-12-28T19:00')];
  await leave(1);
  assert.equal(api.calls.length, 2);
  assert(view.text().includes('追加した予定'));
  api.down = true;
  await leave(3 * HOUR);
  assert(view.text().includes('追加した予定') && view.text().includes('前回の内容を表示しています'));
  api.down = false;
  await leave(1);
  assert.equal(api.calls.length, 4);
  assert(!view.text().includes('前回の内容を表示しています'));
});

test('data of an earlier visit does not call days free that it does not cover', async t => {
  start('2026-12-28T10:00:00');
  serve([allDay('長旅', '2026-12-28', '2027-01-06')]);
  const first = await open(t, Schedule);
  await first.unmount();
  const trip = window.localStorage.getItem('portal-today:1');
  const none = JSON.stringify({ uid: 'A', results: { '/calendar/events': { fetchedAt: '2026-12-28T01:00:00Z', truncated: false, events: [] } } });
  for (const [now, events, expected] of [
    ['2027-01-03T10:00:00', none, '今日の予定はありません。'], ['2027-01-04T10:00:00', none, 'まだ分かりません'], ['2027-01-04T10:00:00', null, 'まだ分かりません'],
  ]) {
    mock.timers.setTime(at(now));
    window.localStorage.setItem('portal-today:1', events ?? trip);
    const view = mount(Schedule);
    await view.render({ user: null });
    assert(view.text().includes(expected), `${now} ${view.text()}`);
    assert(!view.text().includes('1週間の予定はありません'));
    if (!events) assert(view.text().includes('長旅'));
    await view.unmount();
  }
});

test('a hidden page waits, and returning on the next day asks exactly once', async t => {
  start('2026-12-28T22:00:00');
  const api = serve();
  const view = await open(t, Supplies);
  await show('hidden');
  await pass(10 * HOUR);
  assert.equal(api.calls.length, 1);
  await show('visible');
  await show('visible');
  assert.equal(api.calls.length, 2);
  assert(view.text().includes('あと2日'));
});

test('a computer that slept through midnight with the page visible notices within a minute', async t => {
  start('2026-12-28T22:00:00');
  const api = serve();
  await open(t, Schedule);
  mock.timers.setTime(at('2026-12-29T08:00:00')); // The clock moved on while timers were stopped.
  await pass(60000);
  assert.equal(api.calls.length, 2);
});

test('when the new day cannot be fetched, the last data is shown for the new day and marked as such', async t => {
  start('2026-12-28T23:59:00');
  const api = serve([timed('会議', '2026-12-28T10:00', '2026-12-28T11:00')]);
  const schedule = await open(t, Schedule), supplies = await open(t, Supplies);
  assert(schedule.text().includes('会議'));
  api.down = true;
  await pass(60000);
  for (const view of [schedule, supplies]) assert(view.text().includes('前回の内容を表示しています'));
  assert(!schedule.text().includes('会議'));
  assert(schedule.text().includes('12/28(月) 23:59 取得'));
  assert(supplies.text().includes('あと2日'));
});

test('supplies of an earlier visit do not say that nothing is due now', async t => {
  start('2026-12-28T10:00:00');
  const api = serve();
  window.localStorage.setItem('portal-today:1', JSON.stringify({ uid: 'A', results: { '/life/supplies': { estimatedOn: '2026-12-10', items: [] } } }));
  const view = mount(Supplies);
  t.after(view.unmount);
  await view.render({ user: null });
  assert(view.text().includes('前回の取得時は、2週間以内の予測はありませんでした。'));
  api.down = true;
  await view.render({ user });
  assert(view.text().includes('前回の取得時は') && view.text().includes('前回の内容を表示しています'));
  globalThis.fetch = async () => Response.json({ estimatedOn: '2026-12-28', items: [] });
  await show('hidden');
  await show('visible');
  assert(view.text().includes('2週間以内の予測はありません。') && !view.text().includes('前回'));
});
