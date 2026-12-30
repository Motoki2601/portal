import type { WishItem, WishStatus } from './types';

export const STATUS_LABELS: Record<WishStatus, string> = {
  interested: '気になる', comparing: '比較中', decided: '買うと決めた', bought: '買った', dropped: 'やめた',
};

export const statusOf = (item: WishItem): WishStatus => item.status ?? (item.purchased ? 'bought' : 'interested');
export const isClosed = (item: WishItem) => ['bought', 'dropped'].includes(statusOf(item));
