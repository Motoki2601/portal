import { useState } from 'react';
import type { User } from 'firebase/auth';
import { useCollection } from './hooks/useCollection';
import { saveItems, saveRecipes, subscribeItems, subscribeRecipes } from './storage';
import type { RecipeItem, WishItem } from './types';

// 一時的な書き出し。Lifeへの移行が済んだら、このファイルごと外す。
// 移行前後を照合できるよう、保存されている項目を加工せずに出す。
export default function ListExport({ user }: { user: User }) {
  const wishlist = useCollection<WishItem>(user.uid, subscribeItems, saveItems);
  const recipes = useCollection<RecipeItem>(user.uid, subscribeRecipes, saveRecipes);
  const [message, setMessage] = useState('');
  const ready = wishlist.ready && recipes.ready;
  const content = () => JSON.stringify({ exportedAt: new Date().toISOString(), wishlist: wishlist.items, recipes: recipes.items }, null, 2) + '\n';

  const download = () => {
    const url = URL.createObjectURL(new Blob([content()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'portal-lists.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setMessage('ファイルの保存を始めました。');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content());
      setMessage('コピーしました。');
    } catch {
      setMessage('コピーできませんでした。ファイルに保存してください。');
    }
  };

  return (
    <section aria-labelledby="list-export" className="panel mt-4 p-5 sm:mt-6 sm:px-6">
      <h2 id="list-export" className="font-bold">リストの書き出し（移行用）</h2>
      <p className="mt-1 text-sm text-muted">
        {ready ? `欲しいもの ${wishlist.items.length}件、料理 ${recipes.items.length}件（購入済み・作った分を含む）` : 'サーバーから読み込めると、書き出せます。'}
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" onClick={download} disabled={!ready} className="btn btn-outline">ファイルに保存</button>
        <button type="button" onClick={() => void copy()} disabled={!ready} className="btn btn-outline">コピー</button>
      </div>
      <p role="status" className="mt-2 min-h-5 text-sm">{message}</p>
    </section>
  );
}
