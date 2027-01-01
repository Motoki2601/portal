# 設計：解説

## 方針
解説の正本は非公開の life に置き、今ある読み取り用のAPIで読む。Claudeが会話の中で life に追加でき、新しいクラウドの設定も鍵も要らないため。

## データ（life）
- `explainers/index.json`：`[{ "id": "ai-agent", "title": "題名", "date": "YYYY-MM-DD" }]`。`id` は半角の小文字、数字、ハイフンで80文字まで
- `explainers/<id>.html`：1件1ファイル。修正は同じファイルを書き換えるので、一覧に重複しない

### ページの決まり
- `<!doctype html>` で始める1ファイルにし、スタイル、スクリプト、絵をすべて中に書く。外の書体や画像は読めない
- 色はポータル（`src/index.css`）と同じベージュ、白、青にそろえ、明るい表示だけにする
- 外へのリンクには `target="_blank" rel="noreferrer"` を付ける
- 予定、支出、認証情報などは書かない（下の「残る弱点」のため）

## API
- `GET /life/explainers`：一覧（新しい順）
- `GET /life/explainers/{id}`：`{ html }`。一覧にない `id` は404
- 認証、5分間の再利用、取得の失敗の扱いは、life を読むほかのAPIと同じ

## 画面
- メニューは `src/menu.ts`。`specs/002-navigation-and-new/` も直した
- 「読む」の「解説」（`src/Explainers.tsx`）に一覧を出し、選ぶと枠いっぱいに中身を出す
- 開いた解説は履歴に1件積む。「一覧」、スマホの「戻る」、「解説」のタブのどれでも一覧に戻る。開いたまま隣のタブへ移るときは、この1件を取り除く

## 動く図の安全
- iframe に `sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"` を付ける。`allow-same-origin` を付けないので、ポータルの画面、ログイン情報、保存内容を読めない
- ページの先頭に Content-Security-Policy を足し、外からの読み込みと外への送信を止める（`src/explainerPage.ts`）
- **残る弱点**：ページが自分の枠を別のサイトへ移動させることは止められない。その移動先のURLに、解説自身の中身を付けて送ることはできる。ポータルの情報は読めないので送れない

## 見本
[mock.html](mock.html)（内容は架空）

## 公開の順番
1. life に `explainers/` と最初の解説を入れる
2. ポータルのPRをマージする。画面がAPIより数分早く出た場合、その間だけ「解説」は取得できないと表示される。ほかの画面には影響しない

## 確認方法
- R1、R2、R4、R6：テストと、架空のデータを返すブラウザでの操作
- R3：本番で1件追加し、修正する
- R5：幅390pxと320pxで開く
