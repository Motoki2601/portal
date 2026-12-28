import { useEffect, useId, useMemo, useState, type ChangeEvent } from 'react';
import type { User } from 'firebase/auth';
import { auth } from './firebase';
import PageBand from './components/PageBand';
import { spine } from './spine';
import { parseReadingLog, type ReadingBook } from './readingLog';

const views = ['作家別', '読了', '読みたい'] as const;
type ShelfView = typeof views[number];

function searchText(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase('ja').trim();
}

export default function ReadingShelf({ user }: { user: User }) {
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
    <div className="space-y-4">
      <PageBand
        title="読書棚"
        detail={books && `読了 ${finished.length}冊、読みたい ${wishlist.length}冊`}
        action={
          <div>
            <input id={fileInput} type="file" accept=".md,.markdown,text/markdown,text/plain" className="peer sr-only" onChange={loadFile} disabled={loading} />
            <label htmlFor={fileInput} className="btn cursor-pointer border border-current/50 hover:bg-white/15 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-on-tone">
              {loading ? '読み込み中…' : books === null ? '読書記録を開く' : 'ファイルを選び直す'}
            </label>
          </div>
        }
      />

        {error && <p role="alert" className="panel px-6 py-5">{error}</p>}

        {books === null ? !error && (
          <p role="status" className="panel px-6 py-8 text-muted">Lifeの読書記録を読み込んでいます。</p>
        ) : (
          <>
            <div role="group" aria-label="本の表示" className="flex gap-1 rounded-2xl bg-white p-1 sm:w-fit">
              {views.map(option => (
                <button key={option} type="button" onClick={() => setView(option)} aria-pressed={view === option}
                  className={`min-h-11 flex-1 rounded-xl px-3 text-sm whitespace-nowrap transition-colors sm:px-5 ${view === option ? 'bg-tone font-bold text-on-tone' : 'text-muted hover:bg-tone-soft hover:text-tone-deep'}`}>
                  {option}{counts[option] !== null && <span className="ml-1.5 tabular-nums">{counts[option]}</span>}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              {view === '作家別' && (
                <select aria-label="著者・訳者など" value={selectedName} onChange={event => setSelectedName(event.target.value)} className="field sm:flex-1">
                  <option value="">すべての著者・訳者</option>
                  {authors.map(([name, count]) => <option key={name} value={name}>{name}（{count}冊）</option>)}
                </select>
              )}
              <input type="search" aria-label="書名・著者で検索" placeholder="書名・著者で検索" value={query} onChange={event => setQuery(event.target.value)} className="field sm:flex-1" />
            </div>

            <h2 aria-live="polite" className="px-1 font-bold">
              {view === '作家別' && selectedName && `${selectedName} `}{shown.length}冊
            </h2>
            {shown.length === 0 ? (
              <p className="panel px-6 py-8 text-muted">該当する本がありません。検索語や著者を変えてみてください。</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {shown.map((book, index) => (
                  <li key={book.url ?? `${book.title}-${book.credits}-${index}`} className="flex min-w-0 overflow-hidden rounded-r-2xl rounded-l-md bg-white">
                    <span aria-hidden="true" className="w-3 shrink-0 border-r border-ink/10" style={{ background: spine(book.title).background }} />
                    <div className="min-w-0 flex-1 p-5">
                      <h3 className="text-lg leading-snug font-bold wrap-anywhere">{book.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted wrap-anywhere">{book.credits}</p>
                      {(book.note || book.url) && (
                        <div className="mt-3 space-y-2 text-sm">
                          {book.note && (
                            <details>
                              <summary className="py-1 font-bold text-tone-deep">読書メモ</summary>
                              <p className="mt-1 leading-relaxed whitespace-pre-wrap wrap-anywhere">{book.note}</p>
                            </details>
                          )}
                          {book.url && <a href={book.url} target="_blank" rel="noreferrer" className="inline-block py-1 text-muted underline underline-offset-3 hover:text-ink">元の記録</a>}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
    </div>
  );
}
