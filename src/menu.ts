import type { View } from './types';

export const MENUS = [
  { id: 'today', label: '今日', tabs: [{ view: 'today', label: '今日' }] },
  { id: 'report', label: 'レポート', tabs: [
    { view: 'news', label: 'ニュース' }, { view: 'updates', label: 'アップデート' },
    { view: 'expenses', label: '家計' }, { view: 'insights', label: '振り返り' },
  ] },
  { id: 'list', label: 'リスト', tabs: [
    { view: 'wishlist', label: '欲しいもの' }, { view: 'food', label: '食事' },
    { view: 'alcohol', label: 'お酒' }, { view: 'reading', label: '読書' },
  ] },
] as const satisfies readonly { id: string; label: string; tabs: readonly { view: View; label: string }[] }[];

export const menuOf = (view: View) => MENUS.find(menu => menu.tabs.some(tab => tab.view === view)) ?? MENUS[0];
