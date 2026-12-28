// Reads one calendar that its owner shared (read only) with the Cloud Run service account.
// No key or user token is stored; request input never reaches Google.
const TOKEN_URL = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=https://www.googleapis.com/auth/calendar.readonly';
const DAY = 86400000;
const JST = 9 * 3600000;

export function createCalendarReader(calendarId, { request = fetch, now = () => new Date() } = {}) {
  if (!calendarId) return null;
  const getJson = async (url, headers) => {
    const response = await request(url, { headers, signal: AbortSignal.timeout(10000), redirect: 'error' });
    if (!response.ok) throw Error('Calendar request failed');
    return response.json();
  };
  return async () => {
    const current = now();
    // Today 00:00 in Japan through the following seven days.
    const start = Math.floor((current.getTime() + JST) / DAY) * DAY - JST;
    const { access_token: token } = await getJson(TOKEN_URL, { 'Metadata-Flavor': 'Google' });
    const query = new URLSearchParams({
      timeMin: new Date(start).toISOString(), timeMax: new Date(start + 7 * DAY).toISOString(),
      singleEvents: 'true', orderBy: 'startTime', maxResults: '250', timeZone: 'Asia/Tokyo',
    });
    const result = await getJson(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${query}`, { Authorization: `Bearer ${token}` });
    return {
      fetchedAt: current.toISOString(),
      truncated: Boolean(result.nextPageToken),
      events: (result.items ?? []).map(event => ({
        title: event.summary ?? '（タイトルなし）',
        allDay: Boolean(event.start.date),
        start: event.start.date ?? event.start.dateTime,
        end: event.end.date ?? event.end.dateTime,
      })),
    };
  };
}
