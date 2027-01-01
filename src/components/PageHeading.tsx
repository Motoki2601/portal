import type { ReactNode } from 'react';

interface Props {
  title: string;
  detail?: ReactNode;
  action?: ReactNode;
  progress?: string | false | null; // 右上に重ねる。消えても下の内容が動かない
}

export default function PageHeading({ title, detail, action, progress }: Props) {
  return (
    <div className="relative flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-4 pb-2 sm:pt-8">
      <div>
        <h1 className="text-[1.75rem] leading-normal font-bold wrap-anywhere sm:text-4xl sm:leading-[1.4]">{title}</h1>
        <p className="mt-1 min-h-7 text-muted tabular-nums">{detail}</p>
      </div>
      {action}
      {progress && <p role="status" className="absolute top-0 right-0 text-xs text-muted">{progress}</p>}
    </div>
  );
}
