import { useState, useMemo } from 'react';
import type { User } from 'firebase/auth';
import type { WishItem, SortKey } from './types';
import { useApi } from './useApi';
import CollectionPage from './components/CollectionPage';
import ItemCard from './components/ItemCard';
import FilterBar from './components/FilterBar';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'rank', label: '優先度順' },
  { value: 'price_asc', label: '価格：安い順' },
  { value: 'price_desc', label: '価格：高い順' },
  { value: 'createdAt', label: '追加順' },
];

interface Props {
  user: User;
}

export default function WishlistPage({ user }: Props) {
  const { data, failed } = useApi<{ items: WishItem[] }>(user, '/life/wishlist');
  const items = useMemo(() => data?.items ?? [], [data]);
  const [selectedTag, setSelectedTag] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [showPurchased, setShowPurchased] = useState(false);

  const tags = useMemo(() => [...new Set(items.flatMap(i => i.tags))].sort(), [items]);

  const filtered = useMemo(() => {
    let list = items;
    if (!showPurchased) list = list.filter(i => !i.purchased);
    if (selectedTag) list = list.filter(i => i.tags.includes(selectedTag));
    return [...list].sort((a, b) => {
      if (sortKey === 'rank') return b.rank - a.rank;
      if (sortKey === 'price_asc') return a.price - b.price;
      if (sortKey === 'price_desc') return b.price - a.price;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [items, selectedTag, sortKey, showPurchased]);

  const totalPrice = filtered
    .filter(i => !i.purchased && i.price > 0)
    .reduce((sum, i) => sum + i.price, 0);

  return (
    <CollectionPage
      title="欲しいものリスト"
      itemCount={filtered.length}
      totalCount={items.length}
      ready={data !== null}
      failed={failed}
      filterBar={
        <FilterBar
          tags={tags}
          selectedTag={selectedTag}
          sortOptions={SORT_OPTIONS}
          sortKey={sortKey}
          doneLabel="購入済みも表示"
          showDone={showPurchased}
          onTagChange={setSelectedTag}
          onSortChange={setSortKey}
          onShowDoneChange={setShowPurchased}
        />
      }
      summary={totalPrice > 0 && `合計 ¥${totalPrice.toLocaleString()}`}
    >
      <div className="grid items-start gap-4 md:grid-cols-2">
        {filtered.map(item => <ItemCard key={item.id} item={item} />)}
      </div>
    </CollectionPage>
  );
}
