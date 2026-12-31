import { useEffect } from 'react';
import type { Update } from './types';

// What this device has already shown, for the 新着 list on the home screen. Only a short
// fingerprint of each report's newest content is stored, never the content itself.
export type Kind = 'news' | 'updates' | 'expenses' | 'insights';
/** The newest content of a report: its fingerprint and the date to show (YYYY-MM-DD, a label, or ''). */
export interface Latest { version: string; date: string }

// FNV-1a. It only has to tell one version from the next.
function fingerprint(text: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(36);
}

export const latestNews = (data: { dates: string[] } | null): Latest | null =>
  data?.dates.length ? { version: fingerprint(data.dates[0]), date: data.dates[0] } : null;

export function latestUpdates(data: { items: Update[] } | null): Latest | null {
  const date = data?.items[0]?.date;
  if (!date) return null;
  const titles = data.items.filter(item => item.date === date).map(item => item.title);
  return { version: fingerprint(JSON.stringify([date, titles])), date };
}

/** The newest week and, once there are monthly totals, the newest month. */
export interface ExpenseDates { weeks: { end: string }[]; months?: { through: string }[] }
export function latestExpenses(data: ExpenseDates | null): Latest | null {
  const week = data?.weeks[0];
  const month = data?.months?.[0];
  if (!week && !month) return null;
  const dates = [week?.end ?? '', month?.through ?? ''].sort();
  return { version: fingerprint(JSON.stringify(month ? [week, month] : week)), date: dates[1] };
}

// The page life builds starts with the heading "12/29（火）の振り返り". Without one there is no report yet.
export function latestInsights(data: { html: string } | null): Latest | null {
  const heading = data && /<h2>([^<]*)の振り返り<\/h2>/.exec(data.html);
  return data && heading ? { version: fingerprint(data.html), date: heading[1] } : null;
}

const key = (uid: string) => `portal-seen:${uid}`;

export function readSeen(uid: string): Partial<Record<Kind, string>> {
  try {
    return JSON.parse(window.localStorage.getItem(key(uid)) ?? '{}') ?? {};
  } catch {
    return {}; // Storage can be unavailable or broken; everything then counts as new.
  }
}

/** Records that the newest content has been shown. Pass null while nothing is on the screen. */
export function useMarkSeen(uid: string, kind: Kind, latest: Latest | null) {
  const version = latest?.version;
  useEffect(() => {
    if (!version) return;
    try {
      window.localStorage.setItem(key(uid), JSON.stringify({ ...readSeen(uid), [kind]: version }));
    } catch { /* The list on the home screen keeps showing it. */ }
  }, [uid, kind, version]);
}
