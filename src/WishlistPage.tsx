import { useState, useMemo } from 'react';
import type { User } from 'firebase/auth';
import type { WishItem, SortKey } from './types';
import { useApi } from './useApi';
import CollectionPage from './components/CollectionPage';
import ItemCard from './components/ItemCard';
import FilterBar from './components/FilterBar';
import { isClosed } from './wishStatus';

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
    if (!showPurchased) list = list.filter(i => !isClosed(i));
    if (selectedTag) list = list.filter(i => i.tags.includes(selectedTag));
    return [...list].sort((a, b) => {
      if (sortKey === 'rank') return b.rank - a.rank;
      if (sortKey === 'price_asc') return Number(a.price === 0) - Number(b.price === 0) || a.price - b.price; // 値段未定は最後
      if (sortKey === 'price_desc') return b.price - a.price;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [items, selectedTag, sortKey, showPurchased]);

  const open = filtered.filter(i => !isClosed(i));
  const totalPrice = open.reduce((sum, i) => sum + i.price, 0);
  const unpriced = open.filter(i => i.price === 0).length;
  const summary = [totalPrice > 0 && `合計 ¥${totalPrice.toLocaleString()}`, unpriced > 0 && `値段未定 ${unpriced}件`].filter(Boolean).join('、');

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
          doneLabel="「買った・やめた」を表示"
          showDone={showPurchased}
          onTagChange={setSelectedTag}
          onSortChange={setSortKey}
          onShowDoneChange={setShowPurchased}
        />
      }
      summary={summary}
    >
      <div className="grid items-start gap-4 md:grid-cols-2">
        {filtered.map(item => <ItemCard key={item.id} item={item} />)}
      </div>
    </CollectionPage>
  );
}
