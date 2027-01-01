import { useEffect, useId, useMemo, useState, type ChangeEvent } from 'react';
import type { User } from 'firebase/auth';
import { auth } from './firebase';
import PageHeading from './components/PageHeading';
import { parseReadingLog, type ReadingBook } from './readingLog';
import { keptBooks, loadBooks, savedBooks } from './readingRequest';

const views = ['作家別', '読了', '読みたい'] as const;
type ShelfView = typeof views[number];

function searchText(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase('ja').trim();
}

export default function ReadingShelf({ user }: { user: User | null }) {
  const fileInput = useId();
  const [books, setBooks] = useState<ReadingBook[] | null>(() => (user && keptBooks(user.uid)) ?? savedBooks(user?.uid));
  const [previous, setPrevious] = useState(() => !(user && keptBooks(user.uid)) && books !== null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useState<ShelfView>('作家別');
  const [selectedName, setSelectedName] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!user) return;
    const { uid } = user;
    let active = true;
    async function loadLife(owner: User) {
      setLoading(true);
      try {
        const nextBooks = await loadBooks(owner);
        if (active && auth.currentUser?.uid === uid) setBooks(nextBooks);
      } catch {
        if (active) setError(keptBooks(uid) ?? savedBooks(uid)
          ? '最新の内容を取得できませんでした。前に取得した内容を表示しています。'
          : 'Lifeから取得できませんでした。時間をおいて再度開くか、ファイルを選択してください。');
      } finally {
        if (active) { setLoading(false); setPrevious(false); }
      }
    }
    void loadLife(user);
    return () => { active = false; };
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
      <PageHeading
        title="読書"
        detail={books && <>{`読了 ${finished.length}冊、読みたい ${wishlist.length}冊`}{previous && <span role="status" className="ml-4 text-sm">更新中…</span>}</>}
        action={
          <div>
            <input id={fileInput} type="file" accept=".md,.markdown,text/markdown,text/plain" className="peer sr-only" onChange={loadFile} disabled={loading} />
            <label htmlFor={fileInput} className="btn btn-outline cursor-pointer peer-focus-visible:outline-4 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-black">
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
            <div role="group" aria-label="本の表示" className="flex border-b border-line">
              {views.map(option => (
                <button key={option} type="button" onClick={() => setView(option)} aria-pressed={view === option}
                  className={`-mb-px min-h-12 border-b-4 px-4 whitespace-nowrap max-sm:flex-1 sm:px-6 ${view === option ? 'border-accent font-bold text-accent' : 'border-transparent text-muted hover:border-line hover:text-ink'}`}>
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

            <h2 aria-live="polite" className="font-bold">
              {view === '作家別' && selectedName && `${selectedName} `}{shown.length}冊
            </h2>
            {shown.length === 0 ? (
              <p className="panel px-6 py-8 text-muted">該当する本がありません。検索語や著者を変えてみてください。</p>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {shown.map((book, index) => (
                  <li key={book.url ?? `${book.title}-${book.credits}-${index}`} className="panel min-w-0 p-5">
                      <h3 className="text-lg leading-snug font-bold wrap-anywhere">{book.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted wrap-anywhere">{book.credits}</p>
                      {(book.note || book.url) && (
                        <div className="mt-3 space-y-2 text-sm">
                          {book.note && (
                            <details>
                              <summary className="py-1 font-bold text-accent">読書メモ</summary>
                              <p className="mt-1 leading-relaxed whitespace-pre-wrap wrap-anywhere">{book.note}</p>
                            </details>
                          )}
                          {book.url && <a href={book.url} target="_blank" rel="noreferrer" className="inline-block py-1 text-accent underline underline-offset-3 hover:text-ink">元の記録</a>}
                        </div>
                      )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
    </div>
  );
}
