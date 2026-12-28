import { useState } from 'react';
import type { RecipeItem } from '../types';
import { CheckField, Field, RankField, TagField } from './FormFields';
import FormModal from './FormModal';

interface Props {
  item?: RecipeItem | null;
  onSave: (data: Omit<RecipeItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  onClose: () => void;
}

export default function RecipeModal({ item, onSave, onClose }: Props) {
  const [name, setName] = useState(item?.name ?? '');
  const [url, setUrl] = useState(item?.url ?? '');
  const [tags, setTags] = useState<string[]>(item?.tags ?? []);
  const [rank, setRank] = useState(item?.rank ?? 3);
  const [ingredients, setIngredients] = useState(item?.ingredients ?? '');
  const [memo, setMemo] = useState(item?.memo ?? '');
  const [cooked, setCooked] = useState(item?.cooked ?? false);

  const save = async () => {
    if (!name.trim()) return;
    await onSave({
      name: name.trim(),
      url: url.trim(),
      tags,
      rank,
      ingredients: ingredients.trim(),
      memo: memo.trim(),
      cooked,
    });
  };

  return (
    <FormModal title={item ? '料理を編集' : '料理を追加'} submitLabel={item ? '保存' : '追加'} onSubmit={save} onClose={onClose}>
      <Field label="料理名" required>
        <input required value={name} onChange={e => setName(e.target.value)} placeholder="例: 麻婆豆腐" className="field" />
      </Field>
      <RankField label="作りたい度" value={rank} onChange={setRank} />
      <Field label="レシピのURL">
        <input type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://..." className="field" />
      </Field>
      <TagField tags={tags} onChange={setTags} />
      <Field label="材料">
        <textarea value={ingredients} onChange={e => setIngredients(e.target.value)} rows={3} placeholder="必要な材料など" className="field resize-none" />
      </Field>
      <Field label="メモ">
        <textarea value={memo} onChange={e => setMemo(e.target.value)} rows={3} placeholder="気になる点、アレンジなど" className="field resize-none" />
      </Field>
      <CheckField label="作った済みにする" checked={cooked} onChange={setCooked} />
    </FormModal>
  );
}
