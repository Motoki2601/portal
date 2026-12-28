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
  tone: string;
  title: string;
  icon: ReactNode;
  count?: string;
  onOpen: () => void;
  className?: string;
  children?: ReactNode;
}

function Tile({ tone, title, icon, count, onOpen, className = '', children }: TileProps) {
  return (
    <button type="button" data-tone={tone} onClick={onOpen}
      className={`group flex flex-col overflow-hidden rounded-3xl bg-tone p-5 text-left text-on-tone transition-[filter] hover:brightness-105 ${className}`}>
      <span className="flex w-full items-center justify-between">
        {icon}
        <ChevronRight size={20} aria-hidden="true" className="transition-transform group-hover:translate-x-1" />
      </span>
      <span className="mt-3 flex w-full flex-col sm:flex-row sm:items-baseline sm:justify-between">
        <span className="text-lg leading-snug font-bold">{title}</span>
        {count && <span className="text-sm tabular-nums">{count}</span>}
      </span>
      {children}
    </button>
  );
}

/** 優先度が高い順に2件の名前を出す。 */
function TopNames({ items }: { items: { id: string; name: string; rank: number }[] }) {
  return (
    <span className="mt-auto block w-full pt-4 text-sm leading-relaxed">
      {[...items].sort((a, b) => b.rank - a.rank).slice(0, 2).map(item => (
        <span key={item.id} className="block truncate">{item.name}</span>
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
      <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-2">
        <Schedule user={user} />

        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Tile tone="wishlist" title="欲しいもの" icon={<ShoppingBag size={24} aria-hidden="true" />}
            count={wishlist.ready ? `${wanted.length}件` : undefined} onOpen={() => onOpen('wishlist')}>
            <TopNames items={wanted} />
          </Tile>
          <Tile tone="recipes" title="作りたい料理" icon={<ChefHat size={24} aria-hidden="true" />}
            count={recipes.ready ? `${uncooked.length}件` : undefined} onOpen={() => onOpen('recipes')}>
            <TopNames items={uncooked} />
          </Tile>
          <Tile tone="reading-shelf" title="読書棚" icon={<BookOpen size={24} aria-hidden="true" />} className={`col-span-2 ${finished.length > 0 ? 'pb-0' : ''}`}
            count={books.length > 0 ? `読了 ${finished.length}冊` : undefined} onOpen={() => onOpen('reading-shelf')}>
            {finished.length > 0 && (
              <span aria-hidden="true" className="mt-4 flex h-36 w-full items-end gap-1 overflow-hidden">
                {finished.slice(0, 16).map((book, index) => (
                  <span key={index} style={spine(book.title)}
                    className="w-8 shrink-0 overflow-hidden rounded-t-sm pt-3 text-xs leading-8 text-ellipsis whitespace-nowrap [writing-mode:vertical-rl]">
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
