// Scripts and styles written in the page run; nothing may be fetched from or sent to another place.
const POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'";

/** The policy comes before everything else in the page, so that no part of it loads earlier. */
export const restricted = (html: string) =>
  `<!doctype html><meta http-equiv="Content-Security-Policy" content="${POLICY}">${html.replace(/^<!doctype html>/i, '')}`;
