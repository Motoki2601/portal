import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { API, useApi } from './useApi';
import PageHeading from './components/PageHeading';

interface Drink {
  id: string; number: number; name: string; label: string; type: string; origin: string; ingredient: string; abv: string;
  taste: string; impression: string; again: string; date: string; shop: string; price: string; hasPhoto: boolean;
}

const DETAILS: [keyof Drink, string][] = [
  ['label', 'ラベル表記'], ['type', '種類'], ['origin', '産地'], ['ingredient', '原料'], ['abv', '度数'], ['taste', '味'],
  ['impression', '感想'], ['again', 'また飲みたい'], ['date', '日付'], ['shop', 'お店'], ['price', '値段'],
];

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
        const response = await fetch(`${API}/lab/alcohols/${drink.id}/photo`, {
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

export default function AlcoholPage({ user }: { user: User }) {
  const { data, failed } = useApi<{ items: Drink[] }>(user, '/lab/alcohols');
  // The open record is kept in the history, so that the back gesture returns to the list.
  const [selected, setSelected] = useState<string>(() => history.state?.item ?? '');
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => setSelected(event.state?.item ?? '');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const open = (id: string) => {
    history.pushState({ view: 'recipes', tab: 'alcohol', item: id }, '');
    setSelected(id);
    window.scrollTo(0, 0);
  };
  const drink = data?.items.find(item => item.id === selected);

  if (drink) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={() => history.back()} className="btn btn-outline mt-4">一覧に戻る</button>
        <PageHeading title={drink.name} />
        <dl className="grid grid-cols-[7em_1fr] gap-y-1">
          {DETAILS.map(([key, label]) => (
            <div key={key} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="wrap-anywhere">{drink[key] || '－'}</dd>
            </div>
          ))}
        </dl>
        {drink.hasPhoto && <Photo key={drink.id} user={user} drink={drink} />}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeading title="お酒" detail={data && <>{data.items.length}件</>} />
      {!data ? (
        <p role={failed ? 'alert' : 'status'} className="panel px-6 py-8 text-muted">
          {failed ? 'お酒の記録を取得できませんでした。' : 'お酒の記録を読み込んでいます。'}
        </p>
      ) : data.items.length === 0 ? (
        <p className="panel px-6 py-14 text-center">まだ何もありません。追加は会話で伝えてください。</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-2 pr-2 whitespace-nowrap">#</th>
              <th scope="col" className="py-2 pr-2 whitespace-nowrap">評価</th>
              <th scope="col" className="py-2 pr-2 whitespace-nowrap">名前</th>
              <th scope="col" className="py-2">種類</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map(item => (
              <tr key={item.id} className="border-b border-line">
                <td className="pr-2 tabular-nums">{item.number}</td>
                <td className="pr-2">{item.again || '－'}</td>
                <td className="pr-2">
                  <button type="button" onClick={() => open(item.id)} className="min-h-12 text-left text-accent underline underline-offset-3">{item.name}</button>
                </td>
                <td>{item.type}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
