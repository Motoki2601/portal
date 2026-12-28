interface Props<K extends string> {
  tags: string[];
  selectedTag: string;
  sortOptions: { value: K; label: string }[];
  sortKey: K;
  doneLabel: string;
  showDone: boolean;
  onTagChange: (t: string) => void;
  onSortChange: (s: K) => void;
  onShowDoneChange: (v: boolean) => void;
}

const control = 'min-h-11 min-w-0 rounded-xl bg-white px-3 text-base sm:text-sm';

export default function FilterBar<K extends string>({
  tags, selectedTag, sortOptions, sortKey, doneLabel, showDone,
  onTagChange, onSortChange, onShowDoneChange,
}: Props<K>) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex">
      <select aria-label="タグで絞り込み" value={selectedTag} onChange={e => onTagChange(e.target.value)} className={control}>
        <option value="">すべてのタグ</option>
        {tags.map(t => <option key={t} value={t}>#{t}</option>)}
      </select>
      <select aria-label="並び替え" value={sortKey} onChange={e => onSortChange(e.target.value as K)} className={control}>
        {sortOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      <label className="col-span-2 flex min-h-11 cursor-pointer items-center gap-2 px-1 text-sm sm:px-3">
        <input type="checkbox" checked={showDone} onChange={e => onShowDoneChange(e.target.checked)} className="size-5 accent-tone-deep" />
        {doneLabel}
      </label>
    </div>
  );
}
