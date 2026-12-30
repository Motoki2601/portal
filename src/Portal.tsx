import type { User } from 'firebase/auth';
import { Wallet, ChartLine, ChevronRight, Newspaper, Sparkles } from 'lucide-react';
import Schedule from './Schedule';
import Supplies from './Supplies';
import type { Update, View } from './types';
import { useApi } from './useApi';

// メニューにある画面への入口はここに置かない。ホームには、ここでしか見られないものだけを出す。
export default function Portal({ user, onOpen }: { user: User; onOpen: (view: View) => void }) {
  const { data: updates } = useApi<{ items: Update[] }>(user, '/life/updates');

  return (
    <>
      <h1 className="sr-only">ホーム</h1>
      <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-2 lg:pt-4">
        <Schedule user={user} />

        <div className="grid gap-4 sm:gap-6">
          <Supplies user={user} />
          <button type="button" onClick={() => onOpen('updates')}
            className="panel group p-5 text-left hover:border-ink sm:px-6">
            <span className="flex items-center gap-2 text-accent">
              <Sparkles size={20} className="max-sm:hidden" aria-hidden="true" />
              <span className="min-w-0 flex-1 leading-normal font-bold underline-offset-3 group-hover:underline">アップデート状況</span>
              <ChevronRight size={18} aria-hidden="true" className="-mr-1 shrink-0" />
            </span>
            {updates?.items.slice(0, 3).map(item => (
              <span key={item.date + item.title} className="mt-1.5 flex gap-3 text-sm leading-snug text-muted">
                <span className="shrink-0 tabular-nums">{item.date.slice(5).split('-').map(Number).join('/')}</span>
                <span className="min-w-0 wrap-anywhere">{item.title}</span>
              </span>
            ))}
          </button>
          <button type="button" onClick={() => onOpen('news')}
            className="panel group flex items-center gap-2 p-5 text-left text-accent hover:border-ink sm:px-6">
            <Newspaper size={20} className="max-sm:hidden" aria-hidden="true" />
            <span className="min-w-0 flex-1 leading-normal font-bold underline-offset-3 group-hover:underline">ニュース</span>
            <ChevronRight size={18} aria-hidden="true" className="-mr-1 shrink-0" />
          </button>
          <button type="button" onClick={() => onOpen('insights')}
            className="panel group flex items-center gap-2 p-5 text-left text-accent hover:border-ink sm:px-6">
            <ChartLine size={20} className="max-sm:hidden" aria-hidden="true" />
            <span className="min-w-0 flex-1 leading-normal font-bold underline-offset-3 group-hover:underline">使い方の振り返り</span>
            <ChevronRight size={18} aria-hidden="true" className="-mr-1 shrink-0" />
          </button>
          <button type="button" onClick={() => onOpen('expenses')}
            className="panel group flex items-center gap-2 p-5 text-left text-accent hover:border-ink sm:px-6">
            <Wallet size={20} className="max-sm:hidden" aria-hidden="true" />
            <span className="min-w-0 flex-1 leading-normal font-bold underline-offset-3 group-hover:underline">家計レポート</span>
            <ChevronRight size={18} aria-hidden="true" className="-mr-1 shrink-0" />
          </button>
        </div>
      </div>
    </>
  );
}
