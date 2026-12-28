import type { User } from 'firebase/auth';
import { ArrowLeft } from 'lucide-react';
import { useApi } from './useApi';

interface Update { date: string; area: string; title: string; summary: string; usage: string; note?: string }

const dayLabel = new Intl.DateTimeFormat('ja-JP', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });

/** The server sorts by date, newest first. */
function byDate(items: Update[]): [string, Update[]][] {
  const days = new Map<string, Update[]>();
  for (const item of items) days.set(item.date, [...(days.get(item.date) ?? []), item]);
  return [...days];
}

export default function Updates({ user, onBack }: { user: User; onBack: () => void }) {
  const { data, failed } = useApi<{ items: Update[] }>(user, '/life/updates');

  return (
    <div className="min-h-screen bg-gradient-to-b from-white via-white to-slate-50">
      <header className="sticky top-0 z-40 border-b border-indigo-100/60 bg-white/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-2xl items-center px-4 py-3">
          <button type="button" onClick={onBack} className="flex items-center gap-2 rounded px-1 py-2 text-sm font-medium text-slate-600 hover:text-indigo-700">
            <ArrowLeft size={16} aria-hidden="true" />
            ポータルに戻る
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5 pt-8 pb-14">
        <h1 className="text-2xl font-bold tracking-tight text-indigo-900">アップデート状況</h1>
        <p className="mt-2 text-sm text-slate-600">Lifeとポータルに加わった機能を、新しい順に表示します。</p>

        {failed && (
          <p role="alert" className="mt-6 text-sm text-slate-600">
            {data ? '最新の内容を取得できませんでした。前回の内容を表示しています。' : '取得できませんでした。時間をおいて開き直してください。'}
          </p>
        )}
        {!data ? (!failed && <p role="status" className="mt-6 text-sm text-slate-600">読み込み中…</p>)
          : data.items.length === 0 ? <p className="mt-6 text-sm text-slate-600">アップデートはまだありません。</p>
          : byDate(data.items).map(([date, items]) => (
            <section key={date} aria-labelledby={`day-${date}`} className="mt-8">
              <h2 id={`day-${date}`} className="text-sm font-semibold text-slate-600">
                <time dateTime={date}>{dayLabel.format(new Date(date))}</time>
              </h2>
              <ul className="mt-2 divide-y divide-slate-200 border-y border-slate-200">
                {items.map(item => (
                  <li key={item.title} className="py-5">
                    <p className="text-xs text-slate-600">{item.area}</p>
                    <h3 className="mt-1 font-semibold text-slate-800 wrap-anywhere">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700 wrap-anywhere">{item.summary}</p>
                    <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm leading-relaxed">
                      <dt className="font-medium text-indigo-800">使い方</dt>
                      <dd className="text-slate-700 wrap-anywhere">{item.usage}</dd>
                      {item.note && (
                        <>
                          <dt className="font-medium text-slate-600">補足</dt>
                          <dd className="text-slate-600 wrap-anywhere">{item.note}</dd>
                        </>
                      )}
                    </dl>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </main>
    </div>
  );
}
