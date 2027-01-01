import type { WishChanges, WishItem } from './types';

// The form keeps what was typed as text, so that an unfinished entry can be kept and shown again.
export type WishFields = Record<'name' | 'price' | 'rank' | 'why' | 'next' | 'url' | 'tags' | 'memo', string>;
export type FieldErrors = Partial<Record<keyof WishFields, string>>;

export const fieldsOf = (item: WishItem): WishFields => ({
  name: item.name, price: item.price ? String(item.price) : '', rank: String(item.rank), why: item.why ?? '', next: item.next ?? '',
  url: item.url, tags: item.tags.join('、'), memo: item.memo,
});

function parse(fields: WishFields) {
  // 全角の数字、「¥」「円」、桁区切りも受け付ける。空は値段未定（0）
  const price = fields.price.normalize('NFKC').replace(/[,¥円\s]/g, '');
  return {
    name: fields.name.trim(), price: price === '' ? 0 : /^\d+(\.\d+)?$/.test(price) ? Number(price) : NaN, rank: Number(fields.rank),
    why: fields.why.trim(), next: fields.next.trim(), url: fields.url.trim(),
    tags: [...new Set(fields.tags.split(/[、,，]/).map(tag => tag.trim()).filter(Boolean))], memo: fields.memo.trim(),
  };
}

export function errorsOf(fields: WishFields): FieldErrors {
  const { name, price, url } = parse(fields);
  return {
    ...(!name && { name: '名前を入れてください' }),
    ...(!Number.isFinite(price) && { price: '0以上の数字で入れてください' }),
    ...(url && !(/^https?:\/\//.test(url) && URL.canParse(url)) && { url: 'https:// か http:// で始まるURLを入れてください' }),
  };
}

/** `before` is what the form showed when it was opened. Only the fields that the user changed, so that the others stay exactly as they are in Life. */
export function changesOf(before: WishFields, fields: WishFields): WishChanges {
  const was = parse(before), now = parse(fields);
  const names = (Object.keys(before) as (keyof WishFields)[]).filter(name => before[name] !== fields[name] && JSON.stringify(was[name]) !== JSON.stringify(now[name]));
  return Object.fromEntries(names.map(name => [name, now[name]]));
}
