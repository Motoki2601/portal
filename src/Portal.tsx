import type { ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { BookOpen, ChefHat, ChevronRight, ShoppingBag } from 'lucide-react';
import Schedule from './Schedule';
import Supplies from './Supplies';
import { useCollection } from './hooks/useCollection';
import { parseReadingLog, type ReadingBook } from './readingLog';
import { spine } from './spine';
import { saveItems, saveRecipes, subscribeItems, subscribeRecipes } from './storage';
import type { RecipeItem, View, WishItem } from './types';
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

/** 優先度が高い順に2件の名前を出す。 */
function TopNames({ items }: { items: { id: string; name: string; rank: number }[] }) {
  return (
    <span className="mt-2 block w-full text-sm text-muted">
      {[...items].sort((a, b) => b.rank - a.rank).slice(0, 2).map(item => (
        <span key={item.id} className="mt-1 line-clamp-2 leading-snug wrap-anywhere">{item.name}</span>
      ))}
    </span>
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
            count={wishlist.ready ? `${wanted.length}件` : undefined} onOpen={() => onOpen('wishlist')}>
            <TopNames items={wanted} />
          </Tile>
          <Tile title="作りたい料理" icon={<ChefHat size={20} className="max-sm:hidden" aria-hidden="true" />}
            count={recipes.ready ? `${uncooked.length}件` : undefined} onOpen={() => onOpen('recipes')}>
            <TopNames items={uncooked} />
          </Tile>
          <Tile title="読書棚" icon={<BookOpen size={20} className="max-sm:hidden" aria-hidden="true" />} className={`col-span-2 ${finished.length > 0 ? 'pb-0 sm:pb-0' : ''}`}
            count={books.length > 0 ? `読了 ${finished.length}冊` : undefined} onOpen={() => onOpen('reading-shelf')}>
            {finished.length > 0 && (
              <span className="mt-3 flex w-full flex-col items-center gap-0.5">
                {finished.slice(0, 6).map((book, index) => (
                  <span key={index} style={spine(book.title)} className="rounded-xs px-3 py-2 text-sm leading-snug wrap-anywhere">
                    {book.title}
                  </span>
                ))}
              </span>
            )}
          </Tile>
          <Supplies user={user} />
        </div>
      </div>
    </>
  );
}
