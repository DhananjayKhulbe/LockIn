import { BarChart3, CalendarCheck, CalendarRange, Settings as SettingsIcon } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cx } from '../../lib/cx';
import { useRouter, type RouteName } from '../../state/router';

const ITEMS: { name: RouteName; label: string; icon: LucideIcon }[] = [
  { name: 'today', label: 'Today', icon: CalendarCheck },
  { name: 'routine', label: 'Routine', icon: CalendarRange },
  { name: 'activity', label: 'Activity', icon: BarChart3 },
  { name: 'settings', label: 'Settings', icon: SettingsIcon },
];

/**
 * Fixed bottom bar. Kept within thumb reach, with 64px-tall targets and the
 * home-indicator inset added below so nothing sits under it on an iPhone.
 */
export function BottomNav() {
  const { route, navigate } = useRouter();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/90 backdrop-blur-xl px-safe"
      style={{ paddingBottom: 'var(--safe-bottom)' }}
    >
      <ul className="mx-auto flex max-w-2xl items-stretch">
        {ITEMS.map((item) => {
          const active = route.name === item.name;
          const Icon = item.icon;
          return (
            <li key={item.name} className="flex-1">
              <button
                type="button"
                onClick={() => navigate({ name: item.name })}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex h-16 w-full flex-col items-center justify-center gap-1 transition-colors',
                  active ? 'text-accent' : 'text-ink-faint hover:text-ink-muted',
                )}
              >
                <Icon size={21} strokeWidth={active ? 2.4 : 1.9} />
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
