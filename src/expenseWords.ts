export type Week = {
  start: string; end: string; total: number; previous: number;
  categories: Record<string, number>; insights: string[]; action: string;
};
/** One calendar month. `through` is the last day the two sums cover. Months saved earlier have no `categories`. */
export type Month = { month: string; through: string; income: number; expense: number; categories?: Record<string, number> };

export const yen = (n: number) => n.toLocaleString('ja-JP') + '円';
export const ranked = (categories: Record<string, number>) => Object.entries(categories).sort((a, b) => b[1] - a[1]);

export function monthEnded({ month, through }: Month) {
  const [year, number] = month.split('-').map(Number);
  return Number(through.slice(8)) === new Date(Date.UTC(year, number, 0)).getUTCDate();
}

/** What the balance means, chosen by fixed rules from the two sums. */
export function monthWords(month: Month) {
  const { income, expense } = month;
  if (!income) return expense ? '収入の記録がまだないので、マイナスに見えています。' : '収入も支出も、まだ記録がありません。';
  const ended = monthEnded(month);
  if (income === expense) return ended ? '入ったお金を、ちょうど使い切りました。' : '入ったお金と使ったお金が、今のところ同じです。';
  if (income < expense) return ended ? '入ったお金より多く使い、赤字でした。' : '入ったお金より多く使っています。今のところ赤字です。';
  // Rounded down, so that a month with money left never reads as 100%.
  const used = Math.floor(expense * 100 / income);
  return `入ったお金の${used}%を使いました。${ended ? '黒字でした。' : '今のところ黒字です。'}`;
}

/** The month `n` months after `month` (`YYYY-MM`). */
export function addMonths(month: string, n: number) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + n, 1)).toISOString().slice(0, 7);
}

/** How a month compares with the one before it. A month still running always looks smaller, so it is not compared. */
export function monthChange(month: Month, months: Month[]) {
  if (!monthEnded(month)) return 'まだ途中なので、前の月とは比べていません。';
  const before = months.find(m => m.month === addMonths(month.month, -1));
  if (!before || !monthEnded(before)) return '前の月の記録がありません。';
  const delta = month.expense - before.expense;
  return delta ? `前の月より${yen(Math.abs(delta))}${delta < 0 ? '少ない' : '多い'}` : '前の月と同じ金額';
}

/** The closed section tells the change of the newest month that has ended, among the months it draws. */
export function monthHint(months: Month[], names: string[]) {
  const shown = months.filter(m => names.includes(m.month));
  const month = shown.find(monthEnded) ?? shown[0];
  const name = `${Number(month.month.slice(5))}月は`;
  const before = months.find(m => m.month === addMonths(month.month, -1));
  return name + (monthEnded(month) && before && monthEnded(before) ? monthChange(month, months) : yen(month.expense) + (monthEnded(month) ? '' : `（${Number(month.through.slice(8))}日まで）`));
}

export function weekWords(week: Week) {
  if (!week.total) return 'この週は、支出の記録がありません。';
  const delta = week.total - week.previous;
  const change = delta < 0 ? `前の週より${yen(-delta)}少なく済みました。`
    : delta ? `前の週より${yen(delta)}多く使いました。` : '前の週と同じ金額でした。';
  const [name, amount] = ranked(week.categories)[0];
  return change + (name === '未分類' ? `${Math.round(amount * 100 / week.total)}%は、まだ未分類です。` : `一番多いのは${name}です。`);
}
