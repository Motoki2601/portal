import { useState } from 'react';
import type { WishItem } from '../types';
import { CheckField, Field, RankField, TagField } from './FormFields';
import FormModal from './FormModal';

interface Props {
  item?: WishItem | null;
  onSave: (data: Omit<WishItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  onClose: () => void;
}

export default function ItemModal({ item, onSave, onClose }: Props) {
  const [name, setName] = useState(item?.name ?? '');
  const [price, setPrice] = useState(item ? String(item.price) : '');
  const [url, setUrl] = useState(item?.url ?? '');
  const [tags, setTags] = useState<string[]>(item?.tags ?? []);
  const [rank, setRank] = useState(item?.rank ?? 3);
  const [memo, setMemo] = useState(item?.memo ?? '');
  const [purchased, setPurchased] = useState(item?.purchased ?? false);

  const save = async () => {
    if (!name.trim()) return;
    await onSave({
      name: name.trim(),
      price: parseFloat(price) || 0,
      url: url.trim(),
      tags,
      rank,
      memo: memo.trim(),
      purchased,
    });
  };

  return (
    <FormModal title={item ? '欲しいものを編集' : '欲しいものを追加'} submitLabel={item ? '保存' : '追加'} onSubmit={save} onClose={onClose}>
      <Field label="名前" required>
        <input required value={name} onChange={e => setName(e.target.value)} placeholder="例: Sony WH-1000XM5" className="field" />
      </Field>
      <Field label="値段（円）">
        <input type="number" min="0" value={price} onChange={e => setPrice(e.target.value)} placeholder="例: 39800" className="field" />
      </Field>
      <RankField label="優先度" value={rank} onChange={setRank} />
      <Field label="商品ページのURL">
        <input type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://..." className="field" />
      </Field>
      <TagField tags={tags} onChange={setTags} />
      <Field label="メモ">
        <textarea value={memo} onChange={e => setMemo(e.target.value)} rows={3} placeholder="気になる点、比較メモなど" className="field resize-none" />
      </Field>
      <CheckField label="購入済みにする" checked={purchased} onChange={setPurchased} />
    </FormModal>
  );
}
