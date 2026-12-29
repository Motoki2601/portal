import { useState } from 'react';
import type { User } from 'firebase/auth';
import RecipePage from './RecipePage';
import AlcoholPage from './AlcoholPage';

const TABS = [{ id: 'food', label: '食事' }, { id: 'alcohol', label: 'お酒' }] as const;

export default function FoodPage({ user }: { user: User }) {
  // Coming back from another screen to an open record shows the drinks again.
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>(() => (history.state?.item ? 'alcohol' : 'food'));

  return (
    <div>
      <div className="flex gap-2 border-b border-line">
        {TABS.map(({ id, label }) => (
          <button key={id} type="button" onClick={() => setTab(id)} aria-pressed={tab === id}
            className={`min-h-12 border-b-4 px-4 ${tab === id ? 'border-accent font-bold text-accent' : 'border-transparent text-muted'}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'food' ? <RecipePage user={user} /> : <AlcoholPage user={user} />}
    </div>
  );
}
