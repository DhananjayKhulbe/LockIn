import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

/** Shared page frame: safe-area padding, max width on desktop, room for the nav bar. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main
      className={cx('mx-auto w-full max-w-2xl px-4 pb-nav px-safe', className)}
      style={{ paddingTop: 'calc(var(--safe-top) + 0.75rem)' }}
    >
      {children}
    </main>
  );
}

export function PageTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-4 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between gap-3 first:mt-0">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-faint">{children}</h2>
      {action}
    </div>
  );
}
