import { useState, useMemo } from 'react';
import type { User } from 'firebase/auth';
import { subscribeRecipes, saveRecipes } from './storage';
import type { RecipeItem, RecipeSortKey } from './types';
import { useCollection } from './hooks/useCollection';
import CollectionPage from './components/CollectionPage';
import RecipeCard from './components/RecipeCard';
import RecipeModal from './components/RecipeModal';
import FilterBar from './components/FilterBar';

const SORT_OPTIONS: { value: RecipeSortKey; label: string }[] = [
  { value: 'rank', label: '作りたい度順' },
  { value: 'createdAt', label: '追加順' },
];

interface Props {
  user: User;
}

export default function RecipePage({ user }: Props) {
  const { items, upsert, remove, update, saveError, ready, loadError } = useCollection<RecipeItem>(user.uid, subscribeRecipes, saveRecipes);
  const [editItem, setEditItem] = useState<RecipeItem | null>(null);
  const [showModal, setShowModal] = useState(false);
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

  const openAdd = () => { setEditItem(null); setShowModal(true); };
  const openEdit = (item: RecipeItem) => { setEditItem(item); setShowModal(true); };
  const closeModal = () => { setShowModal(false); setEditItem(null); };

  const handleSave = async (data: Omit<RecipeItem, 'id' | 'createdAt' | 'updatedAt'>) => {
    const saved = await upsert(data, editItem);
    if (saved) closeModal();
    return saved;
  };

  const handleToggleCooked = (id: string) => {
    const item = items.find(i => i.id === id);
    if (item) update(id, { cooked: !item.cooked });
  };

  return (
    <CollectionPage
      title="作ってみたい料理"
      itemCount={filtered.length}
      totalCount={items.length}
      onAdd={openAdd}
      saveError={saveError}
      ready={ready}
      loadError={loadError}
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
      modal={showModal && (
        <RecipeModal key={editItem?.id ?? 'new'} item={editItem} onSave={handleSave} onClose={closeModal} />
      )}
    >
      <div className="grid items-start gap-3 md:grid-cols-2">
        {filtered.map(item => (
          <RecipeCard
            key={item.id}
            item={item}
            onEdit={openEdit}
            onDelete={remove}
            onToggleCooked={handleToggleCooked}
          />
        ))}
      </div>
    </CollectionPage>
  );
}
