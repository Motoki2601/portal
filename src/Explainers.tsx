import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import PageHeading from './components/PageHeading';
import StaleNotice from './components/StaleNotice';
import { restricted } from './explainerPage';
import { useApi } from './useApi';

interface Item { id: string; title: string; date: string }

const label = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' });
const failedText = '取得できませんでした。時間をおいて開き直してください。';

/** Without allow-same-origin, the page's scripts cannot reach the portal, its login or its storage. */
function Page({ user, item }: { user: User; item: Item }) {
  const { data, failed } = useApi<{ html: string }>(user, `/life/explainers/${item.id}`);
  return (
    <>
      <div className="band flex shrink-0 items-center justify-between gap-4 border-b border-line px-4 sm:px-6">
        <button type="button" onClick={() => history.back()} className="-ml-1 flex min-h-12 items-center gap-1 pr-3 font-bold text-accent">
          <ChevronLeft size={20} aria-hidden="true" />一覧
        </button>
        <p className="text-sm text-muted tabular-nums">{label(item.date)}</p>
      </div>
      {data && failed && <StaleNotice className="px-4 py-2 text-sm sm:px-6" />}
      {data ? <iframe title={item.title} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" srcDoc={restricted(data.html)} className="block min-h-0 w-full flex-1" />
        : failed ? <p role="alert" className="px-4 py-6">{failedText}</p>
        : <p role="status" className="px-4 py-6 text-muted">読み込み中…</p>}
    </>
  );
}

export default function Explainers({ user }: { user: User }) {
  const { data, failed } = useApi<{ items: Item[] }>(user, '/life/explainers');
  // The open page is a history entry, so that the phone's back gesture returns to the list.
  const [open, setOpen] = useState<string | undefined>(() => history.state?.explainer);
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => setOpen(event.state?.explainer);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const show = (id: string) => {
    history.pushState({ view: 'explainers', explainer: id }, '');
    setOpen(id);
  };
  const item = data?.items.find(({ id }) => id === open);

  if (item) return <div className="flex min-h-0 flex-1 flex-col"><Page key={item.id} user={user} item={item} /></div>;
  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pt-4 pb-8 sm:px-6">
      <PageHeading title="解説" detail="図で読む、しくみの説明" />
      {failed && (data ? <StaleNotice className="panel px-6 py-5" /> : <p role="alert" className="panel px-6 py-5">{failedText}</p>)}
      {!data ? (!failed && <p role="status" className="panel px-6 py-8 text-muted">読み込み中…</p>)
        : data.items.length === 0 ? <p className="panel px-6 py-8 text-muted">解説はまだありません。</p>
        : (
          <ul className="panel divide-y divide-line px-4 sm:px-6">
            {data.items.map(({ id, title, date }) => (
              <li key={id}>
                <button type="button" onClick={() => show(id)} className="group flex w-full items-center gap-3 py-3.5 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg leading-normal font-bold wrap-anywhere underline-offset-3 group-hover:underline">{title}</span>
                    <span className="block text-sm text-muted tabular-nums">{label(date)}</span>
                  </span>
                  <ChevronRight size={18} aria-hidden="true" className="-mr-1 shrink-0 text-muted" />
                </button>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
