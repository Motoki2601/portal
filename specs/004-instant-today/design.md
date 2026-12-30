# 設計：「今日」をすぐ出す

## 方針
- `/calendar/events` と `/life/supplies` の最後の応答を、`localStorage` の1つの項目にログインした人のIDと一緒に残す（`src/savedToday.ts`）
- ログインの確認にも通信が要る。前回の内容が残っている（＝ログアウトしていない）ときだけ、確認を待たずに「今日」を出す。確認の結果ログインしていなければ、消してログイン画面を出す
- 前回の取得は、取得した日から7日分しか持たない。それより後に開いたときは「予定はありません」と出さず、まだ分からないと出す。消耗品も取得した日から2週間分なので、予測がなかったときは「前回の取得時は」と付ける
- 暗号化はしない。同じアドレス（`motoki2601.github.io`）の別のページからは読める。ログイン情報も同じブラウザにある
- サーバーを常に起動しておく案は、費用がかかり、lifeの取得待ちも残るため選ばなかった

## 変更するファイル
- `src/savedToday.ts`、`src/useApi.ts`、`src/App.tsx`、`src/Portal.tsx`、`src/Schedule.tsx`、`src/Supplies.tsx`、`src/Fresh.tsx`

## 確認方法
- 自動テスト（`test/saved-today.test.mjs`、`test/schedule-day.test.mjs`）と、APIを遅らせたスマホ幅のブラウザ。R1の1秒は本人のスマホで確かめる
