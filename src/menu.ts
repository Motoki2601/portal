import type { View } from './types';

export const MENUS = [
  { id: 'today', label: '今日', tabs: [{ view: 'today', label: '今日' }] },
  { id: 'read', label: '読む', tabs: [
    { view: 'news', label: 'ニュース' }, { view: 'explainers', label: '解説' }, { view: 'updates', label: 'アップデート' },
  ] },
  { id: 'list', label: 'リスト', tabs: [
    { view: 'wishlist', label: '欲しいもの' }, { view: 'food', label: '食事' },
    { view: 'alcohol', label: 'お酒' }, { view: 'reading', label: '読書' },
  ] },
  { id: 'review', label: '振り返り', tabs: [{ view: 'expenses', label: '家計' }, { view: 'insights', label: '使い方' }] },
] as const satisfies readonly { id: string; label: string; tabs: readonly { view: View; label: string }[] }[];

export const menuOf = (view: View) => MENUS.find(menu => menu.tabs.some(tab => tab.view === view)) ?? MENUS[0];
