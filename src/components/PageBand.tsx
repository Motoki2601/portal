import type { ReactNode } from 'react';

/** 各ページの先頭に置く、その場所の色の帯。 */
export default function PageBand({ title, detail, action }: { title: string; detail?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-3xl bg-tone px-6 pt-8 pb-6 text-on-tone sm:px-8 sm:pt-12 sm:pb-7">
      <div>
        <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-2 min-h-6 tabular-nums">{detail}</p>
      </div>
      {action}
    </div>
  );
}
