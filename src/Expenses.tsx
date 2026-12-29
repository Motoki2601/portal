import { useState } from 'react';
import type { User } from 'firebase/auth';
import PageHeading from './components/PageHeading';
import { useApi } from './useApi';

type Week = {
  start: string; end: string; total: number; previous: number;
  categories: Record<string, number>; insights: string[]; action: string;
};
const yen = (n: number) => n.toLocaleString('ja-JP') + '円';
const range = (w: Week) => w.start.replaceAll('-', '/') + '（日）〜' + w.end.replaceAll('-', '/') + '（土）';
const color = (i: number) => 'hsl(' + (170 + i * 137.5) % 360 + ' 48% 42%)';

function History({ weeks }: { weeks: Week[] }) {
  const [selected, select] = useState('');
  const week = weeks.find(w => w.start === selected) ?? weeks[0];
  const delta = week.total - week.previous;
  const rows = Object.entries(week.categories).sort((a, b) => b[1] - a[1]);
  const stops = rows.map(([, amount], i) => {
    const before = rows.slice(0, i).reduce((sum, [, n]) => sum + n, 0);
    return color(i) + ' ' + before * 100 / week.total + '% ' + (before + amount) * 100 / week.total + '%';
  });
  const start = Date.parse(week.start);
  const bars = Array.from({ length: 12 }, (_, i) => {
    const date = new Date(start - (11 - i) * 604800000).toISOString().slice(0, 10);
    return { date, value: weeks.find(w => w.start === date)?.total };
  });
  const max = Math.max(1, ...bars.map(b => b.value ?? 0));
  return <>
    <select className="panel w-full p-3 font-bold" aria-label="対象週" value={week.start} onChange={e => select(e.target.value)}>
      {weeks.map(w => <option key={w.start} value={w.start}>{range(w)}</option>)}
    </select>
    <section className="panel p-5">
      <h2 className="font-bold">支出合計</h2>
      <p className="my-1 text-3xl font-bold tabular-nums">{yen(week.total)}</p>
      <p className="text-sm text-muted">前週 {yen(week.previous)} から {delta ? yen(Math.abs(delta)) + (delta > 0 ? '増' : '減') : '変化なし'}</p>
      <h2 className="mt-7 font-bold">12週間の推移</h2>
      <div className="mt-3 flex gap-1">
        {bars.map(({ date, value }) => <button key={date} disabled={value === undefined} onClick={() => select(date)}
          title={date + '　' + (value === undefined ? '記録なし' : yen(value))}
          aria-label={date + '　' + (value === undefined ? '記録なし' : yen(value))}
          className="flex h-28 min-w-0 flex-1 flex-col justify-end gap-1 text-[10px] tabular-nums">
          {value === undefined ? <span>–</span> : <span className={'w-full rounded-t ' + (date === week.start ? 'bg-accent' : 'bg-teal-600/50')} style={{ height: Math.max(1, value / max * 84) }} />}
          <span>{Number(date.slice(5,7))}/{Number(date.slice(8))}</span>
        </button>)}
      </div>
      <p className="mt-2 text-xs text-muted">棒を選ぶとその週を表示します。– は記録なし。</p>
    </section>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className="panel p-5">
        <h2 className="font-bold">費目別の支出</h2>
        {week.total > 0 && <div aria-hidden="true" className="mx-auto my-5 size-36 rounded-full"
          style={{ background: 'conic-gradient(' + stops.join(',') + ')', maskImage: 'radial-gradient(transparent 46%, black 47%)' }} />}
        <table className="mt-3 w-full text-right text-sm tabular-nums">
          <thead><tr><th className="text-left">費目</th><th>金額</th><th>割合</th></tr></thead>
          <tbody>{rows.map(([name, amount], i) => <tr key={name} className="border-b border-current/10">
            <td className="py-2 text-left"><span className="mr-2 inline-block size-2 rounded-full" style={{ background: color(i) }} />{name}</td>
            <td>{yen(amount)}</td><td>{week.total ? (100 * amount / week.total).toFixed(1) + '%' : '–'}</td>
          </tr>)}</tbody>
        </table>
      </section>
      <section className="panel space-y-4 p-5">
        <h2 className="font-bold">気づき</h2>
        <ol className="list-decimal space-y-3 pl-5">{week.insights.map((line, i) => <li key={i}>{line}</li>)}</ol>
        <div className="rounded-xl bg-teal-600/10 p-4"><h2 className="mb-1 font-bold">今週試すこと</h2>{week.action}</div>
      </section>
    </div>
  </>;
}

export default function Expenses({ user }: { user: User }) {
  const { data, failed } = useApi<{ weeks: Week[] }>(user, '/life/expenses');
  return <div className="space-y-4 pb-8">
    <PageHeading title="家計レポート" detail="マネーフォワード ME・日曜から土曜までの支出" />
    {failed ? <p role="alert">家計レポートを取得できませんでした。時間をおいて開き直してください。</p>
      : !data ? <p role="status">読み込み中…</p>
      : data.weeks.length ? <History weeks={data.weeks} /> : <p>保存済みの週はありません。</p>}
  </div>;
}
