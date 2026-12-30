import type { User } from 'firebase/auth';
import { useSavedApi } from './savedToday';
import StaleNotice from './components/StaleNotice';
import { japanDay, useJapanDay } from './japanDay';

interface Event { title: string; allDay: boolean; start: string; end: string }
interface Row { title: string; when: string; period: string | null }
interface Result { fetchedAt: string; truncated: boolean; events: Event[] }

const zone = { timeZone: 'Asia/Tokyo' } as const;
const midnight = (day: string) => Date.parse(`${day}T00:00:00+09:00`);
const dateLabel = (day: string) => new Date(midnight(day)).toLocaleDateString('ja-JP', { ...zone, month: 'numeric', day: 'numeric', weekday: 'short' });
const part = (day: string, options: Intl.DateTimeFormatOptions) => new Date(midnight(day)).toLocaleDateString('ja-JP', { ...zone, ...options });
const dayNumber = (day: string) => Number(day.slice(8));
const time = (value: string) => new Date(value).toLocaleTimeString('ja-JP', { ...zone, hour: '2-digit', minute: '2-digit' });

// The listed day, the time column and, for an event over several days, its whole period.
function describe(event: Event, today: string) {
  const start = event.allDay ? midnight(event.start) : Date.parse(event.start);
  const end = event.allDay ? midnight(event.end) : Date.parse(event.end);
  const first = japanDay(start);
  // The end is exclusive: an event that ends at midnight belongs to the day before.
  const last = end > start ? japanDay(end - 1) : first;
  const day = first < today ? today : first;
  if (event.allDay) return { day, last, when: '終日', period: first === last ? null : `${dateLabel(first)}〜${dateLabel(last)}` };

  const from = time(event.start);
  const until = japanDay(end) === last ? time(event.end) : '24:00';
  if (first === last) return { day, last, when: `${from}–${until}`, period: null };
  return {
    day,
    last,
    when: day === first ? `${from}–` : day === last ? `–${until}` : '継続中',
    period: `${dateLabel(first)} ${from}〜${dateLabel(last)} ${until}`,
  };
}

function EventList({ events }: { events: Row[] }) {
  return (
    <ul className="space-y-2.5">
      {events.map((event, index) => (
        <li key={index} className="flex gap-3 leading-snug">
          <span className="w-24 shrink-0 text-sm leading-[inherit] text-muted tabular-nums">{event.when}</span>
          <span className="min-w-0 wrap-anywhere">
            {event.title}
            {event.period && <span className="mt-0.5 block text-xs text-muted tabular-nums">{event.period}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function Schedule({ user }: { user: User | null }) {
  const { data, failed, previous } = useSavedApi<Result>(user, '/calendar/events');
  const currentDay = useJapanDay();
  const today = data && !previous ? japanDay(Date.parse(data.fetchedAt)) : currentDay;
  // The server answers for seven days from the day it was asked. Later days are unknown, not free.
  const fetchedDay = data ? japanDay(Date.parse(data.fetchedAt)) : today;
  const known = today <= japanDay(midnight(fetchedDay) + 6 * 86400000);
  const tomorrow = japanDay(midnight(today) + 86400000);

  // An event that started earlier and is still running is listed under today. Data of an earlier
  // visit can also hold events that are over by now.
  const days = new Map<string, Row[]>();
  for (const event of data?.events ?? []) {
    const { day, last, when, period } = describe(event, today);
    if (last < today) continue;
    days.set(day, [...(days.get(day) ?? []), { title: event.title, when, period }]);
  }
  const todays = days.get(today);
  const later = [...days].filter(([day]) => day !== today).sort(([a], [b]) => a.localeCompare(b));

  return (
    <section aria-labelledby="schedule" className="panel overflow-hidden">
      <div className="px-5 pt-5 pb-6 sm:px-6">
        <h2 id="schedule" className="font-bold">今週の予定</h2>
        <p className="mt-1 flex items-end gap-3">
          <span className="text-7xl leading-none font-bold tracking-tight text-accent tabular-nums">{dayNumber(today)}</span>
          <span className="pb-1 text-lg leading-tight">{part(today, { month: 'long' })}<br />{part(today, { weekday: 'long' })}</span>
        </p>
        <div className="mt-5">
          {!data ? (
            <p role={failed ? 'alert' : 'status'}>{failed ? '予定を取得できませんでした。' : '読み込み中…'}</p>
          ) : todays ? (
            <>
              <h3 className="sr-only">今日</h3>
              <EventList events={todays} />
            </>
          ) : known && <p>{days.size === 0 && fetchedDay === today ? '今日から1週間の予定はありません。' : '今日の予定はありません。'}</p>}
          {!known && <p className={todays && 'mt-2.5'}>前回の取得から日がたっているため、今日の予定はまだ分かりません。</p>}
        </div>
      </div>

      {later.length > 0 && (
        <ul className="mx-5 divide-y divide-line border-t border-line sm:mx-6">
          {later.map(([day, events]) => (
            <li key={day} className="flex gap-4 py-4">
              <h3 className="sr-only">{day === tomorrow ? '明日' : dateLabel(day)}</h3>
              <p aria-hidden="true" className="w-12 shrink-0 text-center">
                <span className="block text-2xl leading-none font-bold tabular-nums">{dayNumber(day)}</span>
                <span className="mt-1 block text-xs text-muted">{day === tomorrow ? '明日' : part(day, { weekday: 'short' })}</span>
              </p>
              <div className="min-w-0 flex-1"><EventList events={events} /></div>
            </li>
          ))}
        </ul>
      )}
      {data && failed && <StaleNotice className="px-5 pb-2 text-sm text-muted sm:px-6" />}
      {data && (
        <p className="px-5 pb-4 text-xs text-muted sm:px-6">
          {data.truncated && '件数が多いため一部だけ表示しています。'}{previous && fetchedDay !== today && `${dateLabel(fetchedDay)} `}{time(data.fetchedAt)} 取得{previous && !failed && '・前回の内容、更新中…'}
        </p>
      )}
    </section>
  );
}
