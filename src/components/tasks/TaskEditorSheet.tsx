import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { Category, TabKind, TaskSpec } from '../../types';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { NumberField, SelectField, TextArea, TextField, Toggle } from '../ui/Field';

export interface TaskDraft extends TaskSpec {
  sectionId?: string;
  actualMinutes?: number;
  actualCount?: number;
  /** Day-level only: consciously dropped today, removed from the denominator. */
  skipped?: boolean;
}

function emptyDraft(): TaskDraft {
  return { title: '', optional: false, priority: 'medium' };
}

/**
 * One form for every kind of task. Which fields appear depends on the tab, so a
 * meal reminder does not ask for sets and reps and a LeetCode target does not ask
 * for a plank duration.
 */
export function TaskEditorSheet({
  open,
  onClose,
  tab,
  categories,
  initial,
  sections,
  showActuals = false,
  title,
  submitLabel = 'Save',
  onSubmit,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  tab: TabKind;
  categories: Category[];
  initial?: TaskDraft | undefined;
  sections?: { id: string; title: string }[];
  showActuals?: boolean;
  title: string;
  submitLabel?: string;
  onSubmit: (draft: TaskDraft) => void;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState<TaskDraft>(initial ?? emptyDraft());

  // Re-seed the form whenever a different task is opened.
  useEffect(() => {
    if (open) setDraft(initial ?? emptyDraft());
  }, [open, initial]);

  const patch = (next: Partial<TaskDraft>) => setDraft((current) => ({ ...current, ...next }));

  const submit = () => {
    if (draft.title.trim().length === 0) return;
    onSubmit({ ...draft, title: draft.title.trim() });
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex items-center gap-2">
          {onDelete ? (
            <Button variant="danger" icon aria-label="Delete task" onClick={onDelete}>
              <Trash2 size={16} />
            </Button>
          ) : null}
          <Button className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="flex-1"
            variant="primary"
            onClick={submit}
            disabled={draft.title.trim().length === 0}
          >
            {submitLabel}
          </Button>
        </div>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <TextField
          label="Title"
          value={draft.title}
          autoFocus
          placeholder={
            tab === 'food'
              ? 'Greek yogurt bowl'
              : tab === 'workout'
                ? 'Push-ups'
                : 'LeetCode: solve 2 problems'
          }
          onChange={(event) => patch({ title: event.target.value })}
        />

        {sections && sections.length > 0 ? (
          <SelectField
            label="Section"
            value={draft.sectionId ?? sections[0]?.id ?? ''}
            onChange={(event) => patch({ sectionId: event.target.value })}
          >
            {sections.map((section) => (
              <option key={section.id} value={section.id}>
                {section.title}
              </option>
            ))}
          </SelectField>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="Time"
            hint="optional"
            type="time"
            value={draft.scheduledTime ?? ''}
            onChange={(event) => patch({ scheduledTime: event.target.value || undefined })}
          />
          {tab !== 'food' ? (
            <NumberField
              label="Target minutes"
              hint="optional"
              value={draft.durationMinutes}
              onValueChange={(value) => patch({ durationMinutes: value })}
            />
          ) : null}
        </div>

        {tab === 'workout' ? (
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label="Sets"
              hint="optional"
              value={draft.sets}
              onValueChange={(value) => patch({ sets: value })}
            />
            <NumberField
              label="Reps"
              hint="optional"
              value={draft.reps}
              onValueChange={(value) => patch({ reps: value })}
            />
          </div>
        ) : null}

        {tab === 'work' ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <SelectField
                label="Category"
                value={draft.categoryId ?? ''}
                onChange={(event) => patch({ categoryId: event.target.value || undefined })}
              >
                <option value="">None</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </SelectField>
              <NumberField
                label="Target count"
                hint="problems, pages…"
                value={draft.targetCount}
                onValueChange={(value) => patch({ targetCount: value })}
              />
            </div>
            <SelectField
              label="Priority"
              value={draft.priority}
              onChange={(event) =>
                patch({ priority: event.target.value as TaskDraft['priority'] })
              }
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </SelectField>
          </>
        ) : null}

        {showActuals ? (
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-raised/50 p-3">
            <NumberField
              label="Actual minutes"
              value={draft.actualMinutes}
              onValueChange={(value) => patch({ actualMinutes: value })}
            />
            <NumberField
              label="Actual count"
              value={draft.actualCount}
              onValueChange={(value) => patch({ actualCount: value })}
            />
          </div>
        ) : null}

        <TextArea
          label="Notes"
          hint="optional"
          value={draft.notes ?? ''}
          placeholder="Anything you want to remember"
          onChange={(event) => patch({ notes: event.target.value || undefined })}
        />

        <div className="space-y-2 rounded-xl border border-line bg-raised/50 px-3 py-2">
          {showActuals ? (
            <Toggle
              label="Skip today"
              description="Drops it from today's count instead of marking it missed."
              checked={draft.skipped ?? false}
              onChange={(skipped) => patch({ skipped })}
            />
          ) : null}
          <Toggle
            label="Optional"
            description={
              tab === 'food'
                ? 'Food is never scored — optional just keeps it out of the counts.'
                : 'Optional tasks never count towards completion or streaks.'
            }
            checked={draft.optional}
            onChange={(optional) => patch({ optional })}
          />
        </div>

        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Sheet>
  );
}
