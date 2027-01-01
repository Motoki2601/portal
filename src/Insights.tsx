import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import PageHeading from './components/PageHeading';
import { latestInsights, useMarkSeen } from './seen';
import { useApi } from './useApi';

// The page comes with a white background. These are the colors of index.css, which do not reach into the frame.
const colors = '<style>body{background:#f7f6f3}article,details{background:#fff;border-color:#e4e1da}.tile{background:#efece5}</style>';

/** Shows the page that life built. Scripts stay disabled; the same origin is only used to measure its height. */
function Report({ html }: { html: string }) {
  const [height, setHeight] = useState(600);
  const observer = useRef<ResizeObserver | null>(null);
  useEffect(() => () => observer.current?.disconnect(), []);

  return (
    <iframe title="振り返りのレポート" sandbox="allow-same-origin" srcDoc={html + colors} className="block w-full" style={{ height }}
      onLoad={event => {
        const body = event.currentTarget.contentDocument?.body;
        if (!body) return;
        observer.current?.disconnect();
        // Opening an older week changes the height.
        observer.current = new ResizeObserver(() => setHeight(body.scrollHeight));
        observer.current.observe(body);
      }} />
  );
}

export default function Insights({ user }: { user: User }) {
  const { data, failed } = useApi<{ html: string }>(user, '/life/insights');
  useMarkSeen(user.uid, 'insights', latestInsights(data));

  return (
    <div className="space-y-4">
      <PageHeading title="使い方の振り返り" detail="Claude Codeでの作業を週ごとに振り返る" />

      {failed && (
        <p role="alert" className="panel px-6 py-5">
          {data ? '最新の内容を取得できませんでした。前回の内容を表示しています。' : '取得できませんでした。時間をおいて開き直してください。'}
        </p>
      )}
      {!data ? (!failed && <p role="status" className="panel px-6 py-8 text-muted">読み込み中…</p>)
        : <Report html={data.html} />}
    </div>
  );
}
