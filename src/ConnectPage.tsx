import { useState, type FormEvent } from 'react';
import { GithubError } from './github';
import { connect } from './session';

const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new?name=portal&target_name=Motoki2601&contents=write';

export default function ConnectPage({ expired }: { expired: boolean }) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await connect(token.trim());
    } catch (cause) {
      setError(cause instanceof GithubError && cause.status === 401
        ? 'トークンが正しくないか、期限が切れています。'
        : cause instanceof GithubError && (cause.status === 403 || cause.status === 404)
          ? 'lifeリポジトリを読めません。対象リポジトリとContents権限を確認してください。'
          : 'GitHubに接続できませんでした。通信状況を確認してください。');
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10 bg-gradient-to-b from-white via-white to-slate-50">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5">
        <h1 className="text-xl font-bold tracking-tight text-indigo-900 text-center">✦ マイポータル</h1>
        {expired && <p role="alert" className="text-sm text-rose-700">トークンの期限が切れたか、無効になりました。新しいトークンを登録してください。</p>}
        <div className="text-sm text-slate-600 leading-relaxed space-y-2">
          <p>この端末をGitHubに接続します。登録は初回だけです。</p>
          <ol className="list-decimal pl-5 space-y-1">
            <li><a href={TOKEN_URL} target="_blank" rel="noreferrer" className="text-indigo-700 underline">GitHubでトークンを作成</a>する</li>
            <li>Repository accessは「Only select repositories」で<b>life</b>だけを選ぶ</li>
            <li>PermissionsはContentsを「Read and write」にする</li>
            <li>作成したトークンを下に貼り付ける</li>
          </ol>
        </div>
        {/* A username lets the phone's password manager save and refill the token. */}
        <input type="text" name="username" autoComplete="username" value="portal-github" readOnly hidden />
        <label className="block text-sm font-medium text-slate-700">
          トークン
          <input
            type="password" name="password" autoComplete="current-password" required
            value={token} onChange={event => setToken(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base"
          />
        </label>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <button
          type="submit" disabled={busy || !token.trim()}
          className="w-full bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white px-6 py-3 rounded-2xl text-sm font-semibold transition-all"
        >
          {busy ? '確認中…' : '接続する'}
        </button>
      </form>
    </div>
  );
}
