// Reads the daily news pages from a private Cloud Storage bucket with the Cloud Run service account.
// No key is stored. Only a checked date reaches the object name.
const TOKEN_URL = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=https://www.googleapis.com/auth/devstorage.read_only';
const DAY = 86400000;
const JST = 9 * 3600000;
const DAYS = 14;
const day = time => new Date(time + JST).toISOString().slice(0, 10);

export const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

export function createNewsReader(bucket, { request = fetch, now = () => new Date() } = {}) {
  if (!bucket) return null;
  const objects = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o`;
  const get = (url, headers) => request(url, { headers, signal: AbortSignal.timeout(10000), redirect: 'error' });
  const authorize = async () => {
    const response = await get(TOKEN_URL, { 'Metadata-Flavor': 'Google' });
    if (!response.ok) throw Error('Storage token request failed');
    return { Authorization: `Bearer ${(await response.json()).access_token}` };
  };
  return {
    // The dates published in the last 14 days in Japan, today included, newest first.
    async list() {
      const today = now().getTime();
      const newest = day(today);
      const oldest = day(today - (DAYS - 1) * DAY);
      const headers = await authorize();
      const query = new URLSearchParams({ prefix: 'news/', startOffset: `news/${oldest}`, fields: 'items(name),nextPageToken' });
      const dates = [];
      let pageToken;
      do {
        if (pageToken) query.set('pageToken', pageToken);
        const response = await get(`${objects}?${query}`, headers);
        if (!response.ok) throw Error('Storage list failed');
        const result = await response.json();
        for (const { name } of result.items ?? []) {
          const date = /^news\/(\d{4}-\d{2}-\d{2})\.html$/.exec(name)?.[1];
          if (date && isDate(date) && date >= oldest && date <= newest) dates.push(date);
        }
        pageToken = result.nextPageToken;
      } while (pageToken);
      return { dates: dates.sort().reverse() };
    },
    // null when there is no page for the date.
    async page(date) {
      if (!isDate(date)) return null;
      const response = await get(`${objects}/${encodeURIComponent(`news/${date}.html`)}?alt=media`, await authorize());
      if (response.status === 404) return null;
      if (!response.ok) throw Error('Storage read failed');
      return { date, html: await response.text() };
    },
  };
}
