import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowLeft } from 'lucide-react';
import { parseReadingLog, type ReadingBook } from './readingLog';

const views = ['作家別', '読了', '読みたい'] as const;
type ShelfView = typeof views[number];

function searchText(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase('ja').trim();
}

async function loadBooks(user: User, signal: AbortSignal) {
  const configuredOrigin = import.meta.env.VITE_READING_SHELF_API_ORIGIN;
  if (!configuredOrigin) throw new Error('読書棚の接続先がまだ設定されていません。');

  const url = new URL('/reading-shelf', configuredOrigin);
  const isLocalDevelopment = import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(isLocalDevelopment && url.protocol === 'http:')) {
    throw new Error('読書棚の接続先を確認してください。');
  }

  const token = await user.getIdToken();
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    redirect: 'error',
    signal,
  });
  if (response.status === 401 || response.status === 403) {
    throw new Error('このアカウントでは読書棚を開けません。');
  }
  if (!response.ok) throw new Error('Gitの読書記録を取得できませんでした。');
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== 'object' || !('markdown' in payload) || typeof payload.markdown !== 'string') {
    throw new Error('Gitの読書記録を読み込めませんでした。');
  }
  try {
    return parseReadingLog(payload.markdown);
  } catch {
    throw new Error('Gitの読書記録の表を確認してください。');
  }
}

export default function ReadingShelf({ user, onBack }: { user: User; onBack: () => void }) {
  const [result, setResult] = useState<{ books: ReadingBook[] } | { error: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const books = result && 'books' in result ? result.books : null;
  const error = result && 'error' in result ? result.error : '';
  const [view, setView] = useState<ShelfView>('作家別');
  const [selectedName, setSelectedName] = useState('');
  const [query, setQuery] = useState('');

  const finished = useMemo(() => books?.filter(book => book.status === '読み終わった') ?? [], [books]);
  const wishlist = useMemo(() => books?.filter(book => book.status === '読みたい') ?? [], [books]);
  const authors = useMemo(() => {
    const counts = new Map<string, number>();
    for (const book of finished) {
      for (const name of book.names) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts].sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b, 'ja'));
  }, [finished]);

  const matches = view === '読みたい' ? wishlist : finished;
  const term = searchText(query);
  const shown = matches.filter(book =>
    (view !== '作家別' || !selectedName || book.names.includes(selectedName)) &&
    (!term || searchText(`${book.title} ${book.credits}`).includes(term)),
  );

  useEffect(() => {
    const request = new AbortController();
    loadBooks(user, request.signal)
      .then(books => {
        if (!request.signal.aborted) setResult({ books });
      })
      .catch(error => {
        if (!request.signal.aborted) setResult({
          error: error instanceof Error ? error.message : 'Gitの読書記録を取得できませんでした。',
        });
      });
    return () => request.abort();
  }, [user, attempt]);

  const counts = { 作家別: null, 読了: finished.length, 読みたい: wishlist.length };

  return (
    <div className="min-h-screen bg-neutral-100 text-neutral-900">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center px-5 py-3 sm:px-9">
          <button type="button" onClick={onBack} className="flex items-center gap-2 rounded px-1 py-2 text-sm font-medium text-neutral-600 hover:text-neutral-900">
            <ArrowLeft size={16} aria-hidden="true" />
            マイポータルに戻る
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 pt-8 pb-14 sm:px-9 sm:pt-12">
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">読書棚</h1>
        {error && (
          <div className="mt-6 rounded-lg border border-neutral-300 bg-white p-5">
            <p role="alert">{error}</p>
            <button type="button" className="mt-3 rounded-md border border-neutral-400 px-3 py-2 text-sm font-medium hover:bg-neutral-100"
              onClick={() => { setResult(null); setAttempt(current => current + 1); }}>
              再読み込み
            </button>
          </div>
        )}

        {books === null ? (
          !error && <p role="status" className="mt-6 text-neutral-700">読書記録を読み込んでいます。</p>
        ) : (
          <>
            <div role="group" aria-label="本の表示" className="mt-8 flex gap-5 border-b border-neutral-300 sm:gap-8">
              {views.map(option => (
                <button key={option} type="button" onClick={() => setView(option)} aria-pressed={view === option}
                  className={`border-b-2 py-3 text-sm whitespace-nowrap ${view === option ? 'border-neutral-900 font-semibold text-neutral-900' : 'border-transparent text-neutral-600 hover:text-neutral-900'}`}>
                  {option}{counts[option] !== null && <span className="ml-1.5 tabular-nums text-neutral-600">{counts[option]}冊</span>}
                </button>
              ))}
            </div>

            <div className="my-6 flex flex-col gap-3 sm:flex-row">
              {view === '作家別' && (
                <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium text-neutral-700">
                  著者・訳者など
                  <select value={selectedName} onChange={event => setSelectedName(event.target.value)}
                    className="min-w-0 rounded-md border border-neutral-300 bg-white px-3 py-2.5 text-base text-neutral-900">
                    <option value="">すべて</option>
                    {authors.map(([name, count]) => <option key={name} value={name}>{name}（{count}冊）</option>)}
                  </select>
                </label>
              )}
              <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium text-neutral-700">
                書名・著者で検索
                <input type="search" value={query} onChange={event => setQuery(event.target.value)}
                  className="min-w-0 rounded-md border border-neutral-300 bg-white px-3 py-2.5 text-base text-neutral-900" />
              </label>
            </div>

            <h2 aria-live="polite" className="mb-3 font-medium text-neutral-700">
              {view === '作家別' && selectedName ? `${selectedName} · ` : ''}{shown.length}冊
            </h2>
            {shown.length === 0 ? (
              <p className="rounded-lg border border-neutral-200 bg-white px-5 py-6 text-neutral-700">該当する本がありません。</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {shown.map((book, index) => (
                  <li key={book.url ?? `${book.title}-${book.credits}-${index}`} className="min-w-0 rounded-lg border border-neutral-200 bg-white p-5">
                    <h3 className="font-serif text-lg leading-snug font-semibold wrap-anywhere">{book.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-neutral-600 wrap-anywhere">{book.credits}</p>
                    {(book.note || book.url) && (
                      <div className="mt-4 space-y-2 border-t border-neutral-200 pt-3 text-sm">
                        {book.note && (
                          <details>
                            <summary className="cursor-pointer font-medium">読書メモ</summary>
                            <p className="mt-2 leading-relaxed whitespace-pre-wrap wrap-anywhere">{book.note}</p>
                          </details>
                        )}
                        {book.url && <a href={book.url} target="_blank" rel="noreferrer" className="text-neutral-600 underline underline-offset-3 hover:text-neutral-900">元の記録</a>}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </div>
  );
}
