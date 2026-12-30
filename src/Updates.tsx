import type { User } from 'firebase/auth';
import PageHeading from './components/PageHeading';
import type { Update } from './types';
import { latestUpdates, useMarkSeen } from './seen';
import { useApi } from './useApi';

const dayLabel = new Intl.DateTimeFormat('ja-JP', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });

/** The server sorts by date, newest first. */
function byDate(items: Update[]): [string, Update[]][] {
  const days = new Map<string, Update[]>();
  for (const item of items) days.set(item.date, [...(days.get(item.date) ?? []), item]);
  return [...days];
}

export default function Updates({ user }: { user: User }) {
  const { data, failed } = useApi<{ items: Update[] }>(user, '/life/updates');
  useMarkSeen(user.uid, 'updates', latestUpdates(data));

  return (
    <div className="space-y-4">
      <PageHeading title="アップデート状況" detail="Lifeとポータルに加わった機能" />

      {failed && (
        <p role="alert" className="panel px-6 py-5">
          {data ? '最新の内容を取得できませんでした。前回の内容を表示しています。' : '取得できませんでした。時間をおいて開き直してください。'}
        </p>
      )}
      {!data ? (!failed && <p role="status" className="panel px-6 py-8 text-muted">読み込み中…</p>)
        : data.items.length === 0 ? <p className="panel px-6 py-8 text-muted">アップデートはまだありません。</p>
        : byDate(data.items).map(([date, items]) => (
          <section key={date} aria-labelledby={`day-${date}`} className="pt-2">
            <h2 id={`day-${date}`} className="font-bold">
              <time dateTime={date}>{dayLabel.format(new Date(date))}</time>
            </h2>
            <ul className="panel mt-3 divide-y divide-line px-4 sm:px-6">
              {items.map(item => (
                <li key={item.title} className="py-5">
                  <p className="text-sm text-muted">{item.area}</p>
                  <h3 className="mt-0.5 text-lg leading-normal font-bold wrap-anywhere">{item.title}</h3>
                  <p className="mt-1.5 max-w-prose wrap-anywhere">{item.summary}</p>
                  <dl className="mt-3 grid max-w-prose grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                    <dt className="font-bold">使い方</dt>
                    <dd className="wrap-anywhere">{item.usage}</dd>
                    {item.note && (
                      <>
                        <dt className="font-bold text-muted">補足</dt>
                        <dd className="text-muted wrap-anywhere">{item.note}</dd>
                      </>
                    )}
                  </dl>
                  {item.sources && item.sources.length > 0 && (
                    <details className="mt-2 text-sm" open={item.sources.length <= 3}>
                      <summary className="py-1 font-bold text-accent">参照元（{item.sources.length}件）</summary>
                      <ul className="space-y-1">
                        {item.sources.map(source => (
                          <li key={source.url}>
                            <a href={source.url} target="_blank" rel="noreferrer" className="inline-block py-1 text-accent underline underline-offset-3 wrap-anywhere hover:text-ink">{source.title}</a>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
