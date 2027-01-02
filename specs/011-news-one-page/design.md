# 設計：ニュースを1画面に並べる

## 方針
- APIは変えない。画面が `GET /news` の日付ごとに `GET /news/{日付}` を読み、1つのページに組み立てる。1日だけ失敗しても、ほかの日を出せる。
- 読んだHTMLからは記事だけを使い、見た目は portal の `src/newsPage.ts` で1つに決める。取り除くのは「Claudeニュース」の見出し、「今日の一番：」の1行（同じ見出しが記事に出る）、発表日の見出しの3つだけ。想定と違う形でも、ほかの内容は隠さない。
- 組み立てたページは、今と同じくスクリプトを動かさない iframe に出す。「詳細」はスクリプトの要らない `<details>` で開く。
- iframe は中身が変わると先頭に戻るので、全部の日の返事がそろってから出す。中身が同じなら更新しても位置は動かない。
- 色はほかの画面と同じ明るい配色にそろえる。今までは、端末が暗い配色のときにニュースだけ暗くなっていた。

## 画面・データ
- 公開日の見出しは CSS の `position: sticky` で上に残す
- 大きい出来事の記事は、先頭の1行をやめ、「今日の一番」の印と色の枠だけで示す
- 一番新しい日を読めたときだけ、ニュースを見たことにする
- life のまとめの型：記事を `<main>` に新しい順で並べる。詳細は次の形で「使い方」の下に置く。分からない項目は書かず、1つもなければ `<details>` ごと書かない

```html
<details><summary>詳細</summary><dl><dt>変わったこと</dt><dd>…</dd><dt>使える人と条件</dt><dd>…</dd><dt>注意点</dt><dd>…</dd></dl></details>
```

## 見本
`specs/011-news-one-page/mock.html`（内容は架空）

## 反映の順番
portal を先に出し、そのあと life の指示文を変える。portal は前の形のまとめも同じ見え方にするので、間に公開があっても崩れない。

## 変更するファイル
- portal：`src/News.tsx`、`src/newsPage.ts`、`test/news.test.mjs`、`screens/`、`README.md`、`specs/001-claude-code-news/`、`specs/009-news-from-life/`
- life：`news/INSTRUCTIONS.md`

## 確認方法
- R1〜R4：`test/news.test.mjs` と `npm run screens`（架空の50件、幅375と320）
- R2とR3の最後の項目：life の指示文を変えたあと、最初に公開されたまとめを参照元と比べる
