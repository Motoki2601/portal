import type { User } from 'firebase/auth';
import { useApi } from './useApi';

interface Supply { name: string; date: string; daysLeft: number; confidence: 'medium' | 'high' }
interface Result { estimatedOn: string; items: Supply[] }

export default function Supplies({ user }: { user: User }) {
  const { data: result, failed } = useApi<Result>(user, '/life/supplies');

  return (
    <section aria-labelledby="supplies" className="rounded-2xl border border-indigo-100/60 bg-white/90 px-5 py-4 shadow-sm">
      <h2 id="supplies" className="font-semibold text-slate-700">補充が近い消耗品</h2>
      {!result ? (
        <p role={failed ? 'alert' : 'status'} className="mt-2 text-sm text-slate-500">
          {failed ? '取得できませんでした。' : '読み込み中…'}
        </p>
      ) : (
        <>
          {result.items.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">2週間以内の予測はありません。</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100">
              {result.items.map(item => (
                <li key={item.name} className="flex justify-between gap-4 py-2 text-sm">
                  <span className="min-w-0 text-slate-700 wrap-anywhere">{item.name}</span>
                  <span className="shrink-0 tabular-nums text-slate-500">
                    {item.daysLeft < 0 ? '予測日を過ぎています' : item.daysLeft === 0 ? '今日' : `あと${item.daysLeft}日`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-400">購入履歴からの推定（{result.estimatedOn} 時点）</p>
        </>
      )}
    </section>
  );
}
