# 設計：家計レポートの見せ方

## 方針
- 数字を集める側は、元の家計簿に出ている数字を写すだけにする。収支、割合、差、一言は画面が計算する。同じ数字なら毎回同じ結果になる
- 収支は月で出す。月1回の収入を週で区切ると、ほとんどの週が赤字に見えるため
- 月の合計は `weeks` の中ではなく、`months` として並べて置く。なくても今までどおり読めるので、データ、API、画面のどれを先に反映しても止まらない

## 画面・データ
`finance/weekly.json` の `months`（省略可）。集計の決まりは life の `finance/README.md` に置く。

| # | 項目 | 内容 |
|---|---|---|
| 1 | `month` | `YYYY-MM`。1日から末日まで |
| 2 | `through` | 何日までの合計か（`YYYY-MM-DD`、同じ月の中） |
| 3 | `income` | 収入の合計（円、0以上の整数） |
| 4 | `expense` | 支出の合計（円、0以上の整数） |

- APIは形を確かめ、新しい月から並べて返す。形が違うときは、週の内容も含めてエラーにする（今の週の扱いと同じ）
- 画面は一番新しい月だけを出す。`months` がなければ、週の支出を一番上に大きく出す
- 一言の規則は `src/expenseWords.ts` にまとめる。月が終わっていれば「今のところ」を付けない
- 折りたたみは `details` を使う。グラフは開いたときに、選んだ週の位置まで動かす

## 見本
`specs/006-balance-report/mock.html`（金額は架空）

## 変更するファイル
- `src/Expenses.tsx`、`src/expenseWords.ts`、`src/seen.ts`、`src/Fresh.tsx`、`test/updates.test.mjs`、`test/navigation.test.mjs`
- `server/life-reading.mjs`、`server/test/life-reading.test.mjs`、`server/README.md`

## 確認方法
- R1〜R3：架空のデータのテストと、幅375pxと320pxでの表示と操作
- R4：幅375pxでの表示
- 本番：収入のデータが入ったあと、本人がスマホで見る
