import type { User } from 'firebase/auth';
import { useApi } from './useApi';

interface Event { title: string; allDay: boolean; start: string; end: string }
interface Result { fetchedAt: string; truncated: boolean; events: Event[] }

const zone = { timeZone: 'Asia/Tokyo' } as const;
const dayKey = (date: Date) => date.toLocaleDateString('sv-SE', zone);
const time = (value: string) => new Date(value).toLocaleTimeString('ja-JP', { ...zone, hour: '2-digit', minute: '2-digit' });

export default function Schedule({ user }: { user: User }) {
  const { data, failed } = useApi<Result>(user, '/calendar/events');
  const fetched = data && new Date(data.fetchedAt);
  const today = fetched ? dayKey(fetched) : '';
  const tomorrow = fetched ? dayKey(new Date(fetched.getTime() + 86400000)) : '';

  // An event that started earlier and is still running is listed under today.
  const days = new Map<string, Event[]>();
  for (const event of data?.events ?? []) {
    const started = event.allDay ? event.start : dayKey(new Date(event.start));
    const day = started < today ? today : started;
    days.set(day, [...(days.get(day) ?? []), event]);
  }
  const label = (day: string) => day === today ? '今日' : day === tomorrow ? '明日'
    : new Date(`${day}T00:00:00+09:00`).toLocaleDateString('ja-JP', { ...zone, month: 'numeric', day: 'numeric', weekday: 'short' });

  return (
    <section aria-labelledby="schedule" className="rounded-2xl border border-indigo-100/60 bg-white/90 px-5 py-4 shadow-sm">
      <h2 id="schedule" className="font-semibold text-slate-700">今週の予定</h2>
      {!data ? (
        <p role={failed ? 'alert' : 'status'} className="mt-2 text-sm text-slate-500">
          {failed ? '取得できませんでした。' : '読み込み中…'}
        </p>
      ) : (
        <>
          {days.size === 0 && <p className="mt-2 text-sm text-slate-500">今日から1週間の予定はありません。</p>}
          {[...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, events]) => (
            <div key={day} className="mt-3">
              <h3 className="text-xs font-semibold text-indigo-700">{label(day)}</h3>
              <ul className="divide-y divide-slate-100">
                {events.map((event, index) => (
                  <li key={index} className="flex gap-3 py-2 text-sm">
                    <span className="w-24 shrink-0 tabular-nums text-slate-500">
                      {event.allDay ? '終日' : `${time(event.start)}–${time(event.end)}`}
                    </span>
                    <span className="min-w-0 text-slate-700 wrap-anywhere">{event.title}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {data.truncated && <p className="mt-2 text-sm text-slate-500">件数が多いため一部だけ表示しています。</p>}
          <p className="mt-2 text-xs text-slate-400">{time(data.fetchedAt)} 取得</p>
        </>
      )}
    </section>
  );
}
