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

export default function FilterBar<K extends string>({
  tags, selectedTag, sortOptions, sortKey, doneLabel, showDone,
  onTagChange, onSortChange, onShowDoneChange,
}: Props<K>) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-1 sm:flex">
      <select aria-label="タグで絞り込み" value={selectedTag} onChange={e => onTagChange(e.target.value)} className="field sm:w-fit">
        <option value="">すべてのタグ</option>
        {tags.map(t => <option key={t} value={t}>#{t}</option>)}
      </select>
      <select aria-label="並び替え" value={sortKey} onChange={e => onSortChange(e.target.value as K)} className="field sm:w-fit">
        {sortOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      <label className="col-span-2 flex min-h-11 cursor-pointer items-center gap-2 sm:px-3">
        <input type="checkbox" checked={showDone} onChange={e => onShowDoneChange(e.target.checked)} className="check" />
        {doneLabel}
      </label>
    </div>
  );
}
