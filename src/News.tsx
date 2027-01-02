import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { dayLabel, newsPage } from './newsPage';
import { latestNews, useMarkSeen } from './seen';
import { useApi } from './useApi';
import StaleNotice from './components/StaleNotice';

const failedText = '取得できませんでした。時間をおいて開き直してください。';
const notice = 'px-4 py-2 text-sm sm:px-6';

interface Result { html: string | null; failed: boolean }

/** Loads one day and shows nothing. The number of days varies, and a hook cannot be called in a loop. */
function Day({ user, date, onResult }: { user: User; date: string; onResult: (date: string, result: Result) => void }) {
  const { data, failed } = useApi<{ html: string }>(user, `/news/${date}`);
  const html = data?.html ?? null;
  // Before the browser paints, so that a kept page does not flash "loading".
  useLayoutEffect(() => onResult(date, { html, failed }), [onResult, date, html, failed]);
  return null;
}

/** Every day in one frame. No scripts and no access to the portal; links open in a new tab. */
function Days({ user, dates, datesFailed }: { user: User; dates: string[]; datesFailed: boolean }) {
  const [results, setResults] = useState<Record<string, Result>>({});
  const onResult = useCallback((date: string, result: Result) => setResults(previous => ({ ...previous, [date]: result })), []);

  // A frame that changes starts again from the top, so it waits until every day has an answer.
  const settled = dates.every(date => results[date] && (results[date].html !== null || results[date].failed));
  const page = useMemo(() => {
    const days = dates.flatMap(date => results[date]?.html != null ? [{ date, html: results[date].html }] : []);
    return settled && days.length ? newsPage(days) : null;
  }, [settled, dates, results]);
  const missing = dates.filter(date => results[date]?.failed && results[date].html === null);
  const stale = datesFailed || dates.some(date => results[date]?.failed && results[date].html !== null);
  // Only the newest day counts as having seen the news.
  useMarkSeen(user.uid, 'news', page && !missing.includes(dates[0]) ? latestNews({ dates }) : null);

  return (
    <>
      {dates.map(date => <Day key={date} user={user} date={date} onResult={onResult} />)}
      {!settled && <p role="status" className="px-4 py-6 text-muted">読み込み中…</p>}
      {settled && !page && <p role="alert" className="px-4 py-6">{failedText}</p>}
      {page && (
        <>
          {stale && <StaleNotice className={notice} />}
          {missing.length > 0 && <p role="alert" className={notice}>{missing.map(dayLabel).join('、')}のまとめは取得できませんでした。</p>}
          <iframe title="ニュース" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={page} className="block min-h-0 w-full flex-1" />
        </>
      )}
    </>
  );
}

export default function News({ user }: { user: User }) {
  const { data, failed } = useApi<{ dates: string[] }>(user, '/news');
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h1 className="sr-only">ニュース</h1>
      {!data ? (failed ? <p role="alert" className="px-4 py-6">{failedText}</p> : <p role="status" className="px-4 py-6 text-muted">読み込み中…</p>)
        : data.dates.length === 0 ? (
          <>
            {failed && <StaleNotice className={notice} />}
            <p className="px-4 py-6 text-muted">直近2週間のまとめはありません。</p>
          </>
        ) : <Days key={user.uid} user={user} dates={data.dates} datesFailed={failed} />}
    </div>
  );
}
