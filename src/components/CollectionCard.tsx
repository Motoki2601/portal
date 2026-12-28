import { useState } from 'react';
import { Check, ChevronDown, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import Rank from './Rank';

interface Props {
  name: string;
  rank: number;
  rankLabel: string;
  price?: string;
  tags: string[];
  url: string;
  linkLabel: string;
  notes: { label: string; text: string }[];
  done: boolean;
  doneLabel: string;
  onToggleDone: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export default function CollectionCard({
  name, rank, rankLabel, price, tags, url, linkLabel, notes, done, doneLabel, onToggleDone, onEdit, onDelete,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const filled = notes.filter(note => note.text);

  return (
    <article className={`panel p-5 ${done ? 'bg-subtle' : ''}`}>
      <Rank label={rankLabel} value={rank} />
      <div className="mt-2 flex items-start justify-between gap-4">
        <h2 className={`min-w-0 text-lg leading-snug font-bold wrap-anywhere ${done ? 'text-muted line-through' : ''}`}>{name}</h2>
        {price && <p className="shrink-0 text-lg leading-snug font-bold tabular-nums">{price}</p>}
      </div>
      {tags.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {tags.map(t => <li key={t} className="rounded-sm border border-line px-1.5 text-xs text-muted">#{t}</li>)}
        </ul>
      )}

      {expanded && (
        <dl className="mt-4 space-y-3 text-sm">
          {filled.map(({ label, text }) => (
            <div key={label}>
              <dt className="font-bold">{label}</dt>
              <dd className="mt-0.5 leading-relaxed whitespace-pre-wrap wrap-anywhere">{text}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-y-1">
        <button
          type="button"
          onClick={onToggleDone}
          aria-pressed={done}
          className={`flex min-h-10 items-center gap-2 rounded-lg border px-3 text-sm ${done ? 'border-accent bg-accent text-white' : 'border-edge bg-white hover:bg-subtle'}`}
        >
          <span className={`flex size-5 items-center justify-center rounded-xs border-2 ${done ? 'border-current' : 'border-edge'}`}>
            {done && <Check size={14} strokeWidth={3} aria-hidden="true" />}
          </span>
          {doneLabel}
        </button>
        <div className="-mr-2 flex items-center">
          {filled.length > 0 && (
            <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}
              className="flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm text-muted hover:bg-subtle hover:text-ink">
              メモ<ChevronDown size={16} aria-hidden="true" className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </button>
          )}
          {url && (
            <a href={url} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={`${name}：${linkLabel}`} title={linkLabel}>
              <ExternalLink size={18} />
            </a>
          )}
          <button type="button" onClick={onEdit} className="icon-btn" aria-label={`${name}を編集`} title="編集"><Pencil size={18} /></button>
          <button type="button" onClick={onDelete} className="icon-btn" aria-label={`${name}を削除`} title="削除"><Trash2 size={18} /></button>
        </div>
      </div>
    </article>
  );
}
