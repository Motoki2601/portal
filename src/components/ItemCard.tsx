import type { WishItem } from '../types';
import CollectionCard from './CollectionCard';

interface Props {
  item: WishItem;
  onEdit: (item: WishItem) => void;
  onDelete: (id: string) => void;
  onTogglePurchased: (id: string) => void;
}

export default function ItemCard({ item, onEdit, onDelete, onTogglePurchased }: Props) {
  return (
    <CollectionCard
      name={item.name}
      rank={item.rank}
      rankLabel="優先度"
      price={item.price > 0 ? `¥${item.price.toLocaleString()}` : undefined}
      tags={item.tags}
      url={item.url}
      linkLabel="商品ページを開く"
      notes={[{ label: 'メモ', text: item.memo }]}
      done={item.purchased}
      doneLabel="購入済み"
      onToggleDone={() => onTogglePurchased(item.id)}
      onEdit={() => onEdit(item)}
      onDelete={() => onDelete(item.id)}
    />
  );
}
