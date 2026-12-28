import type { ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { BookOpen, ChefHat, ChevronRight, ShoppingBag, Sparkles } from 'lucide-react';
import ListExport from './ListExport';
import Schedule from './Schedule';
import Supplies from './Supplies';
import { useCollection } from './hooks/useCollection';
import { parseReadingLog, type ReadingBook } from './readingLog';
import { saveItems, saveRecipes, subscribeItems, subscribeRecipes } from './storage';
import type { RecipeItem, Update, View, WishItem } from './types';
import { useApi } from './useApi';

interface TileProps {
  title: string;
  icon: ReactNode;
  count?: string;
  onOpen: () => void;
  className?: string;
  children?: ReactNode;
}

function Tile({ title, icon, count, onOpen, className = '', children }: TileProps) {
  return (
    <button type="button" onClick={onOpen}
      className={`panel group flex flex-col overflow-hidden p-4 text-left hover:border-ink sm:p-5 ${className}`}>
      <span className="flex w-full items-center gap-2 text-accent">
        {icon}
        <span className="min-w-0 flex-1 leading-normal font-bold underline-offset-3 group-hover:underline">{title}</span>
        <ChevronRight size={18} aria-hidden="true" className="-mr-1 shrink-0" />
      </span>
      <span className="mt-1 min-h-9 text-2xl leading-normal font-bold tabular-nums">{count}</span>
      {children}
    </button>
  );
}

function readBooks(content: string | undefined): ReadingBook[] {
  if (!content) return [];
  try {
    return parseReadingLog(content);
  } catch {
    return []; // 形式の誤りは読書棚を開いたときに案内する
  }
}

export default function Portal({ user, onOpen }: { user: User; onOpen: (view: View) => void }) {
  const wishlist = useCollection<WishItem>(user.uid, subscribeItems, saveItems);
  const recipes = useCollection<RecipeItem>(user.uid, subscribeRecipes, saveRecipes);
  const { data: reading } = useApi<{ content: string }>(user, '/life/reading');
  const { data: updates } = useApi<{ items: Update[] }>(user, '/life/updates');

  const wanted = wishlist.items.filter(item => !item.purchased);
  const uncooked = recipes.items.filter(item => !item.cooked);
  const books = readBooks(reading?.content);
  const finished = books.filter(book => book.status === '読み終わった');

  return (
    <>
      <h1 className="sr-only">ホーム</h1>
      <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-2 lg:pt-4">
        <Schedule user={user} />

        <div className="grid grid-cols-2 gap-4 sm:gap-6">
          <Tile title="欲しいもの" icon={<ShoppingBag size={20} className="max-sm:hidden" aria-hidden="true" />}
            count={wishlist.ready ? `${wanted.length}件` : undefined} onOpen={() => onOpen('wishlist')} />
          <Tile title="作りたい料理" icon={<ChefHat size={20} className="max-sm:hidden" aria-hidden="true" />}
            count={recipes.ready ? `${uncooked.length}件` : undefined} onOpen={() => onOpen('recipes')} />
          <Tile title="読書棚" icon={<BookOpen size={20} className="max-sm:hidden" aria-hidden="true" />} className="col-span-2"
            count={books.length > 0 ? `読了 ${finished.length}冊` : undefined} onOpen={() => onOpen('reading-shelf')}>
            {books.length > 0 && <span className="text-sm text-muted tabular-nums">読みたい {books.length - finished.length}冊</span>}
          </Tile>
          <Supplies user={user} />
          <button type="button" onClick={() => onOpen('updates')}
            className="panel group col-span-2 p-4 text-left hover:border-ink sm:p-5">
            <span className="flex items-center gap-2 text-accent">
              <Sparkles size={20} className="max-sm:hidden" aria-hidden="true" />
              <span className="min-w-0 flex-1 leading-normal font-bold underline-offset-3 group-hover:underline">アップデート状況</span>
              <ChevronRight size={18} aria-hidden="true" className="-mr-1 shrink-0" />
            </span>
            {updates?.items.slice(0, 3).map(item => (
              <span key={item.date + item.title} className="mt-1.5 flex gap-3 text-sm leading-snug text-muted">
                <span className="shrink-0 tabular-nums">{item.date.slice(5).split('-').map(Number).join('/')}</span>
                <span className="min-w-0 wrap-anywhere">{item.title}</span>
              </span>
            ))}
          </button>
        </div>
      </div>
      <ListExport wishlist={wishlist} recipes={recipes} />
    </>
  );
}
