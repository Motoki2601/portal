import type { User } from 'firebase/auth';
import { useApi } from './useApi';
import { japanDay } from './japanDay';

interface Event { title: string; allDay: boolean; start: string; end: string }
interface Result { fetchedAt: string; truncated: boolean; events: Event[] }

const zone = { timeZone: 'Asia/Tokyo' } as const;
const midnight = (day: string) => Date.parse(`${day}T00:00:00+09:00`);
const dateLabel = (day: string) => new Date(midnight(day)).toLocaleDateString('ja-JP', { ...zone, month: 'numeric', day: 'numeric', weekday: 'short' });
const time = (value: string) => new Date(value).toLocaleTimeString('ja-JP', { ...zone, hour: '2-digit', minute: '2-digit' });

// The listed day, the time column and, for an event over several days, its whole period.
function describe(event: Event, today: string) {
  const start = event.allDay ? midnight(event.start) : Date.parse(event.start);
  const end = event.allDay ? midnight(event.end) : Date.parse(event.end);
  const first = japanDay(start);
  // The end is exclusive: an event that ends at midnight belongs to the day before.
  const last = end > start ? japanDay(end - 1) : first;
  const day = first < today ? today : first;
  if (event.allDay) return { day, when: '終日', period: first === last ? null : `${dateLabel(first)}〜${dateLabel(last)}` };

  const from = time(event.start);
  const until = japanDay(end) === last ? time(event.end) : '24:00';
  if (first === last) return { day, when: `${from}–${until}`, period: null };
  return {
    day,
    when: day === first ? `${from}–` : day === last ? `–${until}` : '継続中',
    period: `${dateLabel(first)} ${from}〜${dateLabel(last)} ${until}`,
  };
}

export default function Schedule({ user }: { user: User }) {
  const { data, failed } = useApi<Result>(user, '/calendar/events');
  const fetched = data ? Date.parse(data.fetchedAt) : 0;
  const today = japanDay(fetched);
  const tomorrow = japanDay(fetched + 86400000);

  // An event that started earlier and is still running is listed under today.
  const days = new Map<string, { title: string; when: string; period: string | null }[]>();
  for (const event of data?.events ?? []) {
    const { day, when, period } = describe(event, today);
    days.set(day, [...(days.get(day) ?? []), { title: event.title, when, period }]);
  }
  const label = (day: string) => day === today ? '今日' : day === tomorrow ? '明日' : dateLabel(day);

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
                      {event.when}
                    </span>
                    <span className="min-w-0 text-slate-700 wrap-anywhere">
                      {event.title}
                      {event.period && <span className="block text-xs tabular-nums text-slate-500">{event.period}</span>}
                    </span>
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
