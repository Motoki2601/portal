# 設計：欲しいものをふわっとした状態から決めていく

## 方針
項目は増やすだけにして、今ある項目は変えない。足す項目はすべて省けるので、今のデータはそのまま読める。テーマは別の種類にせず、候補を持つ項目として扱う。

順番は portal、life の順にする。今の形式チェックは知らない項目があるとリスト全体を失敗にするため、portal の反映を確かめてから life のチェックと説明を直す。データの書き換えは要らない。

## 画面・データ
`lists/wishlist.json` の1件に、次の項目を足せる。料理のリストは変えない。

| # | 項目 | 値 | 省いたとき |
|---|---|---|---|
| 1 | `status` | `interested`（気になる）、`comparing`（比較中）、`decided`（買うと決めた）、`bought`（買った）、`dropped`（やめた） | `purchased` が `true` なら買った、`false` なら気になる |
| 2 | `why` | 欲しい理由 | 出さない |
| 3 | `next` | 次にすること | 出さない |
| 4 | `candidates` | 候補の配列。`name`、`url`、`price`、`checkedOn`（確認日、`YYYY-MM-DD`） | 出さない |

- `status` を書くときは、`purchased` が「`status` が `bought` かどうか」と一致しないと形式エラーにする。2つが食い違ったまま表示されないようにするため
- 候補の `url` はなければ空文字、`price` は不明なら0
- 買った・やめたは最初は出さず、「『買った・やめた』を表示」で出す。合計と値段未定の件数には数えない
- R1（テーマの登録と候補の提案）は画面ではなく会話の動きなので、life の `lists/README.md` に手順を書く

## 見本（見た目があるもの）
[mock.html](mock.html)

## 変更するファイル
- portal：`server/life-reading.mjs`、`src/types.ts`、`src/WishlistPage.tsx`、`src/components/ItemCard.tsx`、`src/components/CollectionCard.tsx`、`test/`、`server/test/`、`README.md`、`server/README.md`
- life：`.claude/skills/sync-docs/check_records.py` とそのテスト、`lists/README.md`

## 確認方法
R2〜R4は架空のデータで `test/lists.test.mjs` と `server/test/life-reading.test.mjs` で確かめる。横幅はスマホの幅で画面を撮る。R1は実際の会話で1件通して確かめる。
