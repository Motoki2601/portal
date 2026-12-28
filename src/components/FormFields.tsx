import { useId, useState, type ReactNode } from 'react';
import { Plus, Star, X } from 'lucide-react';

export function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold">
        {label}{required && <span className="ml-2 font-medium text-tone-deep">必須</span>}
      </span>
      {children}
    </label>
  );
}

export function TagField({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const id = useId();
  const [input, setInput] = useState('');

  const add = () => {
    const t = input.trim();
    if (t && !tags.includes(t)) onChange([...tags, t]);
    setInput('');
  };

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold">タグ</label>
      <div className="flex gap-2">
        <input
          id={id}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            // 日本語変換を確定するEnterではタグにしない
            if (!e.nativeEvent.isComposing) add();
          }}
          placeholder="入力してEnter"
          className="field"
        />
        <button type="button" onClick={add} className="btn btn-quiet px-3.5" aria-label="タグを追加"><Plus size={18} /></button>
      </div>
      {tags.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {tags.map(t => (
            <li key={t}>
              <button type="button" onClick={() => onChange(tags.filter(x => x !== t))} aria-label={`タグ ${t} を外す`}
                className="flex min-h-9 items-center gap-1.5 rounded-lg bg-tone-soft px-3 text-sm text-tone-deep hover:line-through">
                {t}<X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function RankField({ label, value, onChange }: { label: string; value: number; onChange: (rank: number) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-bold">{label}</legend>
      <div className="-ml-2 flex">
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} type="button" onClick={() => onChange(n)} aria-label={`${label} ${n}`} aria-pressed={value === n}
            className="flex size-11 items-center justify-center rounded-xl hover:bg-tone-soft">
            <Star size={26} aria-hidden="true" className={n <= value ? 'fill-current text-tone-deep' : 'text-muted/50'} />
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function CheckField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="size-5 accent-tone-deep" />
      {label}
    </label>
  );
}
