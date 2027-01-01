import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import PageHeading from './components/PageHeading';
import { latestExpenses, useMarkSeen } from './seen';
import { useApi } from './useApi';
import StaleNotice from './components/StaleNotice';
import { addMonths, monthChange, monthEnded, monthHint, monthWords, ranked, weekWords, yen, type Month, type Week } from './expenseWords';

// The year of the last day is left out when it is the same, so that the week fits on a narrow phone.
const range = (w: Week) => w.start.replaceAll('-', '/') + '（日）〜'
  + w.end.slice(w.start.slice(0, 4) === w.end.slice(0, 4) ? 5 : 0).replaceAll('-', '/') + '（土）';

const DAY = 86400000;
const WEEK = 7 * DAY;

function Trend({ weeks, week, select, shown }: { weeks: Week[]; week: Week; select: (date: string) => void; shown: boolean }) {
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
  // A closed section has no size, so this waits until it is opened.
  useLayoutEffect(() => {
    const box = pane.current;
    const item = active.current;
    if (!shown || !box || !item) return;
    const left = item.offsetLeft;
    const right = left + item.offsetWidth;
    if (left < box.scrollLeft) box.scrollLeft = left;
    else if (right > box.scrollLeft + box.clientWidth) box.scrollLeft = right - box.clientWidth;
  }, [week.start, count, shown]);

  function pan(direction: number) {
    const box = pane.current;
    if (box) box.scrollBy({ left: direction * Math.max(56, box.clientWidth - 56), behavior: 'smooth' });
  }

  return <>
    <div className="flex justify-end">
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
              className="text-neutral-500" stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke" />)}
        </svg>
        {points.map(({ date, value, height }) => {
          const current = date === week.start;
          const label = date + '　' + (value === undefined ? '記録なし' : yen(value));
          return <button key={date} type="button" ref={current ? active : null} disabled={value === undefined}
            aria-label={label} title={label} aria-pressed={current} onClick={() => select(date)}
            className="relative flex min-w-0 flex-1 flex-col items-center rounded-lg text-sm tabular-nums hover:bg-subtle focus-visible:outline-offset-[-3px] aria-pressed:bg-ink/5 aria-pressed:font-bold">
            <span className="relative block h-[152px] w-full">
              {value === undefined ? <span className="absolute inset-x-0 bottom-3 text-muted">–</span>
                : line ? <span className={'absolute left-1/2 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-white ' + (current ? 'size-4 bg-ink' : 'size-3 bg-neutral-500')} style={{ bottom: 12 + height }} />
                : <span className={'absolute bottom-3 left-1/2 w-7 -translate-x-1/2 rounded-t-md ' + (current ? 'bg-ink' : 'bg-neutral-400')} style={{ height: Math.max(2, height) }} />}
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
  </>;
}

function Balance({ month }: { month: Month }) {
  const { income, expense } = month;
  const left = income - expense;
  const max = Math.max(income, expense) || 1;
  return <section className="panel p-5">
    <h2 className="font-bold">{Number(month.month.slice(5))}月の収支
      {!monthEnded(month) && <span className="text-sm font-normal text-muted">（{Number(month.through.slice(8))}日まで）</span>}</h2>
    <p className="text-[2.625rem] leading-tight font-bold tracking-normal whitespace-nowrap tabular-nums">
      {left > 0 ? '+' : left < 0 ? '−' : ''}{Math.abs(left).toLocaleString('ja-JP')}<span className="ml-0.5 text-xl">円</span>
    </p>
    <p className="mt-1">{monthWords(month)}</p>
    <dl className="mt-4 space-y-2 text-sm tabular-nums">
      {[{ name: '収入', amount: income, bar: 'bg-accent', text: 'text-accent' }, { name: '支出', amount: expense, bar: 'bg-ink', text: '' }].map(row =>
        <div key={row.name} className="grid grid-cols-[auto_1fr_7rem] items-center gap-3">
          <dt>{row.name}</dt>
          <dd aria-hidden="true" className="h-3 overflow-hidden rounded-sm bg-subtle"><div className={'h-full ' + row.bar} style={{ width: row.amount * 100 / max + '%' }} /></dd>
          <dd className={'text-right font-bold ' + row.text}>{yen(row.amount)}</dd>
        </div>)}
    </dl>
  </section>;
}

/** A closed row that still tells its main point. */
function Fold({ title, hint, onToggle, children }: { title: string; hint: string; onToggle?: (open: boolean) => void; children: ReactNode }) {
  return <details className="group border-t border-line first:border-t-0" onToggle={event => onToggle?.(event.currentTarget.open)}>
    <summary className="flex min-h-16 list-none items-center gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
      <div className="min-w-0 flex-1">
        <h2 className="font-bold">{title}</h2>
        <p className="text-sm text-muted tabular-nums">{hint}</p>
      </div>
      <ChevronDown aria-hidden="true" className="shrink-0 text-muted group-open:rotate-180" />
    </summary>
    <div className="px-5 pb-5">{children}</div>
  </details>;
}

function Categories({ rows, total }: { rows: [string, number][]; total: number }) {
  return <table className="w-full text-right text-sm tabular-nums">
    <thead><tr><th className="text-left">費目</th><th>金額</th><th>割合</th></tr></thead>
    {rows.map(([name, amount]) => <tbody key={name}>
      <tr><td className="pt-2 text-left">{name}</td><td className="pt-2 font-bold">{yen(amount)}</td>
        <td className="pt-2 text-muted">{total ? (100 * amount / total).toFixed(1) + '%' : '–'}</td></tr>
      <tr aria-hidden="true"><td colSpan={3} className="pt-1 pb-2"><div className="h-1.5 overflow-hidden rounded-sm bg-subtle">
        <div className="h-full bg-neutral-500" style={{ width: amount * 100 / (rows[0][1] || 1) + '%' }} /></div></td></tr>
    </tbody>)}
  </table>;
}

/** Every saved month, oldest first. The balance at the top does not follow the selection. */
function MonthTrend({ months, shown }: { months: Month[]; shown: boolean }) {
  const [selected, select] = useState('');
  const pane = useRef<HTMLDivElement>(null);
  const month = months.find(m => m.month === selected) ?? months[0];
  const max = Math.max(...months.map(m => m.expense));
  const names = [];
  for (let name = months[months.length - 1].month; name <= months[0].month; name = addMonths(name, 1)) names.push(name);

  // A closed section has no size, so the newest month is brought into view when it is opened.
  useLayoutEffect(() => {
    if (shown && pane.current) pane.current.scrollLeft = pane.current.scrollWidth;
  }, [shown, names.length]);

  return <>
    <p className="text-sm text-muted">最大 {yen(max)}</p>
    <div ref={pane} className="mt-2 overflow-x-auto overscroll-x-contain" role="group" aria-label="月別の支出">
      <div className="flex pb-2">
        {names.map((name, i) => {
          const value = months.find(m => m.month === name);
          const current = value === month;
          const ended = value && monthEnded(value);
          const label = name + '　' + (value ? yen(value.expense) + (ended ? '' : `（${Number(value.through.slice(8))}日まで）`) : '記録なし');
          return <button key={name} type="button" disabled={!value} aria-label={label} title={label} aria-pressed={current} onClick={() => select(name)}
            className="min-w-14 flex-1 rounded-lg text-sm tabular-nums hover:bg-subtle focus-visible:outline-offset-[-3px] aria-pressed:bg-ink/5 aria-pressed:font-bold">
            <span className="relative mb-1 block h-[140px] border-b border-line">
              {value ? <span className={'absolute bottom-0 left-1/2 w-7 -translate-x-1/2 rounded-t-md '
                + (ended ? current ? 'bg-ink' : 'bg-neutral-400' : 'border-2 border-b-0 border-dashed bg-white ' + (current ? 'border-ink' : 'border-neutral-500'))}
                style={{ height: Math.max(2, 128 * value.expense / (max || 1)) }} />
                : <span className="absolute inset-x-0 bottom-1 text-muted">–</span>}
            </span>
            {Number(name.slice(5))}月
            <span className="block min-h-5 text-xs font-normal text-muted">{i === 0 || name.endsWith('-01') ? name.slice(0, 4) + '年' : ''}</span>
          </button>;
        })}
      </div>
    </div>
    <div aria-live="polite" className="mt-2 rounded-lg bg-subtle p-3 text-sm tabular-nums">
      <p className="flex flex-wrap justify-between gap-1">
        <span>{month.month.slice(0, 4)}年{Number(month.month.slice(5))}月{!monthEnded(month) && `（${Number(month.through.slice(8))}日まで）`}</span>
        <strong>{yen(month.expense)}</strong></p>
      <p className="text-muted">{monthChange(month, months)}</p>
    </div>
    <p className="mt-2 text-xs text-muted">棒をタップすると、その月の金額と費目が出ます。点線は途中の月、– は記録なし。</p>
    <h3 className="mt-5 mb-2 font-bold">{Number(month.month.slice(5))}月の費目別の支出</h3>
    {!month.categories ? <p className="text-sm text-muted">この月の費目別の金額は、まだ保存されていません。</p>
      : month.expense ? <Categories rows={ranked(month.categories)} total={month.expense} />
      : <p className="text-sm text-muted">この月は、支出の記録がありません。</p>}
  </>;
}

/** A single month has nothing to compare, so it is shown only when it has categories. */
const hasTrend = (months: Month[]) => months.length > 1 || Boolean(months[0]?.categories);
function MonthFold({ months }: { months: Month[] }) {
  const [open, setOpen] = useState(false);
  return hasTrend(months) && <Fold title="月別の支出推移" hint={monthHint(months)} onToggle={setOpen}>
    <MonthTrend months={months} shown={open} />
  </Fold>;
}

/** Below a monthly balance the week is shown smaller. */
function History({ weeks, months }: { weeks: Week[]; months: Month[] }) {
  const below = months.length > 0;
  const [selected, select] = useState('');
  const [trendOpen, setTrendOpen] = useState(false);
  const week = weeks.find(w => w.start === selected) ?? weeks[0];
  const rows = ranked(week.categories);
  const picker = <select className="field text-sm font-bold sm:text-base" aria-label="対象週" value={week.start} onChange={e => select(e.target.value)}>
    {weeks.map(w => <option key={w.start} value={w.start}>{range(w)}</option>)}
  </select>;
  return <>
    <section className="panel p-5">
      {below && <div className="mb-3">{picker}</div>}
      <h2 className="font-bold">この週の支出</h2>
      <p className={'leading-tight font-bold tabular-nums ' + (below ? 'my-1 text-2xl' : 'text-[2.625rem] tracking-normal whitespace-nowrap')}>
        {week.total.toLocaleString('ja-JP')}<span className={below ? '' : 'ml-0.5 text-xl'}>円</span></p>
      <p className="mt-1">{weekWords(week)}</p>
      <p className="text-sm text-muted tabular-nums">前週 {yen(week.previous)}</p>
      {!below && <div className="mt-4">{picker}</div>}
    </section>
    <section className="panel">
      <Fold title="費目別の支出" hint={week.total ? `一番多いのは${rows[0][0]} ${yen(rows[0][1])}` : '記録なし'}>
        <Categories rows={rows} total={week.total} />
      </Fold>
      <Fold title="週別の支出推移" hint={`${weeks.length}週分・最大 ${yen(Math.max(...weeks.map(w => w.total)))}`} onToggle={setTrendOpen}>
        <Trend weeks={weeks} week={week} select={select} shown={trendOpen} />
      </Fold>
      <MonthFold months={months} />
      <Fold title="気づきと今週試すこと" hint={`気づき${week.insights.length}つ・試すこと1つ`}>
        <ol className="list-decimal space-y-3 pl-5">{week.insights.map((line, i) => <li key={i}>{line}</li>)}</ol>
        <div className="mt-4 rounded-lg bg-subtle p-4"><h3 className="mb-1 font-bold">今週試すこと</h3>{week.action}</div>
      </Fold>
    </section>
  </>;
}

export default function Expenses({ user }: { user: User }) {
  const { data, failed } = useApi<{ weeks: Week[]; months?: Month[] }>(user, '/life/expenses');
  useMarkSeen(user.uid, 'expenses', latestExpenses(data));
  const months = data?.months ?? [];
  const month = months[0];
  return <div className="space-y-4 pb-8">
    <PageHeading title="家計レポート" detail={'マネーフォワード ME・' + (month ? '収入と支出' : '日曜から土曜までの支出')} />
    {data && failed && <StaleNotice />}
    {month && <Balance month={month} />}
    {!data && failed ? <p role="alert">家計レポートを取得できませんでした。時間をおいて開き直してください。</p>
      : !data ? <p role="status">読み込み中…</p>
      : data.weeks.length ? <History weeks={data.weeks} months={months} />
      : <>{hasTrend(months) && <section className="panel"><MonthFold months={months} /></section>}<p>保存済みの週はありません。</p></>}
  </div>;
}
