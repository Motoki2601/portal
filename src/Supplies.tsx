import type { User } from 'firebase/auth';
import { useApi } from './useApi';
import StaleNotice from './components/StaleNotice';

interface Supply { name: string; date: string; daysLeft: number; confidence: 'medium' | 'high' }
interface Result { estimatedOn: string; items: Supply[] }

export default function Supplies({ user }: { user: User }) {
  const { data: result, failed } = useApi<Result>(user, '/life/supplies');

  return (
    <section aria-labelledby="supplies" className="panel p-5 sm:px-6">
      <h2 id="supplies" className="font-bold">補充が近い消耗品</h2>
      {!result ? (
        <p role={failed ? 'alert' : 'status'} className="mt-2 text-sm text-muted">
          {failed ? '取得できませんでした。' : '読み込み中…'}
        </p>
      ) : (
        <>
          {failed && <StaleNotice className="mt-2 text-sm text-muted" />}
          {result.items.length === 0 ? (
            <p className="mt-2 text-sm text-muted">2週間以内の予測はありません。</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {result.items.map(item => (
                <li key={item.name} className="flex justify-between gap-4 py-2.5">
                  <span className="min-w-0 wrap-anywhere">{item.name}</span>
                  <span className={`shrink-0 tabular-nums ${item.daysLeft <= 3 ? 'font-bold text-accent' : 'text-muted'}`}>
                    {item.daysLeft < 0 ? '予測日を過ぎています' : item.daysLeft === 0 ? '今日' : `あと${item.daysLeft}日`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted">購入履歴からの推定（{result.estimatedOn} 時点）</p>
        </>
      )}
    </section>
  );
}
