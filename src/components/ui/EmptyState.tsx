import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Empty states explain what the screen is for and offer the obvious next action. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-raised text-ink-faint">
        <Icon size={20} />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-medium text-ink">{title}</p>
        <p className="mx-auto max-w-xs text-xs leading-relaxed text-ink-muted">{description}</p>
      </div>
      {action}
    </div>
  );
}
