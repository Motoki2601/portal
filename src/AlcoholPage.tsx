import { useEffect, useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { API } from './useApi';
import { useSavedApi } from './saved';
import PageHeading from './components/PageHeading';
import StaleNotice from './components/StaleNotice';

// The fields added later are optional: an older API does not send them.
interface Drink {
  id: string; number: number; name: string; label: string; type: string; origin: string; ingredient: string; abv: string;
  taste: string; impression: string; again: string; date: string; shop: string; price: string; hasPhoto: boolean;
  status?: string; summary?: string; words?: { term: string; meaning: string }[]; notes?: string[]; sources?: { title: string; url: string }[];
}

const DETAILS = [
  ['type', '種類'], ['origin', '産地'], ['ingredient', '原料'], ['abv', '度数'], ['label', 'ラベル表記'],
  ['date', '日付'], ['shop', 'お店'], ['price', '値段'],
] as const;

const shortType = (type: string) => type.split('（')[0];

function Section({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="border-b border-line last:border-b-0">
      <summary className="min-h-12 cursor-pointer py-3 font-bold">{title}</summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

// Each table counts from 1. Only drinks already tasted have a rating.
function DrinkTable({ items, rated, onOpen }: { items: Drink[]; rated?: boolean; onOpen: (id: string) => void }) {
  return (
    <div className="panel px-4">
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-line text-sm">
            <th scope="col" className="w-9 py-2 pr-3">#</th>
            <th scope="col" className="py-2 pr-2">名前</th>
            {rated && <th scope="col" className="py-2 whitespace-nowrap">評価</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={item.id} className="border-b border-line align-top last:border-b-0">
              <td className="py-3 pr-3 tabular-nums">{index + 1}</td>
              <td className="py-1 pr-2">
                <button type="button" onClick={() => onOpen(item.id)} className="min-h-10 text-left text-accent underline underline-offset-3 wrap-anywhere">{item.name}</button>
                <p className="pb-2 text-sm text-muted wrap-anywhere">{[shortType(item.type), item.summary].filter(Boolean).join('｜')}</p>
              </td>
              {rated && <td className="py-3">{item.again || '－'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// The photo needs the login token, so it cannot be an ordinary image address.
function Photo({ user, drink }: { user: User; drink: Drink }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let created = '';
    async function load() {
      try {
        const token = await user.getIdToken();
        const response = await fetch(`${API}/life/alcohols/${drink.id}/photo`, {
          headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', credentials: 'omit', redirect: 'error',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
        });
        if (!response.ok) throw Error();
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        created = URL.createObjectURL(blob);
        setUrl(created);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => { controller.abort(); if (created) URL.revokeObjectURL(created); };
  }, [user, drink.id]);

  if (failed) return <p role="alert" className="text-muted">写真を取得できませんでした。</p>;
  return url ? <img src={url} alt={`${drink.name}の写真`} className="mx-auto max-h-[70dvh] rounded-xl" />
    : <p role="status" className="text-muted">写真を読み込んでいます。</p>;
}

export default function AlcoholPage({ user }: { user: User | null }) {
  const { data, failed, previous } = useSavedApi<{ items: Drink[] }>(user, '/life/alcohols');
  // The open record is kept in the history, so that the back gesture returns to the list.
  const [selected, setSelected] = useState<string>(() => history.state?.item ?? '');
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => setSelected(event.state?.item ?? '');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const open = (id: string) => {
    history.pushState({ view: 'alcohol', item: id }, '');
    setSelected(id);
    window.scrollTo(0, 0);
  };
  const drink = data?.items.find(item => item.id === selected);
  const wanted = data?.items.filter(item => item.status === '飲みたい') ?? [];
  const tasted = data?.items.filter(item => item.status !== '飲みたい') ?? [];

  if (drink) {
    const details = DETAILS.filter(([key]) => drink[key]);
    const words = drink.words ?? [];
    const notes = drink.notes ?? [];
    const sources = drink.sources ?? [];
    return (
      <div className="space-y-4">
        <button type="button" onClick={() => history.back()} className="btn btn-outline mt-4">一覧に戻る</button>
        <PageHeading title={drink.name} detail={drink.again && <>また飲みたい {drink.again}</>} />
        {drink.summary && <p className="panel px-4 py-3 text-lg wrap-anywhere">{drink.summary}</p>}
        {(drink.impression || drink.taste) && (
          <section className="panel px-4 py-3">
            <h2 className="font-bold">自分の感想</h2>
            {drink.impression && <p className="wrap-anywhere">{drink.impression}</p>}
            {drink.taste && <p className="wrap-anywhere">{drink.taste}</p>}
          </section>
        )}
        <div className="panel px-4 empty:hidden">
          {words.length > 0 && (
            <Section title="言葉の意味">
              <ul className="space-y-1">{words.map(({ term, meaning }) => <li key={term} className="wrap-anywhere"><b>{term}</b>：{meaning}</li>)}</ul>
            </Section>
          )}
          {details.length > 0 && (
            <Section title="基本情報" open>
              <dl className="grid grid-cols-[6em_1fr] gap-y-1">
                {details.map(([key, label]) => (
                  <div key={key} className="contents">
                    <dt className="text-muted">{label}</dt>
                    <dd className="wrap-anywhere">{drink[key]}</dd>
                  </div>
                ))}
              </dl>
            </Section>
          )}
          {(notes.length > 0 || sources.length > 0) && (
            <Section title="ネットの情報">
              <ul className="list-disc space-y-1 pl-5">{notes.map(note => <li key={note} className="wrap-anywhere">{note}</li>)}</ul>
              {sources.length > 0 && (
                <p className="mt-2 text-sm">参考：{sources.map(({ title, url }) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer" className="mr-3 inline-block py-2 text-accent underline wrap-anywhere">{title}</a>
                ))}</p>
              )}
            </Section>
          )}
        </div>
        {drink.hasPhoto && user && <Photo key={drink.id} user={user} drink={drink} />}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeading title="お酒" detail={data && <>{tasted.length}件{previous && !failed && <span role="status" className="ml-4 text-sm">更新中…</span>}</>} />
      {data && failed && <StaleNotice />}
      {!data ? (
        <p role={failed ? 'alert' : 'status'} className="panel px-6 py-8 text-muted">
          {failed ? 'お酒の記録を取得できませんでした。' : 'お酒の記録を読み込んでいます。'}
        </p>
      ) : data.items.length === 0 ? (
        <p className="panel px-6 py-14 text-center">まだ何もありません。追加は会話で伝えてください。</p>
      ) : (
        <>
          {tasted.length > 0 && <DrinkTable items={tasted} rated onOpen={open} />}
          {wanted.length > 0 && (
            <section>
              <h2 className="pt-2 pb-2 font-bold">飲みたい</h2>
              <DrinkTable items={wanted} onOpen={open} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
