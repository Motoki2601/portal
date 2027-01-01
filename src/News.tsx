import { useState } from 'react';
import type { User } from 'firebase/auth';
import { latestNews, useMarkSeen } from './seen';
import { useApi } from './useApi';
import StaleNotice from './components/StaleNotice';

const label = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short', timeZone: 'UTC' });
const failedText = '取得できませんでした。時間をおいて開き直してください。';

/** Shows the page as it was built. No scripts and no access to the portal; links open in a new tab. */
function Page({ user, date, dates, datesFailed }: { user: User; date: string; dates: string[]; datesFailed: boolean }) {
  const { data, failed } = useApi<{ html: string }>(user, `/news/${date}`);
  // Only the newest page counts as having seen the news.
  useMarkSeen(user.uid, 'news', data && date === dates[0] ? latestNews({ dates }) : null);
  if (!data) return failed ? <p role="alert" className="px-4 py-6">{failedText}</p> : <p role="status" className="px-4 py-6 text-muted">読み込み中…</p>;
  return (
    <>
      {(failed || datesFailed) && <StaleNotice className="px-4 py-2 text-sm sm:px-6" />}
      <iframe title={`${label(date)}のニュース`} sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={data.html} className="block min-h-0 w-full flex-1" />
    </>
  );
}

export default function News({ user }: { user: User }) {
  const { data, failed } = useApi<{ dates: string[] }>(user, '/news');
  const [chosen, setChosen] = useState('');
  const date = data?.dates.includes(chosen) ? chosen : data?.dates[0];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h1 className="sr-only">ニュース</h1>
      {failed && !date && <p role="alert" className="px-4 py-6">{failedText}</p>}
      {!data && !failed && <p role="status" className="px-4 py-6 text-muted">読み込み中…</p>}
      {data && !date && <p className="px-4 py-6 text-muted">直近2週間のまとめはありません。</p>}
      {data && date && (
        <>
          <ul aria-label="公開した日" className="band flex shrink-0 gap-2 overflow-x-auto border-b border-line px-4 py-2 sm:px-6">
            {data.dates.map(item => (
              <li key={item}>
                <button type="button" onClick={() => setChosen(item)} aria-pressed={item === date}
                  className={`min-h-11 rounded-lg border px-3 text-sm whitespace-nowrap tabular-nums ${item === date ? 'border-accent bg-accent font-bold text-white' : 'border-line hover:bg-subtle'}`}>
                  {label(item)}
                </button>
              </li>
            ))}
          </ul>
          <Page key={date} user={user} date={date} dates={data.dates} datesFailed={failed} />
        </>
      )}
    </div>
  );
}
