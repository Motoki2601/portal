import { useState } from 'react';
import type { User } from 'firebase/auth';
import { useApi } from './useApi';

interface Event { title: string; allDay: boolean; start: string; end: string }
interface Result { fetchedAt: string; truncated: boolean; events: Event[] }

const zone = { timeZone: 'Asia/Tokyo' } as const;
const dayKey = (date: Date) => date.toLocaleDateString('sv-SE', zone);
const time = (value: string) => new Date(value).toLocaleTimeString('ja-JP', { ...zone, hour: '2-digit', minute: '2-digit' });

const part = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T00:00:00+09:00`).toLocaleDateString('ja-JP', { ...zone, ...options });

function EventList({ events }: { events: Event[] }) {
  return (
    <ul className="space-y-2.5">
      {events.map((event, index) => (
        <li key={index} className="flex gap-3 leading-snug">
          <span className="w-24 shrink-0 text-sm leading-[inherit] tabular-nums opacity-80">
            {event.allDay ? '終日' : `${time(event.start)}–${time(event.end)}`}
          </span>
          <span className="min-w-0 wrap-anywhere">{event.title}</span>
        </li>
      ))}
    </ul>
  );
}

export default function Schedule({ user }: { user: User }) {
  const { data, failed } = useApi<Result>(user, '/calendar/events');
  const [opened] = useState(() => new Date());
  const now = data ? new Date(data.fetchedAt) : opened;
  const today = dayKey(now);
  const tomorrow = dayKey(new Date(now.getTime() + 86400000));

  // An event that started earlier and is still running is listed under today.
  const days = new Map<string, Event[]>();
  for (const event of data?.events ?? []) {
    const started = event.allDay ? event.start : dayKey(new Date(event.start));
    const day = started < today ? today : started;
    days.set(day, [...(days.get(day) ?? []), event]);
  }
  const later = [...days].filter(([day]) => day !== today).sort(([a], [b]) => a.localeCompare(b));

  return (
    <section aria-labelledby="schedule" className="panel overflow-hidden">
      <div className="bg-tone px-6 pt-5 pb-6 text-on-tone sm:px-7">
        <h2 id="schedule" className="font-bold">今日の予定</h2>
        <p className="mt-1 flex items-end gap-3">
          <span className="text-7xl leading-none font-bold tracking-tighter tabular-nums">{part(today, { day: 'numeric' }).replace('日', '')}</span>
          <span className="pb-1 text-lg leading-tight">{part(today, { month: 'long' })}<br />{part(today, { weekday: 'long' })}</span>
        </p>
        <div className="mt-5">
          {!data ? (
            <p role={failed ? 'alert' : 'status'}>{failed ? '予定を取得できませんでした。再読み込みしてください。' : '読み込み中…'}</p>
          ) : days.has(today) ? <EventList events={days.get(today)!} />
            : <p>{days.size === 0 ? '今日から1週間の予定はありません。' : '今日の予定はありません。'}</p>}
        </div>
      </div>

      {later.length > 0 && (
        <ul className="divide-y divide-line px-6 sm:px-7">
          {later.map(([day, events]) => (
            <li key={day} className="flex gap-4 py-4">
              <h3 className="w-12 shrink-0 text-center">
                <span className="block text-2xl leading-none font-bold tabular-nums">{part(day, { day: 'numeric' }).replace('日', '')}</span>
                <span className="mt-1 block text-xs text-muted">{day === tomorrow ? '明日' : part(day, { weekday: 'short' })}</span>
              </h3>
              <div className="min-w-0 flex-1"><EventList events={events} /></div>
            </li>
          ))}
        </ul>
      )}
      {data && (
        <p className="px-6 py-3 text-xs text-muted sm:px-7">
          {data.truncated && '件数が多いため一部だけ表示しています。'}{time(data.fetchedAt)} 取得
        </p>
      )}
    </section>
  );
}
