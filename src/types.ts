export interface WishItem {
  id: string;
  name: string;
  price: number;
  url: string;
  tags: string[];
  rank: number; // 1〜5 (5が最高)
  memo: string;
  purchased: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SortKey = 'rank' | 'price_asc' | 'price_desc' | 'createdAt';

export interface RecipeItem {
  id: string;
  name: string;
  url: string;
  tags: string[];
  rank: number; // 1〜5 (5が最高、作りたい度)
  ingredients: string;
  memo: string;
  cooked: boolean;
  createdAt: string;
  updatedAt: string;
}

export type RecipeSortKey = 'rank' | 'createdAt';

export interface Update {
  date: string;
  area: string;
  title: string;
  summary: string;
  usage: string;
  note?: string;
  sources?: { title: string; url: string }[]; // 画面がAPIより先に公開された間は届かない
}

export type View = 'today' | 'news' | 'updates' | 'expenses' | 'insights' | 'wishlist' | 'food' | 'alcohol' | 'reading';
