import type { User } from 'firebase/auth';
import PageHeading from './components/PageHeading';
import type { Insight } from './types';
import { useApi } from './useApi';

const dayLabel = new Intl.DateTimeFormat('ja-JP', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });

function Points({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <>
      <h3 className="mt-4 font-bold">{title}</h3>
      <ul className="mt-1 max-w-prose list-disc space-y-1 pl-5">
        {items.map((item, index) => <li key={index} className="wrap-anywhere">{item}</li>)}
      </ul>
    </>
  );
}

export default function Insights({ user }: { user: User }) {
  const { data, failed } = useApi<{ items: Insight[] }>(user, '/life/insights');

  return (
    <div className="space-y-4">
      <PageHeading title="使い方の振り返り" detail="Claude Codeのinsightsを週ごとにまとめたもの" />

      {failed && (
        <p role="alert" className="panel px-6 py-5">
          {data ? '最新の内容を取得できませんでした。前回の内容を表示しています。' : '取得できませんでした。時間をおいて開き直してください。'}
        </p>
      )}
      {!data ? (!failed && <p role="status" className="panel px-6 py-8 text-muted">読み込み中…</p>)
        : data.items.length === 0 ? <p className="panel px-6 py-8 text-muted">レポートはまだありません。</p>
        : data.items.map((report, index) => (
          <details key={report.date} open={index === 0} className="panel px-4 py-4 sm:px-6">
            <summary className="font-bold">
              <time dateTime={report.date}>{dayLabel.format(new Date(report.date))}</time>
            </summary>
            <p className="mt-2 text-sm text-muted wrap-anywhere">{report.range}</p>
            <p className="mt-2 max-w-prose wrap-anywhere">{report.summary}</p>
            <Points title="うまくいっていること" items={report.good} />
            <Points title="つまずいていること" items={report.friction} />
            <Points title="改善" items={report.changes.map(change => `［${change.status}］${change.title}：${change.detail}`)} />
          </details>
        ))}
    </div>
  );
}
