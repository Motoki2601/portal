import { useId, useMemo, useState, type ChangeEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { parseReadingLog, type ReadingBook } from './readingLog';

const views = ['作家別', '読了', '読みたい'] as const;
type ShelfView = typeof views[number];

const coverColors = ['#e5dbcb', '#dce5d9', '#eadbdf', '#dedeea', '#eadfbd', '#d5e2e7'];

function coverColor(title: string) {
  let value = 0;
  for (const character of title) value = (value * 31 + character.charCodeAt(0)) >>> 0;
  return coverColors[value % coverColors.length];
}

function searchText(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase('ja').trim();
}

export default function ReadingShelf({ onBack }: { onBack: () => void }) {
  const fileInput = useId();
  const [books, setBooks] = useState<ReadingBook[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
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

  return (
    <div className="min-h-screen bg-[#f8f5ef] text-[#37332e]">
      <header className="border-b border-[#e7dfd3]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3 sm:px-9">
          <button type="button" onClick={onBack} className="flex items-center gap-2 rounded-md px-1 py-2 text-sm text-[#6d655a] hover:text-[#37332e]">
            <ArrowLeft size={16} aria-hidden="true" />
            読んだ本に戻る
          </button>
          <span className="font-serif text-xs tracking-[0.2em] text-[#776e62]">MY LIBRARY</span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-16 pt-8 sm:px-9 sm:pt-12">
        <section className="relative overflow-hidden rounded-[28px] border border-[#e9e1d4] bg-[#fffcf6] p-6 sm:p-9">
          <div aria-hidden="true" className="pointer-events-none absolute bottom-0 right-4 hidden items-end gap-1 opacity-80 sm:flex">
            <div className="h-24 w-8 -rotate-6 rounded-t-sm border-l-4 border-[#b9b5a1] bg-[#d5d7be]" />
            <div className="h-36 w-11 rounded-t-sm border-l-4 border-[#cbb1a8] bg-[#e6cfc4]" />
            <div className="h-28 w-8 rounded-t-sm border-l-4 border-[#b7c6c8] bg-[#d7e3e2]" />
            <div className="h-40 w-10 rotate-3 rounded-t-sm border-l-4 border-[#c3b188] bg-[#e7d8b6]" />
          </div>
          <p className="mb-3 text-[10px] font-medium tracking-[0.24em] text-[#8b735b]">THE READING ROOM</p>
          <h1 className="font-serif text-4xl font-semibold tracking-wide sm:text-5xl">わたしの本棚</h1>
          <p className="mt-3 text-sm leading-relaxed text-[#74695c]">読んだ本と、これから出会う本。</p>
          {books !== null && (
            <dl className="mt-7 flex flex-wrap gap-7 sm:gap-10">
              <div><dt className="text-xs text-[#74695c]">蔵書記録</dt><dd className="mt-1 font-serif text-3xl tabular-nums">{books.length}<span className="ml-1 text-xs">冊</span></dd></div>
              <div><dt className="text-xs text-[#74695c]">読了</dt><dd className="mt-1 font-serif text-3xl tabular-nums">{finished.length}<span className="ml-1 text-xs">冊</span></dd></div>
              <div><dt className="text-xs text-[#74695c]">読みたい</dt><dd className="mt-1 font-serif text-3xl tabular-nums">{wishlist.length}<span className="ml-1 text-xs">冊</span></dd></div>
            </dl>
          )}
          <div className="relative mt-6">
            <input id={fileInput} type="file" accept=".md,.markdown,text/markdown,text/plain" className="peer sr-only" onChange={loadFile} disabled={loading} />
            <label htmlFor={fileInput} className="inline-block cursor-pointer rounded-full bg-[#57654e] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#43523c] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-[#57654e]">
              {loading ? '読み込み中…' : books === null ? '読書記録を開く' : '読書記録を更新'}
            </label>
          </div>
        </section>

        {error && <p role="alert" className="mt-5 rounded-xl border border-[#cda99b] bg-[#fff8f5] p-4 text-sm">{error}</p>}

        {books === null ? (
          <div className="mt-6 rounded-2xl border border-dashed border-[#d6ccbc] p-6 text-center text-sm leading-relaxed text-[#74695c]">
            Gitからダウンロードした <code className="font-medium">reading_log.md</code> を開くと、ここに本が並びます。
          </div>
        ) : (
          <>
            <div role="group" aria-label="本の表示" className="mt-7 flex flex-wrap gap-2">
              {views.map(option => (
                <button key={option} type="button" onClick={() => setView(option)} aria-pressed={view === option}
                  className={'rounded-full border px-4 py-2 text-sm transition-colors ' + (view === option ? 'border-[#57654e] bg-[#57654e] font-medium text-white' : 'border-[#ded5c7] bg-[#fffcf6] text-[#74695c] hover:border-[#938a7d]')}>
                  {option}{option !== '作家別' && <span className="ml-1.5 tabular-nums">{option === '読了' ? finished.length : wishlist.length}</span>}
                </button>
              ))}
            </div>

            <div className="my-5 flex flex-col gap-3 sm:flex-row">
              {view === '作家別' && (
                <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs font-medium text-[#74695c]">
                  著者・訳者など
                  <select value={selectedName} onChange={event => setSelectedName(event.target.value)}
                    className="min-w-0 rounded-xl border border-[#ded5c7] bg-[#fffcf6] px-3 py-3 text-base text-[#37332e]">
                    <option value="">すべて</option>
                    {authors.map(([name, count]) => <option key={name} value={name}>{name}（{count}冊）</option>)}
                  </select>
                </label>
              )}
              <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs font-medium text-[#74695c]">
                書名・著者で検索
                <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="本を探す"
                  className="min-w-0 rounded-xl border border-[#ded5c7] bg-[#fffcf6] px-3 py-3 text-base text-[#37332e] placeholder:text-[#918779]" />
              </label>
            </div>

            <h2 aria-live="polite" className="mb-4 text-sm text-[#74695c]">
              {view === '作家別' && selectedName ? selectedName + ' · ' : ''}{shown.length}冊
            </h2>
            {shown.length === 0 ? (
              <p className="rounded-2xl border border-[#e9e1d4] bg-[#fffcf6] px-5 py-6 text-[#74695c]">該当する本がありません。</p>
            ) : (
              <ul className="grid grid-cols-2 items-start gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
                {shown.map((book, index) => (
                  <li key={book.url ?? book.title + '-' + book.credits + '-' + index} className="min-w-0">
                    <div className="relative flex min-h-[200px] aspect-[3/4] flex-col overflow-hidden sm:min-h-[240px] rounded-r-xl rounded-l-[4px] border border-black/5 p-3 pl-5 text-[#37332e] shadow-sm sm:p-5 sm:pl-7" style={{ backgroundColor: coverColor(book.title) }}>
                      <div aria-hidden="true" className="absolute inset-y-0 left-0 w-2.5 border-r border-black/10 bg-black/5" />
                      <div aria-hidden="true" className="absolute -bottom-14 -right-10 h-40 w-40 rounded-full border border-black/10" />
                      <div aria-hidden="true" className="absolute -bottom-8 -right-16 h-40 w-40 rounded-full border border-black/10" />
                      <span className="relative text-[9px] font-medium tracking-[0.18em] text-[#655c50]">MY LIBRARY</span>
                      <h3 className="relative mt-3 font-serif text-base font-semibold leading-snug wrap-anywhere sm:text-xl">{book.title}</h3>
                      <p className="relative mt-auto pt-2 text-[11px] leading-snug wrap-anywhere sm:text-xs">{book.credits}</p>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px]">
                      <span className="text-[#665e53]">{book.status === '読み終わった' ? '読了' : '読みたい'}</span>
                      {book.url && <a href={book.url} target="_blank" rel="noreferrer" className="text-[#59694d] underline underline-offset-3">元の記録</a>}
                    </div>
                    {book.note && (
                      <details className="mt-2 rounded-xl border border-[#e9e1d4] bg-[#fffcf6] p-3 text-xs">
                        <summary className="cursor-pointer font-medium text-[#57654e]">読書メモ</summary>
                        <p className="mt-2 leading-relaxed whitespace-pre-wrap wrap-anywhere">{book.note}</p>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <p className="mt-10 border-t border-[#e7dfd3] pt-4 text-xs leading-relaxed text-[#74695c]">読書記録はブラウザ内で読み込みます。装丁は閲覧用のオリジナルデザインです。</p>
      </main>
    </div>
  );
}
