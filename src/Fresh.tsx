import type { User } from 'firebase/auth';
import { ChevronRight } from 'lucide-react';
import { latestExpenses, latestInsights, latestNews, latestUpdates, readSeen, type ExpenseDates } from './seen';
import type { Update, View } from './types';
import { useApi } from './useApi';

const label = (date: string) => /^\d{4}-\d\d-\d\d$/.test(date)
  ? new Date(`${date}T00:00:00Z`).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short', timeZone: 'UTC' })
  : date.replace('（', '(').replace('）', ')'); // The report's heading, written like the other dates.

/** The reports that changed since this device last showed them. */
export default function Fresh({ user, onOpen }: { user: User | null; onOpen: (view: View) => void }) {
  const news = useApi<{ dates: string[] }>(user, '/news');
  const updates = useApi<{ items: Update[] }>(user, '/life/updates');
  const expenses = useApi<ExpenseDates>(user, '/life/expenses');
  const insights = useApi<{ html: string }>(user, '/life/insights');
  const seen = user ? readSeen(user.uid) : {};

  const sources = [
    { kind: 'news', name: 'ニュース', result: news, latest: latestNews(news.data) },
    { kind: 'updates', name: 'アップデート', result: updates, latest: latestUpdates(updates.data) },
    { kind: 'expenses', name: '家計', result: expenses, latest: latestExpenses(expenses.data) },
    { kind: 'insights', name: '振り返り', result: insights, latest: latestInsights(insights.data) },
  ] as const;
  const fresh = sources.flatMap(({ kind, name, latest }) => latest && latest.version !== seen[kind] ? [{ kind, name, date: latest.date }] : []);
  const failed = sources.some(({ result }) => result.failed);
  const loading = sources.some(({ result }) => !result.data && !result.failed);

  return (
    <section aria-labelledby="fresh" className="panel p-5 sm:px-6">
      <h2 id="fresh" className="font-bold">新着</h2>
      {fresh.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {fresh.map(({ kind, name, date }) => (
            <li key={kind}>
              <button type="button" onClick={() => onOpen(kind)} className="group flex min-h-12 w-full items-center gap-3 text-left">
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-accent" />
                <span className="min-w-0 flex-1 underline-offset-3 group-hover:underline">{name}</span>
                <span className="shrink-0 text-sm text-muted tabular-nums">{label(date)}</span>
                <ChevronRight size={18} aria-hidden="true" className="-mr-1 shrink-0 text-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {loading ? <p role="status" className="mt-2 text-sm text-muted">確認中…</p>
        : failed ? <p role="alert" className="mt-2 text-sm text-muted">確認できないものがありました。</p>
        : fresh.length === 0 && <p className="mt-2 text-sm text-muted">新着はありません。</p>}
    </section>
  );
}
