import { Star } from 'lucide-react';

export default function Rank({ label, value }: { label: string; value: number }) {
  return (
    <span role="img" aria-label={`${label} 5段階中${value}`} className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map(n => (
        <Star key={n} size={15} aria-hidden="true" className={n <= value ? 'fill-current text-tone-deep' : 'text-muted/50'} />
      ))}
    </span>
  );
}
