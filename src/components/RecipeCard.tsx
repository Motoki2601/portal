import type { RecipeItem } from '../types';
import CollectionCard from './CollectionCard';

export default function RecipeCard({ item }: { item: RecipeItem }) {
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
      doneLabel={item.cooked ? '作った' : undefined}
    />
  );
}
