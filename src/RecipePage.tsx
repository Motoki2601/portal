import { useState, useMemo } from 'react';
import type { User } from 'firebase/auth';
import type { RecipeItem, RecipeSortKey } from './types';
import { useSavedApi } from './saved';
import CollectionPage from './components/CollectionPage';
import RecipeCard from './components/RecipeCard';
import FilterBar from './components/FilterBar';

const SORT_OPTIONS: { value: RecipeSortKey; label: string }[] = [
  { value: 'rank', label: '作りたい度順' },
  { value: 'createdAt', label: '追加順' },
];

interface Props {
  user: User | null;
}

export default function RecipePage({ user }: Props) {
  const { data, failed, previous } = useSavedApi<{ items: RecipeItem[] }>(user, '/life/recipes');
  const items = useMemo(() => data?.items ?? [], [data]);
  const [selectedTag, setSelectedTag] = useState('');
  const [sortKey, setSortKey] = useState<RecipeSortKey>('rank');
  const [showCooked, setShowCooked] = useState(false);

  const tags = useMemo(() => [...new Set(items.flatMap(i => i.tags))].sort(), [items]);

  const filtered = useMemo(() => {
    let list = items;
    if (!showCooked) list = list.filter(i => !i.cooked);
    if (selectedTag) list = list.filter(i => i.tags.includes(selectedTag));
    return [...list].sort((a, b) => {
      if (sortKey === 'rank') return b.rank - a.rank;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [items, selectedTag, sortKey, showCooked]);

  return (
    <CollectionPage
      title="作ってみたい料理"
      itemCount={filtered.length}
      totalCount={items.length}
      ready={data !== null}
      failed={failed}
      previous={previous}
      filterBar={
        <FilterBar
          tags={tags}
          selectedTag={selectedTag}
          sortOptions={SORT_OPTIONS}
          sortKey={sortKey}
          doneLabel="作った済みも表示"
          showDone={showCooked}
          onTagChange={setSelectedTag}
          onSortChange={setSortKey}
          onShowDoneChange={setShowCooked}
        />
      }
    >
      <div className="grid items-start gap-4 md:grid-cols-2">
        {filtered.map(item => <RecipeCard key={item.id} item={item} />)}
      </div>
    </CollectionPage>
  );
}
