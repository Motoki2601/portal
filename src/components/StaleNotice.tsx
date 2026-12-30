/** Says that the earlier content is still on the screen because the refresh failed. */
export default function StaleNotice({ className = 'panel px-6 py-5' }: { className?: string }) {
  return <p role="alert" className={className}>最新の内容を取得できませんでした。前回の内容を表示しています。</p>;
}
