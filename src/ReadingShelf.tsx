import { useEffect, useId, useMemo, useState, type ChangeEvent } from 'react';
import type { User } from 'firebase/auth';
import { auth } from './firebase';
import { ArrowLeft } from 'lucide-react';
import { parseReadingLog, type ReadingBook } from './readingLog';

const views = ['作家別', '読了', '読みたい'] as const;
type ShelfView = typeof views[number];

function searchText(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase('ja').trim();
}

export default function ReadingShelf({ onBack, user }: { onBack: () => void; user: User }) {
  const fileInput = useId();
  const [books, setBooks] = useState<ReadingBook[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useState<ShelfView>('作家別');
  const [selectedName, setSelectedName] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function loadLife() {
      setLoading(true);
      try {
        const token = await user.getIdToken();
        if (auth.currentUser?.uid !== user.uid) throw Error();
        const response = await fetch('https://portal-commerce-api-3pcdbakkqa-an.a.run.app/life/reading', {
          headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', credentials: 'omit', redirect: 'error',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
        });
        if (!response.ok || auth.currentUser?.uid !== user.uid) throw Error();
        const result = await response.json() as { content: string };
        const nextBooks = parseReadingLog(result.content);
        if (!controller.signal.aborted && auth.currentUser?.uid === user.uid) setBooks(nextBooks);
      } catch {
        if (!controller.signal.aborted) setError('Lifeから取得できませんでした。時間をおいて再度開くか、ファイルを選択してください。');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadLife();
    return () => controller.abort();
  }, [user]);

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

  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    setLoading(true);
    setError('');
    try {
      const nextBooks = parseReadingLog(await file.text());
      setBooks(nextBooks);
      setView('作家別');
      setSelectedName('');
      setQuery('');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'ファイルを読み込めませんでした。');
    } finally {
      setLoading(false);
    }
  }

  const counts = { 作家別: null, 読了: finished.length, 読みたい: wishlist.length };

  return (
    <div className="min-h-screen bg-neutral-100 text-neutral-900">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center px-5 py-3 sm:px-9">
          <button type="button" onClick={onBack} className="flex items-center gap-2 rounded px-1 py-2 text-sm font-medium text-neutral-600 hover:text-neutral-900">
            <ArrowLeft size={16} aria-hidden="true" />
            ポータルに戻る
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 pt-8 pb-14 sm:px-9 sm:pt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">読書棚</h1>
          <div>
            <input id={fileInput} type="file" accept=".md,.markdown,text/markdown,text/plain" className="peer sr-only" onChange={loadFile} disabled={loading} />
            <label htmlFor={fileInput} className="inline-block cursor-pointer rounded-md bg-neutral-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-700 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-neutral-800">
              {loading ? '読み込み中…' : books === null ? '読書記録を開く' : 'ファイルを選び直す'}
            </label>
          </div>
        </div>

        {error && <p role="alert" className="mt-5 rounded-md border border-neutral-400 bg-white p-4 text-sm">{error}</p>}

        {books === null ? (
          <p className="mt-6 rounded-lg border border-neutral-200 bg-white px-5 py-6 leading-relaxed text-neutral-700">
            {loading ? 'Lifeの読書記録を読み込んでいます。' : error ? '自動取得できませんでした。ページを再読み込みしてお試しください。' : 'Lifeから読書記録を取得します。'}
          </p>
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
