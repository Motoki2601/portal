import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import PageHeading from './components/PageHeading';
import { latestExpenses, useMarkSeen } from './seen';
import { useApi } from './useApi';
import StaleNotice from './components/StaleNotice';

type Week = {
  start: string; end: string; total: number; previous: number;
  categories: Record<string, number>; insights: string[]; action: string;
};
const yen = (n: number) => n.toLocaleString('ja-JP') + '円';
const range = (w: Week) => w.start.replaceAll('-', '/') + '（日）〜' + w.end.replaceAll('-', '/') + '（土）';
const color = (i: number) => 'hsl(' + (170 + i * 137.5) % 360 + ' 48% 42%)';

const DAY = 86400000;
const WEEK = 7 * DAY;

function Trend({ weeks, week, select }: { weeks: Week[]; week: Week; select: (date: string) => void }) {
  const [line, setLine] = useState(false);
  const pane = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLButtonElement>(null);
  const latest = Date.parse(weeks[0].start);
  const count = Math.max(12, 1 + (latest - Date.parse(weeks[weeks.length - 1].start)) / WEEK);
  const totals = new Map(weeks.map(w => [w.start, w.total]));
  const max = Math.max(...totals.values());
  const points = Array.from({ length: count }, (_, i) => {
    const date = new Date(latest - (count - 1 - i) * WEEK).toISOString().slice(0, 10);
    const value = totals.get(date);
    return { date, value, height: 128 * (value ?? 0) / (max || 1) };
  });

  // Keep the time axis fixed. Only reveal a selection if it is outside the viewport.
  useLayoutEffect(() => {
    const box = pane.current;
    const item = active.current;
    if (!box || !item) return;
    const left = item.offsetLeft;
    const right = left + item.offsetWidth;
    if (left < box.scrollLeft) box.scrollLeft = left;
    else if (right > box.scrollLeft + box.clientWidth) box.scrollLeft = right - box.clientWidth;
  }, [week.start, count]);

  function pan(direction: number) {
    const box = pane.current;
    if (box) box.scrollBy({ left: direction * Math.max(56, box.clientWidth - 56), behavior: 'smooth' });
  }

  return <div className="mt-6 border-t border-line pt-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-bold">週別の支出推移</h2>
      <div className="flex rounded-xl bg-subtle p-1" role="group" aria-label="グラフの種類">
        {['棒', '折れ線'].map((label, i) => <button key={label} type="button" aria-pressed={line === Boolean(i)}
          onClick={() => setLine(Boolean(i))}
          className="min-h-11 min-w-14 rounded-lg px-3 text-sm font-bold text-muted aria-pressed:bg-white aria-pressed:text-accent aria-pressed:shadow-sm">{label}</button>)}
      </div>
    </div>
    <div className="mt-3 flex items-center justify-between text-sm text-muted">
      <button type="button" className="icon-btn" aria-label="過去の週へスクロール" onClick={() => pan(-1)}><ChevronLeft /></button>
      <span>最大 {yen(max)}</span>
      <button type="button" className="icon-btn" aria-label="新しい週へスクロール" onClick={() => pan(1)}><ChevronRight /></button>
    </div>
    <div ref={pane} className="overflow-x-auto overscroll-x-contain" role="group" aria-label="週別の支出">
      <div className="relative flex pb-2" style={{ minWidth: count * 56 }}>
        <svg aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[152px] w-full text-line"
          viewBox={'0 0 ' + count * 56 + ' 152'} preserveAspectRatio="none">
          {[12, 76, 140].map(y => <line key={y} y1={y} y2={y} x2="100%" stroke="currentColor" strokeDasharray={y === 140 ? undefined : '4 4'} />)}
          {line && points.map(({ date, value, height }, i) => i > 0 && value !== undefined && points[i-1].value !== undefined &&
            <line key={date} x1={i * 56 - 28} x2={i * 56 + 28} y1={140 - points[i-1].height} y2={140 - height}
              className="text-teal-600" stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke" />)}
        </svg>
        {points.map(({ date, value, height }) => {
          const current = date === week.start;
          const label = date + '　' + (value === undefined ? '記録なし' : yen(value));
          return <button key={date} type="button" ref={current ? active : null} disabled={value === undefined}
            aria-label={label} title={label} aria-pressed={current} onClick={() => select(date)}
            className="relative flex min-w-0 flex-1 flex-col items-center rounded-lg text-sm tabular-nums hover:bg-teal-600/5 focus-visible:outline-offset-[-3px] aria-pressed:bg-accent/10 aria-pressed:font-bold aria-pressed:text-accent">
            <span className="relative block h-[152px] w-full">
              {value === undefined ? <span className="absolute inset-x-0 bottom-3 text-muted">–</span>
                : line ? <span className={'absolute left-1/2 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-white ' + (current ? 'size-4 bg-accent' : 'size-3 bg-teal-600')} style={{ bottom: 12 + height }} />
                : <span className={'absolute bottom-3 left-1/2 w-7 -translate-x-1/2 rounded-t-md ' + (current ? 'bg-accent' : 'bg-teal-600/70')} style={{ height: Math.max(2, height) }} />}
            </span>
            <span className="pb-2">{Number(date.slice(5,7))}/{Number(date.slice(8))}</span>
          </button>;
        })}
      </div>
    </div>
    <p aria-live="polite" className="mt-2 flex flex-wrap justify-between gap-1 rounded-lg bg-subtle p-3 text-sm">
      <span>{week.start.replaceAll('-', '/')} 〜 {week.end.slice(5).replace('-', '/')}</span><strong>{yen(week.total)}</strong>
    </p>
    <p className="mt-2 text-xs text-muted">左右にスクロールして、{line ? '点' : '棒'}をタップすると週が切り替わります。– は記録なし。</p>
  </div>;
}

function History({ weeks }: { weeks: Week[] }) {
  const [selected, select] = useState('');
  const week = weeks.find(w => w.start === selected) ?? weeks[0];
  const delta = week.total - week.previous;
  const rows = Object.entries(week.categories).sort((a, b) => b[1] - a[1]);
  const stops = rows.map(([, amount], i) => {
    const before = rows.slice(0, i).reduce((sum, [, n]) => sum + n, 0);
    return color(i) + ' ' + before * 100 / week.total + '% ' + (before + amount) * 100 / week.total + '%';
  });
  return <>
    <select className="panel w-full min-w-0 p-3 text-sm font-bold sm:text-base" aria-label="対象週" value={week.start} onChange={e => select(e.target.value)}>
      {weeks.map(w => <option key={w.start} value={w.start}>{range(w)}</option>)}
    </select>
    <section className="panel p-5">
      <h2 className="font-bold">支出合計</h2>
      <p className="my-1 text-3xl font-bold tabular-nums">{yen(week.total)}</p>
      <p className="text-sm text-muted">前週 {yen(week.previous)} から {delta ? yen(Math.abs(delta)) + (delta > 0 ? '増' : '減') : '変化なし'}</p>
      <Trend weeks={weeks} week={week} select={select} />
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
  useMarkSeen(user.uid, 'expenses', latestExpenses(data));
  return <div className="space-y-4 pb-8">
    <PageHeading title="家計レポート" detail="マネーフォワード ME・日曜から土曜までの支出" />
    {data && failed && <StaleNotice />}
    {!data && failed ? <p role="alert">家計レポートを取得できませんでした。時間をおいて開き直してください。</p>
      : !data ? <p role="status">読み込み中…</p>
      : data.weeks.length ? <History weeks={data.weeks} /> : <p>保存済みの週はありません。</p>}
  </div>;
}
