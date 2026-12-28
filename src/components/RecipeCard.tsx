import type { RecipeItem } from '../types';
import CollectionCard from './CollectionCard';

interface Props {
  item: RecipeItem;
  onEdit: (item: RecipeItem) => void;
  onDelete: (id: string) => void;
  onToggleCooked: (id: string) => void;
}

export default function RecipeCard({ item, onEdit, onDelete, onToggleCooked }: Props) {
  return (
    <CollectionCard
      name={item.name}
      rank={item.rank}
      rankLabel="作りたい度"
      tags={item.tags}
      url={item.url}
      linkLabel="レシピを開く"
      notes={[{ label: '材料', text: item.ingredients }, { label: 'メモ', text: item.memo }]}
      done={item.cooked}
      doneLabel="作った"
      onToggleDone={() => onToggleCooked(item.id)}
      onEdit={() => onEdit(item)}
      onDelete={() => onDelete(item.id)}
    />
  );
}
