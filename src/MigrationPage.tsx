import { useState, useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { wishlistStorage, recipeStorage, bookStorage } from './storage';
import type { WishItem, RecipeItem, BookItem } from './types';

// Temporary: remove this page, firebase.ts and the firebase dependency once the
// existing lists have been moved. Firebase is read only and never changed here.
export default function MigrationPage({ onBack }: { onBack: () => void }) {
  const [legacySource, setLegacySource] = useState<typeof import('./firebase') | null>(null);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<string[]>([]);
  const [error, setError] = useState('');

  // Load before the tap: Safari may block a popup opened after waiting for a download.
  useEffect(() => {
    import('./firebase').then(setLegacySource, () => setError('読み込めませんでした。通信状況を確認して開き直してください。'));
  }, []);

  async function migrate() {
    if (!legacySource) return;
    setBusy(true);
    setResults([]);
    setError('');
    try {
      const legacy = await legacySource.readLegacyLists();
      const report = async (label: string, items: unknown[] | null, run: () => Promise<boolean>) => {
        const result = !items?.length ? 'Firebaseにデータなし'
          : await run() ? `${items.length}件を移行しました`
            : 'GitHubに既にあるため変更していません';
        setResults(previous => [...previous, `${label}: ${result}`]);
      };
      await report('欲しいもの', legacy.wishlist, () => wishlistStorage.importOnce(legacy.wishlist as WishItem[]));
      await report('料理', legacy.recipes, () => recipeStorage.importOnce(legacy.recipes as RecipeItem[]));
      await report('本', legacy.books, () => bookStorage.importOnce(legacy.books as BookItem[]));
    } catch {
      setError('移行が途中で止まりました。もう一度実行すると、残りのリストだけを移行します。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-5 py-5 space-y-5 text-slate-700">
      <button type="button" onClick={onBack} className="flex items-center gap-2 py-2 text-sm text-slate-500">
        <ArrowLeft size={16} aria-hidden="true" />ポータルへ戻る
      </button>
      <h1 className="text-lg font-bold text-indigo-900">Firebaseから移行</h1>
      <p className="text-sm leading-relaxed">
        これまでのGoogleアカウントでログインし、3つのリストをGitHubのlifeリポジトリへコピーします。Firebase側のデータは消えません。リストに新しく追加する前に実行してください。
      </p>
      <button type="button" onClick={migrate} disabled={busy || !legacySource}
        className="bg-indigo-700 disabled:opacity-50 text-white px-6 py-3 rounded-2xl text-sm font-semibold">
        {busy ? '移行中…' : 'Googleでログインして移行'}
      </button>
      <ul role="status" className="text-sm space-y-1">{results.map(result => <li key={result}>{result}</li>)}</ul>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    </div>
  );
}
