import type { ReactNode } from 'react';
import { signOut } from 'firebase/auth';
import { BookOpen, ChefHat, House, LogOut, ShoppingBag } from 'lucide-react';
import { auth } from '../firebase';
import type { View } from '../types';

const places = [
  { view: 'portal', tone: 'home', label: 'ホーム', Icon: House },
  { view: 'wishlist', tone: 'wishlist', label: '欲しいもの', Icon: ShoppingBag },
  { view: 'recipes', tone: 'recipes', label: '料理', Icon: ChefHat },
  { view: 'reading-shelf', tone: 'reading-shelf', label: '読書棚', Icon: BookOpen },
] as const;

interface Props {
  view: View;
  onNavigate: (view: View) => void;
  children: ReactNode;
}

export default function Shell({ view, onNavigate, children }: Props) {
  return (
    <div data-tone={places.find(place => place.view === view)?.tone} className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <p className="font-bold tracking-tight sm:max-md:invisible"><span aria-hidden="true">✦ </span>マイポータル</p>
        <button type="button" onClick={() => signOut(auth)} className="icon-btn -mr-2" aria-label="ログアウト" title="ログアウト">
          <LogOut size={18} />
        </button>
      </header>

      {/* スマホでは画面下、広い画面では上部中央に置く */}
      <nav
        aria-label="メニュー"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] sm:inset-x-auto sm:top-2 sm:bottom-auto sm:left-1/2 sm:-translate-x-1/2 sm:rounded-2xl sm:border sm:p-1"
      >
        <ul className="grid grid-cols-4 sm:flex sm:gap-1">
          {places.map(({ view: target, tone, label, Icon }) => {
            const current = target === view;
            return (
              <li key={target} data-tone={tone}>
                <button
                  type="button"
                  onClick={() => onNavigate(target)}
                  aria-current={current ? 'page' : undefined}
                  className={`flex w-full flex-col items-center gap-0.5 pt-2 pb-1.5 text-xs whitespace-nowrap transition-colors sm:flex-row sm:gap-2 sm:rounded-xl sm:px-3.5 sm:py-2 sm:text-sm ${
                    current ? 'font-bold text-tone-deep sm:bg-tone sm:text-on-tone' : 'text-muted hover:text-ink sm:hover:bg-tone-soft'
                  }`}
                >
                  <span className={`flex h-7 w-14 items-center justify-center rounded-full sm:size-auto sm:bg-transparent ${current ? 'bg-tone text-on-tone' : ''}`}>
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  {label}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <main className="mx-auto max-w-5xl px-4 pt-1 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-5 sm:pt-4 sm:pb-16">
        {children}
      </main>
    </div>
  );
}
