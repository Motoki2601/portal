import type { ReactNode } from 'react';
import { BookOpen, CalendarDays, ChartColumn, List, LogOut } from 'lucide-react';
import { MENUS, menuOf } from '../menu';
import type { View } from '../types';

const icons = { today: CalendarDays, read: BookOpen, review: ChartColumn, list: List };

interface Props {
  view: View;
  onNavigate: (view: View) => void;
  onSignOut: () => void;
  children: ReactNode;
}

export default function Shell({ view, onNavigate, onSignOut, children }: Props) {
  // These fill the space between the header and the menu and scroll inside their own page.
  const fill = view === 'news' || view === 'explainers';
  const menu = menuOf(view);
  const sides = 'pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]';
  return (
    <div className={fill ? 'flex h-dvh flex-col' : 'contents'}>
      <header className={`border-b border-line bg-white pt-[env(safe-area-inset-top)] ${sides} sm:sticky sm:top-0 sm:z-40`}>
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-8 px-4 sm:h-16 sm:px-6">
          <p className="font-bold whitespace-nowrap sm:max-md:hidden">PORTAL</p>

          {/* スマホでは画面下、広い画面ではヘッダーの中に置く */}
          <nav
            aria-label="メニュー"
            className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] sm:static sm:h-full sm:border-0 sm:p-0"
          >
            <ul className="grid grid-cols-4 sm:flex sm:h-full">
              {MENUS.map(({ id, label, tabs }) => {
                const current = id === menu.id;
                const Icon = icons[id];
                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(current ? view : tabs[0].view)}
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

      <main className={fill
        ? `mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col ${sides} pb-[calc(4rem+1px+env(safe-area-inset-bottom))] sm:pb-0`
        : `mx-auto max-w-5xl ${sides}`}>
        {menu.tabs.length > 1 && (
          <div role="group" aria-label={menu.label} className="band flex shrink-0 border-b border-line px-2 sm:px-4">
            {menu.tabs.map(tab => (
              <button key={tab.view} type="button" onClick={() => onNavigate(tab.view)} aria-pressed={tab.view === view}
                className={`-mb-px min-h-12 flex-1 border-b-4 text-sm whitespace-nowrap sm:flex-none sm:px-6 sm:text-base ${
                  tab.view === view ? 'border-accent font-bold text-accent' : 'border-transparent text-muted hover:text-ink'
                }`}>
                {tab.label}
              </button>
            ))}
          </div>
        )}
        {fill ? children : <div className="px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-16">{children}</div>}
      </main>
    </div>
  );
}
