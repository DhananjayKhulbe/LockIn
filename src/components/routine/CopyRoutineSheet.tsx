import { useState } from 'react';
import type { TabKind, Weekday } from '../../types';
import { copyRoutine } from '../../db/repository';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { Toggle } from '../ui/Field';
import { useToast } from '../ui/Toast';
import { weekdayLong, weekdayOrder, weekdayShort } from '../../lib/dates';
import { cx } from '../../lib/cx';

const TAB_LABELS: Record<TabKind, string> = {
  food: 'Food',
  workout: 'Workout',
  work: 'Work',
};

/**
 * Copies one weekday's routine onto any number of other days.
 *
 * Direction matters, so the sheet is explicit about it: you pick a source day and the
 * targets it overwrites, and only the selected tabs are touched.
 */
export function CopyRoutineSheet({
  open,
  onClose,
  sourceDay,
  defaultTab,
  weekStartsOn,
}: {
  open: boolean;
  onClose: () => void;
  sourceDay: Weekday;
  defaultTab: TabKind;
  weekStartsOn: 0 | 1;
}) {
  const { toast } = useToast();
  const [targets, setTargets] = useState<Weekday[]>([]);
  const [tabs, setTabs] = useState<TabKind[]>([defaultTab]);
  const [includeRestFlag, setIncludeRestFlag] = useState(true);

  const days = weekdayOrder(weekStartsOn).filter((day) => day !== sourceDay);

  const toggleTarget = (day: Weekday) =>
    setTargets((current) =>
      current.includes(day) ? current.filter((item) => item !== day) : [...current, day],
    );

  const toggleTab = (tab: TabKind) =>
    setTabs((current) =>
      current.includes(tab) ? current.filter((item) => item !== tab) : [...current, tab],
    );

  const apply = async () => {
    await copyRoutine({ from: sourceDay, to: targets, tabs, includeRestFlag });
    toast(`Copied to ${targets.length} day${targets.length === 1 ? '' : 's'}`);
    setTargets([]);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Copy ${weekdayLong(sourceDay)}`}
      description="The selected days will be replaced with a copy of this day."
      footer={
        <div className="flex gap-2">
          <Button className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="flex-1"
            variant="primary"
            disabled={targets.length === 0 || tabs.length === 0}
            onClick={() => void apply()}
          >
            Copy to {targets.length || 'no'} day{targets.length === 1 ? '' : 's'}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-xs font-medium text-ink-muted">Apply to</p>
          <div className="grid grid-cols-3 gap-2">
            {days.map((day) => {
              const selected = targets.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleTarget(day)}
                  className={cx(
                    'h-10 rounded-xl border text-sm font-medium transition-colors',
                    selected
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line bg-raised text-ink-muted hover:text-ink',
                  )}
                >
                  {weekdayShort(day)}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setTargets(days)}>
              Select all
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setTargets([])}>
              Clear
            </Button>
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-ink-muted">What to copy</p>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(TAB_LABELS) as TabKind[]).map((tab) => {
              const selected = tabs.includes(tab);
              return (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleTab(tab)}
                  className={cx(
                    'h-10 rounded-xl border text-sm font-medium transition-colors',
                    selected
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line bg-raised text-ink-muted hover:text-ink',
                  )}
                >
                  {TAB_LABELS[tab]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-raised/50 px-3 py-2">
          <Toggle
            label="Copy recovery-day setting"
            checked={includeRestFlag}
            onChange={setIncludeRestFlag}
          />
        </div>

        <p className="text-xs leading-relaxed text-ink-muted">
          Only future days are affected. Days you have already tracked keep their own history.
        </p>
      </div>
    </Sheet>
  );
}
