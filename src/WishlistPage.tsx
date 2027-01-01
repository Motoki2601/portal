import { useState, useMemo, useCallback, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import type { WishItem, WishStatus, SortKey } from './types';
import { useApi } from './useApi';
import CollectionPage from './components/CollectionPage';
import ItemCard from './components/ItemCard';
import FilterBar from './components/FilterBar';
import WishEditor from './components/WishEditor';
import { changesOf, fieldsOf } from './wishForm';
import { sendable, useWishEdits, withEdits } from './wishEdits';
import { isClosed, statusOf, STATUS_LABELS } from './wishStatus';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'rank', label: '優先度順' },
  { value: 'price_asc', label: '価格：安い順' },
  { value: 'price_desc', label: '価格：高い順' },
  { value: 'createdAt', label: '追加順' },
];

interface Props {
  user: User;
}

export default function WishlistPage({ user }: Props) {
  const { data, failed } = useApi<{ items: WishItem[] }>(user, '/life/wishlist');
  const { edits, draft, store } = useWishEdits(user);
  const items = useMemo(() => withEdits(data?.items ?? [], edits), [data, edits]);
  const problem = edits.find(edit => edit.state !== 'waiting');
  const latest = problem && data?.items.find(item => item.id === problem.seen.id);
  const saving = sendable(edits).length > 0;
  const [name, setName] = useState('');
  const [undo, setUndo] = useState<{ id: string; name: string; from: WishStatus; to: WishStatus } | null>(null);
  const [selectedTag, setSelectedTag] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [showPurchased, setShowPurchased] = useState(false);

  const tags = useMemo(() => [...new Set(items.flatMap(i => i.tags))].sort(), [items]);

  const filtered = useMemo(() => {
    let list = items;
    if (!showPurchased) list = list.filter(i => !isClosed(i));
    if (selectedTag) list = list.filter(i => i.tags.includes(selectedTag));
    return [...list].sort((a, b) => {
      if (sortKey === 'rank') return b.rank - a.rank;
      if (sortKey === 'price_asc') return Number(a.price === 0) - Number(b.price === 0) || a.price - b.price; // 値段未定は最後
      if (sortKey === 'price_desc') return b.price - a.price;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [items, selectedTag, sortKey, showPurchased]);

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    store.add(name.trim());
    setName('');
    setUndo(null);
    setSelectedTag(''); // A new item has no tag, so a filter would hide it.
  };
  const changeStatus = (item: WishItem, to: WishStatus) => {
    setUndo({ id: item.id, name: item.name, from: statusOf(item), to });
    store.change(item, { status: to });
  };
  const undone = undo && items.find(item => item.id === undo.id && statusOf(item) === undo.to);
  const finishEdit = useCallback((save: boolean) => {
    const current = store.kept.draft;
    store.setDraft(null);
    if (save && current) store.change(current.seen, changesOf(current.seen, current.fields));
  }, [store]);

  const open = filtered.filter(i => !isClosed(i));
  const totalPrice = open.reduce((sum, i) => sum + i.price, 0);
  const unpriced = open.filter(i => i.price === 0).length;
  const summary = [totalPrice > 0 && `合計 ¥${totalPrice.toLocaleString()}`, unpriced > 0 && `値段未定 ${unpriced}件`].filter(Boolean).join('、');

  return (<>
    <CollectionPage
      title="欲しいものリスト"
      itemCount={filtered.length}
      totalCount={items.length}
      ready={data !== null}
      failed={failed}
      emptyHint="上の欄に名前を入れると追加できます。"
      top={
        <form onSubmit={add} className="flex gap-3">
          <input aria-label="追加するものの名前" placeholder="欲しいものの名前" value={name} onChange={e => setName(e.target.value)} enterKeyHint="done" className="field flex-1" />
          <button type="submit" className="btn btn-solid min-w-20 shrink-0">追加</button>
        </form>
      }
      filterBar={
        <FilterBar
          tags={tags}
          selectedTag={selectedTag}
          sortOptions={SORT_OPTIONS}
          sortKey={sortKey}
          doneLabel="「買った・やめた」を表示"
          showDone={showPurchased}
          onTagChange={setSelectedTag}
          onSortChange={setSortKey}
          onShowDoneChange={setShowPurchased}
        />
      }
      summary={(summary || saving) && <>{summary}{saving && <span role="status" className={summary ? 'ml-4' : ''}>保存中…</span>}</>}
    >
      <div className="grid items-start gap-4 md:grid-cols-2">
        {filtered.map(item => 
          <ItemCard key={item.id} item={item} locked={edits.some(edit => edit.state !== 'waiting' && edit.seen.id === item.id)} onStatusChange={status => changeStatus(item, status)}
            onEdit={() => { setUndo(null); store.setDraft({ seen: item, fields: fieldsOf(item) }); }} />
        )}
      </div>
    </CollectionPage>

    {(problem || undone) && (
      <>
        <div aria-hidden="true" className={problem ? 'h-32' : 'h-16'} />
        <div className="fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-xl rounded-xl bg-ink px-4 py-2 text-white shadow-lg sm:bottom-4">
          {problem ? (
            <div role="alert">
              <p className="pt-1 text-sm wrap-anywhere">
                <span className="line-clamp-2 font-bold">{problem.seen.name}</span>
                {problem.state === 'failed' ? '保存できませんでした' : latest ? '先に変更されています。最新の内容を出しました' : '先に変更されていて、今のリストにありません'}
              </p>
              <div className="-mx-2 flex flex-wrap text-sm font-bold text-[#9fd0ff]">
                {(latest || problem.state === 'failed') && <button type="button" onClick={() => store.retry(problem, problem.state === 'conflict' ? latest : undefined)} className="min-h-11 px-2">もう一度保存</button>}
                {latest && !problem.changes.status && <button type="button" onClick={() => store.reopen(problem, latest)} className="min-h-11 px-2">編集を開く</button>}
                <button type="button" onClick={() => store.discard(problem)} className="min-h-11 px-2">取り消す</button>
              </div>
            </div>
          ) : undo && undone && (
            <div className="flex items-center justify-between gap-3">
              <p role="status" className="min-w-0 text-sm"><span className="line-clamp-1 font-bold">{undo.name}</span>「{STATUS_LABELS[undo.to]}」にしました</p>
              <button type="button" onClick={() => { store.change(undone, { status: undo.from }); setUndo(null); }} className="-mr-2 min-h-11 shrink-0 px-2 font-bold text-[#9fd0ff]">元に戻す</button>
            </div>
          )}
        </div>
      </>
    )}
    {draft && <WishEditor key={draft.seen.id} draft={draft} onChange={fields => store.setDraft({ seen: draft.seen, fields })} onFinish={finishEdit} />}
  </>);
}
