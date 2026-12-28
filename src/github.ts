const API = 'https://api.github.com/repos/Motoki2601/life';
const BRANCH = 'main';

export class GithubError extends Error {
  status: number;
  constructor(status: number) {
    super(`GitHub API responded with ${status}`);
    this.status = status;
  }
}

export interface GithubFile { text: string; sha: string }

function decode(base64: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(base64.replace(/\s/g, '')), char => char.charCodeAt(0)));
}

function encode(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

// The repository and branch are fixed. The token is read for every request so
// that connecting or disconnecting takes effect immediately.
export function createGithubClient(
  getToken: () => string | null,
  onUnauthorized: (token: string) => void = () => {},
  request: typeof fetch = (...args) => fetch(...args),
) {
  async function call(path: string, init: RequestInit = {}): Promise<Response> {
    const token = getToken();
    if (!token) throw new GithubError(401);
    const response = await request(API + path, {
      ...init,
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(20000),
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        Authorization: `Bearer ${token}`,
      },
    });
    if (response.status === 401) onUnauthorized(token);
    if (!response.ok) throw new GithubError(response.status);
    return response;
  }

  const checkAccess = async (): Promise<void> => { await call(''); };

  return {
    checkAccess,

    /** Returns null only when the repository is reachable and the file does not exist. */
    async read(path: string): Promise<GithubFile | null> {
      let response: Response;
      try {
        response = await call(`/contents/${path}?ref=${BRANCH}`);
      } catch (error) {
        if (!(error instanceof GithubError) || error.status !== 404) throw error;
        // GitHub also answers 404 when the token cannot see the repository.
        await checkAccess();
        return null;
      }
      const file = await response.json() as { content?: string; encoding?: string; sha: string };
      if (file.encoding !== 'base64' || typeof file.content !== 'string') throw new Error('Unsupported file');
      return { text: decode(file.content), sha: file.sha };
    },

    /** Without sha this only creates; with sha it only replaces that exact version. */
    async write(path: string, text: string, message: string, sha?: string): Promise<void> {
      await call(`/contents/${path}`, {
        method: 'PUT',
        body: JSON.stringify({ message, content: encode(text), branch: BRANCH, ...(sha && { sha }) }),
      });
    },
  };
}

export type GithubClient = ReturnType<typeof createGithubClient>;
