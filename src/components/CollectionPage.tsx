import type { ReactNode } from 'react';
import { Plus, AlertTriangle } from 'lucide-react';
import PageHeading from './PageHeading';

interface Props {
  title: string;
  itemCount: number;
  totalCount: number;
  onAdd: () => void;
  filterBar?: ReactNode;
  summary?: ReactNode;
  modal?: ReactNode;
  saveError?: boolean;
  ready?: boolean;
  loadError?: boolean;
  children: ReactNode;
}

export default function CollectionPage({
  title, itemCount, totalCount, onAdd,
  filterBar, summary, modal, saveError, ready = true, loadError = false, children,
}: Props) {
  return (
    <div className="space-y-4 max-sm:pb-16">
      <PageHeading
        title={title}
        detail={ready && <>{itemCount}件{summary && <span className="ml-4 font-bold">{summary}</span>}</>}
        action={
          <button type="button" onClick={onAdd} disabled={!ready} className="btn btn-solid max-sm:hidden">
            <Plus size={18} aria-hidden="true" />追加
          </button>
        }
      />

      {!ready && <p role={loadError ? 'alert' : 'status'} className="panel px-6 py-8 text-muted">
        {loadError ? 'リストを取得できませんでした。再読み込みしてください。' : 'サーバーからリストを読み込み中です。通信状況を確認してください。'}
      </p>}
      {totalCount > 0 && filterBar}

      {!ready ? null : itemCount === 0 ? (
        <div className="panel px-6 py-14 text-center">
          <p className="font-bold">{totalCount === 0 ? 'まだ何もありません' : '条件に一致するものがありません'}</p>
          <p className="mt-1 text-sm text-muted">
            {totalCount === 0 ? '「追加」から最初のひとつを登録できます。' : 'タグや表示の条件を変えてみてください。'}
          </p>
        </div>
      ) : children}

      {/* スマホの追加ボタン。どこまでスクロールしても親指が届く位置に置く */}
      <button
        type="button"
        onClick={onAdd}
        disabled={!ready}
        className="btn btn-solid fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 min-h-14 px-6 shadow-[0_2px_8px_1px_rgb(0_0_0/0.1),0_1px_5px_rgb(0_0_0/0.3)] sm:hidden"
      >
        <Plus size={20} aria-hidden="true" />追加
      </button>

      {saveError && (
        <div role="alert" className="fixed inset-x-0 bottom-[calc(9.5rem+env(safe-area-inset-bottom))] z-60 flex justify-center px-4 sm:bottom-6">
          <p className="flex items-center gap-2 rounded-lg bg-ink px-4 py-3 text-sm text-white shadow-lg">
            <AlertTriangle size={18} className="shrink-0" aria-hidden="true" />
            保存できませんでした。通信状況や他の端末での変更を確認してください
          </p>
        </div>
      )}

      {modal}
    </div>
  );
}
