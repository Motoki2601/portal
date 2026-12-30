import type { WishItem } from '../types';
import { ExternalLink } from 'lucide-react';
import { isClosed, statusOf, STATUS_LABELS } from '../wishStatus';
import CollectionCard from './CollectionCard';

const yen = (price: number) => `¥${price.toLocaleString()}`;

export default function ItemCard({ item }: { item: WishItem }) {
  const done = isClosed(item);
  const status = STATUS_LABELS[statusOf(item)];
  const facts = [{ label: '欲しい理由', text: item.why }, { label: '次にすること', text: item.next }].filter(fact => fact.text);
  const candidates = item.candidates ?? [];
  return (
    <CollectionCard
      name={item.name}
      rank={item.rank}
      rankLabel="優先度"
      price={item.price > 0 ? yen(item.price) : undefined}
      tags={item.tags}
      url={item.url}
      linkLabel="商品ページを開く"
      notes={[{ label: 'メモ', text: item.memo }]}
      done={done}
      doneLabel={status}
      badge={done ? undefined : status}
    >
      {facts.length > 0 && (
        <dl className="mt-3 space-y-2 text-sm">
          {facts.map(({ label, text }) => (
            <div key={label}>
              <dt className="font-bold">{label}</dt>
              <dd className="leading-relaxed whitespace-pre-wrap wrap-anywhere">{text}</dd>
            </div>
          ))}
        </dl>
      )}
      {candidates.length > 0 && (
        <ul aria-label={`${item.name}の候補`} className="mt-3 divide-y divide-line border-y border-line text-sm">
          {candidates.map((candidate, index) => (
            <li key={index} className="flex items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="wrap-anywhere">{candidate.name}</p>
                <p className="text-xs text-muted tabular-nums">{candidate.price > 0 ? yen(candidate.price) : '値段未定'}（{candidate.checkedOn}確認）</p>
              </div>
              {candidate.url && (
                <a href={candidate.url} target="_blank" rel="noopener noreferrer" className="icon-btn shrink-0" aria-label={`${candidate.name}：商品ページを開く`} title="商品ページを開く">
                  <ExternalLink size={18} />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </CollectionCard>
  );
}
