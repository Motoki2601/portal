import type { ReactNode } from 'react';
import PageHeading from './PageHeading';
import StaleNotice from './StaleNotice';

interface Props {
  title: string;
  itemCount: number;
  totalCount: number;
  ready: boolean;
  failed: boolean;
  progress?: string | false;
  previous?: boolean; // 前回の内容を出して、取得を待っている
  top?: ReactNode; // 絞り込みの上に置く
  emptyHint?: string;
  filterBar?: ReactNode;
  summary?: ReactNode;
  children: ReactNode;
}

export default function CollectionPage({ title, itemCount, totalCount, ready, failed, progress, previous, top, emptyHint = '追加は会話で伝えてください。', filterBar, summary, children }: Props) {
  return (
    <div className="space-y-4">
      <PageHeading
        title={title}
        progress={progress || (previous && !failed && '更新中…')}
        detail={ready && <>{itemCount}件{summary && <span className="ml-4 font-bold">{summary}</span>}</>}
      />

      {!ready && <p role={failed ? 'alert' : 'status'} className="panel px-6 py-8 text-muted">
        {failed ? 'Lifeから取得できませんでした。時間をおいても直らないときは、Lifeのファイルの形式を確認してください。' : 'Lifeからリストを読み込んでいます。'}
      </p>}
      {ready && failed && <StaleNotice />}
      {ready && top}
      {totalCount > 0 && filterBar}

      {!ready ? null : itemCount === 0 ? (
        <div className="panel px-6 py-14 text-center">
          <p className="font-bold">{totalCount === 0 ? 'まだ何もありません' : '条件に一致するものがありません'}</p>
          <p className="mt-1 text-sm text-muted">
            {totalCount === 0 ? emptyHint : 'タグや表示の条件を変えてみてください。'}
          </p>
        </div>
      ) : children}
    </div>
  );
}
