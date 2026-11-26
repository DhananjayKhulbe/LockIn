import { useMemo, useState } from 'react';
import { Apple, Briefcase, Dumbbell, MoreHorizontal } from 'lucide-react';
import type { DateKey, TabKind } from '../types';
import { Page } from '../components/layout/Page';
import { DayHeader } from '../components/today/DayHeader';
import { DayStats } from '../components/today/DayStats';
import { DayTabPanel } from '../components/today/DayTabPanel';
import { DayOptionsSheet } from '../components/today/DayOptionsSheet';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { Button } from '../components/ui/Button';
import { useRouter } from '../state/router';
import { useCategories, useDaySeries, useDayView, useStreakStats } from '../state/useData';
import { completionBlurb, tabProgress } from '../lib/scoring';
import { endOfWeek, isFuture, startOfWeek } from '../lib/dates';
import { useSettings } from '../state/useData';

const TAB_ICONS = {
  food: Apple,
  workout: Dumbbell,
  work: Briefcase,
} as const;

/**
 * The screen the app opens on: one calendar day, three tabs, everything editable.
 */
export function TodayPage({ today }: { today: DateKey }) {
  const { route, navigate } = useRouter();
  const date = route.date ?? today;
  const [tab, setTab] = useState<TabKind>('food');
  const [optionsOpen, setOptionsOpen] = useState(false);

  const settings = useSettings();
  const view = useDayView(date, today);
  const categories = useCategories();
  const stats = useStreakStats(today);

  const weekStartsOn = settings?.weekStartsOn ?? 0;
  const week = useDaySeries(
    startOfWeek(today, weekStartsOn),
    endOfWeek(today, weekStartsOn),
    today,
  );

  const progress = useMemo(() => {
    if (!view) return undefined;
    return {
      food: tabProgress(view.tasks, 'food'),
      workout: tabProgress(view.tasks, 'workout'),
      work: tabProgress(view.tasks, 'work'),
    };
  }, [view]);

  const completion = useMemo(() => {
    if (!view || !settings || !progress) return 0;
    const parts: { done: number; total: number }[] = [];
    if (settings.includeWorkoutInScore && !view.record.workoutRest) parts.push(progress.workout);
    if (settings.includeWorkInScore) parts.push(progress.work);
    const total = parts.reduce((sum, part) => sum + part.total, 0);
    const done = parts.reduce((sum, part) => sum + part.done, 0);
    return total === 0 ? 1 : done / total;
  }, [view, settings, progress]);

  if (!view || !progress) {
    return (
      <Page>
        <div className="space-y-3">
          <div className="h-16 animate-pulse rounded-2xl bg-card" />
          <div className="h-32 animate-pulse rounded-2xl bg-card" />
          <div className="h-48 animate-pulse rounded-2xl bg-card" />
        </div>
      </Page>
    );
  }

  const scoredDone =
    (settings?.includeWorkoutInScore && !view.record.workoutRest ? progress.workout.done : 0) +
    (settings?.includeWorkInScore ? progress.work.done : 0);
  const scoredTotal =
    (settings?.includeWorkoutInScore && !view.record.workoutRest ? progress.workout.total : 0) +
    (settings?.includeWorkInScore ? progress.work.total : 0);

  const blurb = isFuture(date, today)
    ? 'Planned from your weekly routine'
    : !view.materialized
      ? 'No record for this day — showing your routine. Tick anything to start one.'
      : completionBlurb({
          status: view.record.status,
          scoredDone,
          scoredTotal,
          success: scoredTotal === 0 || completion + 1e-9 >= (settings?.streakThreshold ?? 0.7),
        });

  return (
    <Page>
      <DayHeader
        date={date}
        today={today}
        status={view.record.status}
        onChangeDate={(next) =>
          navigate({ name: 'today', date: next === today ? undefined : next }, { replace: true })
        }
      />

      <DayStats
        completion={completion}
        blurb={blurb}
        stats={stats}
        week={week?.series ?? []}
        today={today}
      />

      <div className="mt-4 flex items-center gap-2">
        <SegmentedControl
          label="Day sections"
          className="flex-1"
          value={tab}
          onChange={setTab}
          segments={[
            {
              value: 'food',
              label: 'Food',
              badge: progress.food.allTotal > 0 ? `${progress.food.allDone}/${progress.food.allTotal}` : undefined,
            },
            {
              value: 'workout',
              label: 'Workout',
              badge: progress.workout.total > 0 ? `${progress.workout.done}/${progress.workout.total}` : undefined,
            },
            {
              value: 'work',
              label: 'Work',
              badge: progress.work.total > 0 ? `${progress.work.done}/${progress.work.total}` : undefined,
            },
          ]}
        />
        <Button
          variant="secondary"
          icon
          aria-label="Day options"
          onClick={() => setOptionsOpen(true)}
        >
          <MoreHorizontal size={18} />
        </Button>
      </div>

      <div className="mt-4">
        <DayTabPanel
          key={tab}
          date={date}
          tab={tab}
          view={view}
          categories={categories}
          banner={<TabBanner tab={tab} workoutRest={view.record.workoutRest} />}
        />
      </div>

      <DayOptionsSheet
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        date={date}
        view={view}
        tab={tab}
      />
    </Page>
  );
}

/** Short, non-judgemental context line at the top of each tab. */
function TabBanner({ tab, workoutRest }: { tab: TabKind; workoutRest: boolean }) {
  const Icon = TAB_ICONS[tab];
  if (tab === 'workout' && workoutRest) {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-info/30 bg-info/10 px-3 py-2.5">
        <Icon size={15} className="mt-0.5 shrink-0 text-info" />
        <p className="text-xs leading-relaxed text-ink">
          Recovery day. Resting counts as following your plan — anything below is optional.
        </p>
      </div>
    );
  }
  if (tab === 'food') {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-line bg-raised/40 px-3 py-2.5">
        <Icon size={15} className="mt-0.5 shrink-0 text-ink-muted" />
        <p className="text-xs leading-relaxed text-ink-muted">
          Reminders, not rules. Food never affects your completion or streaks, so eat extra,
          swap meals or skip the optional ones freely.
        </p>
      </div>
    );
  }
  return null;
}
