import test, { after, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { act, deferred, mount, startVite } from './render.mjs';

const vite = await startVite();
after(() => vite.close());
const { default: Updates } = await vite.load('/src/Updates.tsx');

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

async function open(t) {
  const answer = deferred();
  globalThis.fetch = url => { assert.equal(new URL(url).pathname, '/life/updates'); return answer.promise; };
  const view = mount(Updates);
  t.after(view.unmount);
  await view.render({ user: { uid: 'A', getIdToken: async () => 'A' } });
  return { view, answer: (body, status = 200) => act(async () => answer.resolve(new Response(JSON.stringify(body), { status }))) };
}

const update = extra => ({ date: '2026-12-29', area: 'Life', title: '機能A', summary: '概要', usage: '使う', ...extra });

test('updates are grouped by day with the weekday, and a note appears only when there is one', async t => {
  const { view, answer } = await open(t);
  assert(view.text().includes('読み込み中'));
  await answer({ items: [update(), update({ title: '機能B', note: '未確認の点' }), update({ title: '機能C', date: '2026-11-29' })] });
  const sections = [...view.container.querySelectorAll('section')];
  assert.deepEqual(sections.map(s => s.querySelector('h2').textContent), ['2026年12月29日(火)', '2026年11月29日(日)']);
  assert.deepEqual(sections.map(s => [...s.querySelectorAll('h3')].map(h => h.textContent)), [['機能A', '機能B'], ['機能C']]);
  assert.equal(view.text().split('補足').length - 1, 1);
});

test('an empty list and a failure are told apart', async t => {
  const empty = await open(t);
  await empty.answer({ items: [] });
  assert(empty.view.text().includes('アップデートはまだありません'));
  const failure = await open(t);
  await failure.answer({}, 500);
  assert(failure.view.text().includes('取得できませんでした'));
  assert(!failure.view.text().includes('まだありません'));
});

test('sources are linked, a long list starts closed, and an older API without them still works', async t => {
  const { view, answer } = await open(t);
  const sources = count => Array.from({ length: count }, (_, i) => ({ title: `記事${i}`, url: `https://example.com/${i}` }));
  await answer({ items: [update({ title: '少ない', sources: sources(1) }), update({ title: '多い', sources: sources(4) }), update({ title: 'なし', sources: [] }), update({ title: '古いAPI' })] });
  assert.deepEqual([...view.container.querySelectorAll('details')].map(d => [d.open, d.querySelectorAll('a').length]), [[true, 1], [false, 4]]);
  assert.equal(view.container.querySelector('a').href, 'https://example.com/0');
});

test('expense page keeps missing weeks blank and switches between saved reports', async t => {
  const { default: Expenses } = await vite.load('/src/Expenses.tsx');
  const week = { start: '2026-01-18', end: '2026-01-24', total: 1500, previous: 500, categories: { A: 900, B: 600 }, insights: ['a', 'b', 'c'], action: 'try' };
  const weeks = [week, { ...week, start: '2026-01-04', end: '2026-01-10', total: 0, categories: {}, action: 'earlier' }];
  globalThis.fetch = async url => {
    assert.equal(new URL(url).pathname, '/life/expenses');
    return Response.json({ weeks });
  };
  const view = mount(Expenses);
  t.after(view.unmount);
  await view.render({ user: { uid: 'A', getIdToken: async () => 'A' } });
  await act(async () => {});
  assert.match(view.text(), /前の週より1,000円多く使いました。一番多いのはAです。前週 500円/);
  assert.match(view.text(), /60.0%/);
  assert.doesNotMatch(view.text(), /収支/);
  assert.deepEqual([...view.container.querySelectorAll('details')].map(d => [d.open, d.querySelector('h2').textContent]),
    [[false, '費目別の支出'], [false, '週別の支出推移'], [false, '気づきと今週試すこと']]);
  assert.equal(view.container.querySelectorAll('button:disabled').length, 10);
  const plot = view.container.querySelector('[aria-label="週別の支出"]');
  const dates = () => [...plot.querySelectorAll('button:enabled')];
  const [first, last] = dates();
  await act(async () => first.click());
  assert.equal(first.getAttribute('aria-pressed'), 'true');
  assert.equal(dates()[1], last);
  const toggle = [...view.container.querySelectorAll('button')].find(b => b.textContent === '折れ線');
  await act(async () => toggle.click());
  assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  assert.equal(plot.querySelectorAll('svg line').length, 3); // gap: grid only
  await act(async () => last.click());
  assert.match(view.text(), /前の週より1,000円多く使いました。一番多いのはAです。前週 500円/);
  await act(async () => first.click());
  assert.match(view.text(), /earlier/);
  assert.doesNotMatch(view.text(), /NaN|Infinity/);
});

test('expense page puts the balance of the newest month above the week', async t => {
  const { default: Expenses } = await vite.load('/src/Expenses.tsx');
  const week = { start: '2026-01-18', end: '2026-01-24', total: 1500, previous: 500, categories: { A: 900, B: 600 }, insights: ['a', 'b', 'c'], action: 'try' };
  globalThis.fetch = async () => Response.json({ weeks: [week], months: [
    { month: '2026-01', through: '2026-01-24', income: 5000, expense: 4000 }, { month: '2025-12', through: '2025-12-31', income: 1, expense: 1 }] });
  const view = mount(Expenses);
  t.after(view.unmount);
  await view.render({ user: { uid: 'A', getIdToken: async () => 'A' } });
  await act(async () => {});
  const [balance, spent] = view.container.querySelectorAll('section');
  assert.equal(balance.textContent, '1月の収支（24日まで）+1,000円入ったお金の80%を使いました。今のところ黒字です。収入5,000円支出4,000円');
  assert.match(spent.textContent, /この週の支出1,500円/);

  globalThis.fetch = async () => Response.json({ weeks: [], months: [{ month: '2026-01', through: '2026-01-24', income: 5000, expense: 4000 }] });
  await view.render({ user: { uid: 'B', getIdToken: async () => 'B' } });
  await act(async () => {});
  assert.match(view.text(), /1月の収支（24日まで）\+1,000円.*保存済みの週はありません。/);
});

test('the words under the amounts follow fixed rules', async () => {
  const { monthWords, weekWords } = await vite.load('/src/expenseWords.ts');
  const month = (income, expense, through = '2026-02-10') => monthWords({ month: '2026-02', through, income, expense });
  assert.equal(month(1000, 999), '入ったお金の99%を使いました。今のところ黒字です。');
  assert.equal(month(1000, 1200), '入ったお金より多く使っています。今のところ赤字です。');
  assert.equal(month(1000, 1000), '入ったお金と使ったお金が、今のところ同じです。');
  assert.equal(month(0, 500), '収入の記録がまだないので、マイナスに見えています。');
  assert.equal(month(0, 0), '収入も支出も、まだ記録がありません。');
  assert.equal(month(1000, 500, '2026-02-28'), '入ったお金の50%を使いました。黒字でした。');
  assert.equal(month(1000, 1200, '2026-02-28'), '入ったお金より多く使い、赤字でした。');
  const week = (total, previous, categories) => weekWords({ total, previous, categories });
  assert.equal(week(1000, 1500, { A: 400, B: 600 }), '前の週より500円少なく済みました。一番多いのはBです。');
  assert.equal(week(1000, 1000, { 未分類: 560, B: 440 }), '前の週と同じ金額でした。56%は、まだ未分類です。');
  assert.equal(week(0, 1000, {}), 'この週は、支出の記録がありません。');
});

test('expense page shows last month and this month below the weekly trend', async t => {
  t.after(() => mock.timers.reset());
  const { default: Expenses } = await vite.load('/src/Expenses.tsx');
  const week = { start: '2026-01-18', end: '2026-01-24', total: 1500, previous: 500, categories: { A: 900, B: 600 }, insights: ['a', 'b', 'c'], action: 'try' };
  const months = [['2026-02', '2026-02-10', 1000], ['2026-01', '2026-01-31', 4000], ['2025-12', '2025-12-31', 4500]]
    .map(([month, through, expense]) => ({ month, through, income: 5000, expense }));
  months[0].categories = { 食費: 300, '衣服・美容': 700 };
  async function open(now, data) {
    mock.timers.reset();
    mock.timers.enable({ apis: ['Date'], now: Date.parse(`${now}T12:00:00+09:00`) });
    globalThis.fetch = async () => Response.json(data);
    const view = mount(Expenses);
    t.after(view.unmount);
    await view.render({ user: { uid: 'A', getIdToken: async () => 'A' } });
    await act(async () => {});
    const fold = [...view.container.querySelectorAll('details')].find(d => d.querySelector('h2').textContent === '月別の支出推移');
    return { view, fold, folds: [...view.container.querySelectorAll('details')].map(d => d.querySelector('h2').textContent),
      bars: fold ? [...fold.querySelectorAll('[aria-label="月別の支出"] button')] : [], picked: () => fold.querySelector('[aria-live]').textContent };
  }

  const { view, fold, folds, bars, picked } = await open('2026-02-10', { weeks: [week], months });
  assert.deepEqual(folds, ['費目別の支出', '週別の支出推移', '月別の支出推移', '気づきと今週試すこと']);
  assert.equal(fold.open, false);
  assert.match(fold.querySelector('summary').textContent, /1月は前の月より500円少ない/);
  assert.deepEqual(bars.map(b => b.getAttribute('aria-label')), ['2026-01　4,000円', '2026-02　1,000円（10日まで）']);
  const balance = view.container.querySelector('section').textContent;
  assert.equal(picked(), '2026年2月（10日まで）1,000円まだ途中なので、前の月とは比べていません。');
  assert.match(fold.textContent, /2月の費目別の支出費目金額割合衣服・美容700円70.0%食費300円30.0%$/);
  await act(async () => bars[0].click());
  assert.equal(bars[0].getAttribute('aria-pressed'), 'true');
  assert.equal(picked(), '2026年1月4,000円前の月より500円少ない'); // December is not drawn but still compared with.
  assert.match(fold.textContent, /1月の費目別の支出この月の費目別の金額は、まだ保存されていません。$/);
  assert.equal(view.container.querySelector('section').textContent, balance);

  // A new month has its place before its first record, across the year too.
  const newYear = await open('2026-01-01', { weeks: [], months: months.slice(2) });
  assert.deepEqual(newYear.folds, ['月別の支出推移']);
  assert.deepEqual(newYear.bars.map(b => [b.getAttribute('aria-label'), b.disabled]), [['2025-12　4,500円', false], ['2026-01　記録なし', true]]);
  assert.equal(newYear.picked(), '2025年12月4,500円前の月の記録がありません。');
  assert.deepEqual((await open('2026-04-01', { weeks: [week], months })).folds, ['費目別の支出', '週別の支出推移', '気づきと今週試すこと']);
});

test('the line for the monthly trend compares only months that have ended', async () => {
  const { monthHint } = await vite.load('/src/expenseWords.ts');
  const month = (name, through, expense) => ({ month: name, through: `${name}-${through}`, income: 0, expense });
  const hint = (now, before) => monthHint([month('2026-03', '05', 1), month('2026-02', '28', now), month('2026-01', '31', before)], ['2026-02', '2026-03']);
  assert.equal(hint(1500, 1000), '2月は前の月より500円多い');
  assert.equal(hint(1000, 1500), '2月は前の月より500円少ない');
  assert.equal(hint(1000, 1000), '2月は前の月と同じ金額');
  assert.equal(monthHint([month('2026-03', '05', 1), month('2026-02', '28', 1000)], ['2026-02', '2026-03']), '2月は1,000円');
  // Just after the month turned, last month may not be complete yet.
  assert.equal(monthHint([month('2026-02', '27', 900), month('2026-01', '31', 1000)], ['2026-02', '2026-03']), '2月は900円（27日まで）');
});
