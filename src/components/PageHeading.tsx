import type { ReactNode } from 'react';

export default function PageHeading({ title, detail, action }: { title: string; detail?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-4 pb-2 sm:pt-8">
      <div>
        <h1 className="text-[1.75rem] leading-normal font-bold wrap-anywhere sm:text-4xl sm:leading-[1.4]">{title}</h1>
        <p className="mt-1 min-h-7 text-muted tabular-nums">{detail}</p>
      </div>
      {action}
    </div>
  );
}
