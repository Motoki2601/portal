import { createPrivateKey, sign } from 'node:crypto';

const githubApi = 'https://api.github.com';
const repository = 'Motoki2601/life';
const contentsUrl = `${githubApi}/repos/${repository}/contents/notes/reading_log.md?ref=main`;
const maxMarkdownBytes = 1024 * 1024;

function appJwt(appId, privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ iss: appId, iat: now - 60, exp: now + 540 })).toString('base64url');
  const data = `${header}.${payload}`;
  const signature = sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url');
  return `${data}.${signature}`;
}

export function createReadingSource({ appId, installationId, privateKey, fetcher = fetch }) {
  if (!/^\d+$/.test(appId ?? '') || !/^\d+$/.test(installationId ?? '')) {
    throw Error('The reading shelf requires GitHub App and installation IDs');
  }
  const key = createPrivateKey(privateKey);
  if (key.asymmetricKeyType !== 'rsa') throw Error('The reading shelf requires a GitHub App RSA key');

  async function request(url, token, init = {}) {
    const response = await fetcher(url, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...init.headers,
      },
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw Error('GitHub request failed');
    return response.json();
  }

  return async () => {
    const installation = await request(`${githubApi}/app/installations/${installationId}/access_tokens`, appJwt(appId, key), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repositories: ['life'], permissions: { contents: 'read' } }),
    });
    if (typeof installation.token !== 'string' || !installation.token) throw Error('GitHub token unavailable');

    const item = await request(contentsUrl, installation.token);
    if (item.type !== 'file' || item.encoding !== 'base64' || typeof item.content !== 'string' ||
        !Number.isInteger(item.size) || item.size <= 0 || item.size > maxMarkdownBytes) {
      throw Error('GitHub reading log unavailable');
    }
    const markdown = Buffer.from(item.content, 'base64');
    if (markdown.length !== item.size) throw Error('GitHub reading log is incomplete');
    return new TextDecoder('utf-8', { fatal: true }).decode(markdown);
  };
}
