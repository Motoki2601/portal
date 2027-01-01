// The daily news pages, news/YYYY-MM-DD.html in Life. Life's shared clone reads them (life-reading.mjs).
const DAY = 86400000;
const JST = 9 * 3600000;
const DAYS = 14;
const day = time => new Date(time + JST).toISOString().slice(0, 10);

export const NEWS = 'news';
export const newsPath = date => `${NEWS}/${date}.html`;
const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

// The dates published in the last 14 days in Japan, today included, newest first.
export function recentDates(paths, time) {
  const dates = paths.map(path => /^news\/(\d{4}-\d{2}-\d{2})\.html$/.exec(path)?.[1]).filter(date => date && isDate(date));
  return dates.filter(date => date >= day(time - (DAYS - 1) * DAY) && date <= day(time)).sort().reverse();
}

export function createNewsReader(source) {
  const list = () => source.read([NEWS], paths => ({ dates: recentDates(paths, source.now().getTime()) }));
  return source && {
    list,
    // null when the list does not have the date, so request input only selects a listed page.
    async page(date) {
      const { dates } = await list();
      return dates.includes(date) ? source.read([newsPath(date)], html => ({ date, html })) : null;
    },
  };
}
