import type { ReactNode } from 'react';
import { BookOpen, ChefHat, House, LogOut, ShoppingBag } from 'lucide-react';
import type { View } from '../types';

const places = [
  { view: 'portal', label: 'ホーム', Icon: House },
  { view: 'wishlist', label: '欲しいもの', Icon: ShoppingBag },
  { view: 'recipes', label: '食事/お酒', Icon: ChefHat },
  { view: 'reading-shelf', label: '読書', Icon: BookOpen },
] as const;

interface Props {
  view: View;
  onNavigate: (view: View) => void;
  onSignOut: () => void;
  children: ReactNode;
}

export default function Shell({ view, onNavigate, onSignOut, children }: Props) {
  return (
    <>
      <header className="border-b border-line bg-white pt-[env(safe-area-inset-top)] sm:sticky sm:top-0 sm:z-40">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-8 px-4 sm:h-16 sm:px-6">
          <p className="font-bold whitespace-nowrap sm:max-md:hidden">マイポータル</p>

          {/* スマホでは画面下、広い画面ではヘッダーの中に置く */}
          <nav
            aria-label="メニュー"
            className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] sm:static sm:h-full sm:border-0 sm:pb-0"
          >
            <ul className="grid grid-cols-4 sm:flex sm:h-full">
              {places.map(({ view: target, label, Icon }) => {
                const current = target === view;
                return (
                  <li key={target}>
                    <button
                      type="button"
                      onClick={() => onNavigate(target)}
                      aria-current={current ? 'page' : undefined}
                      className={`relative flex h-16 w-full flex-col items-center justify-center gap-1 text-xs leading-none whitespace-nowrap hover:bg-subtle sm:h-full sm:flex-row sm:gap-2 sm:px-4 sm:text-base ${
                        current ? 'font-bold text-accent' : 'text-muted hover:text-ink'
                      }`}
                    >
                      {current && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-accent sm:top-auto sm:bottom-0" />}
                      <Icon size={20} aria-hidden="true" />
                      {label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <button type="button" onClick={onSignOut} className="icon-btn -mr-3 ml-auto" aria-label="ログアウト" title="ログアウト">
            <LogOut size={20} />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-16">
        {children}
      </main>
    </>
  );
}
