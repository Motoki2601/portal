import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import RecipePage from './RecipePage';
import AlcoholPage from './AlcoholPage';

const TABS = [{ id: 'food', label: '食事' }, { id: 'alcohol', label: 'お酒' }] as const;

type Tab = (typeof TABS)[number]['id'];

export default function FoodPage({ user }: { user: User }) {
  // The tab is kept in the history entry, so that back and forward restore the same screen.
  const [tab, setTab] = useState<Tab>(() => history.state?.tab ?? 'food');
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => setTab(event.state?.tab ?? 'food');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const select = (next: Tab) => {
    history.replaceState({ ...history.state, tab: next }, '');
    setTab(next);
  };

  return (
    <div>
      <div className="flex gap-2 border-b border-line">
        {TABS.map(({ id, label }) => (
          <button key={id} type="button" onClick={() => select(id)} aria-pressed={tab === id}
            className={`min-h-12 border-b-4 px-4 ${tab === id ? 'border-accent font-bold text-accent' : 'border-transparent text-muted'}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'food' ? <RecipePage user={user} /> : <AlcoholPage user={user} />}
    </div>
  );
}
