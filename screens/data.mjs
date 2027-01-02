// Fictional answers of the API, one per path. This repository is public: never copy real records here.
// Long words and large amounts are on purpose, because they are what breaks a narrow screen.
import { readFile } from 'node:fs/promises';

/** The browser's clock stands still at this moment. */
export const NOW = '2030-02-13T10:00:00+09:00';

const LONG = 'とても長い名前の架空の商品スペシャルエディションSuperLongProductName2030WithoutAnySpaces';
const page = body => `<!doctype html><html lang="ja"><meta charset="utf-8"><body style="font-family:sans-serif;margin:16px">${body}</body></html>`;

// Its button works, and it tries what an explainer must not be able to do. A success stays on the screen.
const explainer = page(`<h1>架空の解説</h1><button onclick="this.textContent = '動いた'">次へ</button><p id="leaks">確認中</p><script>(async () => {
  const leaks = [];
  const attempts = { 保存内容: () => localStorage.length, Cookie: () => document.cookie, 親の画面: () => parent.document.title, 通信: () => fetch('https://example.com/') };
  for (const [name, attempt] of Object.entries(attempts)) try { await attempt(); leaks.push(name); } catch { /* Refused, as it should be. */ }
  document.querySelector('#leaks').textContent = leaks.join('、') || 'なし';
})();</script>`);

const week = (start, end, total, previous) => ({
  start, end, total, previous, categories: { 食費: total * 0.6, '衣服・美容': total * 0.3, 未分類: total * 0.1 },
  insights: ['架空の気づきその1。', '架空の気づきその2。', '架空の気づきその3。'], action: '架空の、今週試すこと。',
});
const month = (name, through, income, expense) => ({
  month: name, through: `${name}-${through}`, income, expense, categories: { 食費: expense * 0.7, 日用品: expense * 0.3 },
});
const wish = (id, extra) => ({
  id, name: `架空の品${id}`, price: 12800, url: 'https://example.com/item', tags: ['家電'], rank: 3, memo: '', purchased: false,
  createdAt: '2030-01-01T00:00:00Z', updatedAt: '2030-01-01T00:00:00Z', ...extra,
});
const recipe = (id, extra) => ({
  id, name: `架空の料理${id}`, url: 'https://example.com/recipe', tags: ['和食'], rank: 4, ingredients: '材料A、材料B', memo: '', cooked: false,
  createdAt: '2030-01-01T00:00:00Z', updatedAt: '2030-01-01T00:00:00Z', ...extra,
});
const drink = (id, extra) => ({
  id, number: Number(id), name: `架空のお酒${id}`, label: 'Example Label', type: 'ワイン（赤）', origin: '架空の国', ingredient: '架空の品種', abv: '13%',
  taste: '軽い', impression: '架空の感想。', again: '◎', date: '2030-01-10', shop: '架空の店', price: '1,500円', hasPhoto: false, ...extra,
});

// 50 articles, about what two busy weeks bring. The oldest day has the form used before 2027-01-02.
const NEWS_DATES = ['2030-02-13', '2030-02-12', '2030-02-11', '2030-02-08', '2030-02-07'];
const newsArticle = (number, top, detail) => `<article${top ? ' class="top"><span class="tag">今日の一番</span>' : '>'}<h2>${number % 7 === 3 ? LONG : `架空のニュース${number}`}</h2>
<p>回答が速くなり、長い作業を続けやすくなったという、架空の要約です。</p><p class="use"><b>使い方：</b>架空の使い方です。<code>example --very-long-option=${'x'.repeat(40)}</code></p>
${detail ? '<details><summary>詳細</summary><dl><dt>変わったこと</dt><dd>架空の、くわしい内容です。</dd><dt>使える人と条件</dt><dd>架空の有料プラン。版 9.9.1 以降。</dd><dt>注意点</dt><dd>架空の注意点です。</dd></dl></details>' : ''}
<p class="sub">参照元：<a href="https://example.com/news/${number}" target="_blank" rel="noopener noreferrer">https://example.com/news/a-very-long-path-for-a-narrow-screen/${number}</a></p></article>`;
const newsPage = day => {
  const old = day === NEWS_DATES.length - 1;
  const articles = Array.from({ length: 10 }, (_, index) => newsArticle(day * 10 + index + 1, index === 0, !old && index !== 2)).join('');
  return page(`<main><h1>Claudeニュース</h1>${old ? `<p class="sub">今日の一番：架空</p><section><h3>2/1（金）発表</h3>${articles}</section>` : articles}</main>`);
};

export const ANSWERS = {
  '/health': { ok: true },
  '/calendar/events': {
    fetchedAt: NOW, truncated: false, events: [
      { title: '架空の打ち合わせ', allDay: false, start: '2030-02-13T13:00:00+09:00', end: '2030-02-13T14:00:00+09:00' },
      { title: `${LONG}の発売日`, allDay: true, start: '2030-02-14', end: '2030-02-15' },
      { title: '架空の旅行', allDay: true, start: '2030-02-16', end: '2030-02-18' },
    ],
  },
  '/life/supplies': {
    estimatedOn: '2030-02-13', items: [
      { name: '架空の洗剤', date: '2030-02-14', daysLeft: 1, confidence: 'high' },
      { name: LONG, date: '2030-02-20', daysLeft: 7, confidence: 'medium' },
    ],
  },
  '/news': { dates: NEWS_DATES },
  ...Object.fromEntries(NEWS_DATES.map((date, day) => [`/news/${date}`, { html: newsPage(day) }])),
  '/life/updates': {
    items: [
      { date: '2030-02-12', area: 'ポータル', title: LONG, summary: '架空の概要です。', usage: '画面を開くだけで使えます。', note: '架空の補足です。', sources: [{ title: '架空の記事', url: 'https://example.com/a' }] },
      { date: '2030-02-10', area: 'Life', title: '架空の機能', summary: '架空の概要です。', usage: '会話で伝えます。' },
    ],
  },
  '/life/expenses': {
    weeks: [week('2030-02-03', '2030-02-09', 1234560, 1000000), week('2030-01-27', '2030-02-02', 1000000, 0), week('2029-12-30', '2030-01-05', 50000, 0)],
    months: [month('2030-02', '12', 3000000, 2234560), month('2030-01', '31', 3000000, 3100000), month('2029-11', '30', 3000000, 900000)],
  },
  '/life/insights': { html: page('<style>body{margin:0!important;background:#fff}article{border:1px solid #ccc;border-radius:12px;padding:16px}</style><article><h2>2/12（火）の振り返り</h2><p>架空の振り返りです。</p></article>') },
  '/life/explainers': { items: [{ id: 'sample', title: '架空の解説', date: '2030-02-12' }, { id: 'long', title: LONG, date: '2029-01-10' }] },
  '/life/explainers/sample': { html: explainer },
  '/life/wishlist': {
    items: [
      wish('1', {
        name: LONG, price: 1234567, rank: 5, tags: ['家電', '架空のとても長いタグ', 'キッチン', '収納'], status: 'comparing', memo: '架空のメモ。', why: '架空の理由。', next: '架空の次の手順。',
        candidates: [{ name: LONG, url: 'https://example.com/c', price: 1234567, checkedOn: '2030-02-01' }, { name: '架空の候補', url: '', price: 0, checkedOn: '2030-02-01' }],
      }),
      wish('2', { price: 0 }),
    ],
  },
  '/life/recipes': { items: [recipe('1', { name: LONG, memo: '架空のメモ。' }), recipe('2')] },
  '/life/alcohols': {
    items: [
      drink('1', {
        name: LONG, hasPhoto: true, summary: '架空の、ひとことの説明。', words: [{ term: '架空の用語', meaning: '架空の意味' }],
        notes: ['架空の情報。'], sources: [{ title: LONG, url: 'https://example.com/s' }],
      }),
      drink('2'), drink('3', { status: '飲みたい', again: '' }),
    ],
  },
  '/life/alcohols/1/photo': await readFile(new URL('../public/icon-192.png', import.meta.url)),
  '/life/reading': {
    content: [
      '| 書名 | 著者等 | 状態 | メモ |', '|---|---|---|---|',
      `| [${LONG}](https://example.com/book) | 架空 太郎（著）、架空 花子（訳） | 読み終わった | 架空のメモ。 |`,
      '| 架空の本 | 架空 次郎 | 読みたい |  |',
    ].join('\n'),
  },
};
