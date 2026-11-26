import { useEffect, useState } from 'react';
import { RotateCcw, Upload } from 'lucide-react';
import type { DateKey, DayStatus, TabKind } from '../../types';
import type { DayView } from '../../db/repository';
import {
  promoteDayToTemplate,
  resetDayFromTemplate,
  setDayNote,
  setDayStatus,
  setDayWorkoutRest,
} from '../../db/repository';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { SelectField, TextArea, Toggle } from '../ui/Field';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { weekdayLong } from '../../lib/dates';
import { weekdayOf } from '../../lib/dates';

const STATUS_OPTIONS: { value: DayStatus; label: string; hint: string }[] = [
  { value: 'normal', label: 'Normal day', hint: 'Scored against the plan.' },
  { value: 'rest', label: 'Rest day', hint: 'Counts as on plan.' },
  { value: 'sick', label: 'Sick day', hint: 'Counts as on plan.' },
  { value: 'off', label: 'Planned day off', hint: 'Counts as on plan.' },
];

/**
 * Per-day settings: how the day should be treated, a note, and the two escape
 * hatches between a day and the weekly template.
 */
export function DayOptionsSheet({
  open,
  onClose,
  date,
  view,
  tab,
}: {
  open: boolean;
  onClose: () => void;
  date: DateKey;
  view: DayView;
  tab: TabKind;
}) {
  const { toast } = useToast();
  const [note, setNote] = useState(view.record.note ?? '');
  const [confirm, setConfirm] = useState<'reset' | 'promote' | null>(null);

  useEffect(() => {
    if (open) setNote(view.record.note ?? '');
  }, [open, view.record.note]);

  const status = view.record.status;
  const hint = STATUS_OPTIONS.find((option) => option.value === status)?.hint ?? '';

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title="Day options"
        description="These changes apply to this day only."
        footer={
          <Button
            className="w-full"
            variant="primary"
            onClick={() => {
              void setDayNote(date, note);
              onClose();
            }}
          >
            Done
          </Button>
        }
      >
        <div className="space-y-5">
          <div className="space-y-1.5">
            <SelectField
              label="How should this day count?"
              value={status}
              onChange={(event) => void setDayStatus(date, event.target.value as DayStatus)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectField>
            <p className="text-xs text-ink-muted">{hint}</p>
          </div>

          <div className="rounded-xl border border-line bg-raised/50 px-3 py-2">
            <Toggle
              label="Recovery day"
              description="Workout items stop being scored. Resting counts as following the plan."
              checked={view.record.workoutRest}
              onChange={(value) => void setDayWorkoutRest(date, value)}
            />
          </div>

          <TextArea
            label="Note"
            hint="optional"
            value={note}
            placeholder="How did today go?"
            onChange={(event) => setNote(event.target.value)}
          />

          <div className="space-y-2 border-t border-line pt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">
              Sync with the weekly routine
            </p>
            <Button className="w-full justify-start" onClick={() => setConfirm('promote')}>
              <Upload size={15} />
              Save this day&apos;s {tab} as every {weekdayLong(weekdayOf(date))}
            </Button>
            <Button className="w-full justify-start" onClick={() => setConfirm('reset')}>
              <RotateCcw size={15} />
              Reset this day from the routine
            </Button>
          </div>
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirm === 'promote'}
        tone="primary"
        title="Update the weekly routine?"
        description={`The ${tab} sections and items from this day will replace the recurring ${weekdayLong(
          weekdayOf(date),
        )} ${tab} routine. Past days keep their own history.`}
        confirmLabel="Update routine"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void promoteDayToTemplate(date, tab).then(() => {
            toast('Weekly routine updated');
            onClose();
          });
        }}
      />

      <ConfirmDialog
        open={confirm === 'reset'}
        title="Reset this day?"
        description="This day will be rebuilt from your weekly routine. Anything you ticked off or added today will be lost."
        confirmLabel="Reset day"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void resetDayFromTemplate(date).then(() => {
            toast('Day reset from routine');
            onClose();
          });
        }}
      />
    </>
  );
}
