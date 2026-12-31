export type Week = {
  start: string; end: string; total: number; previous: number;
  categories: Record<string, number>; insights: string[]; action: string;
};
/** One calendar month. `through` is the last day the two sums cover. */
export type Month = { month: string; through: string; income: number; expense: number };

export const yen = (n: number) => n.toLocaleString('ja-JP') + '円';
export const ranked = (week: Week) => Object.entries(week.categories).sort((a, b) => b[1] - a[1]);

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

export function weekWords(week: Week) {
  if (!week.total) return 'この週は、支出の記録がありません。';
  const delta = week.total - week.previous;
  const change = delta < 0 ? `前の週より${yen(-delta)}少なく済みました。`
    : delta ? `前の週より${yen(delta)}多く使いました。` : '前の週と同じ金額でした。';
  const [name, amount] = ranked(week)[0];
  return change + (name === '未分類' ? `${Math.round(amount * 100 / week.total)}%は、まだ未分類です。` : `一番多いのは${name}です。`);
}
