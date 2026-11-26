import { useMemo, useState } from 'react';
import { Copy, CopyPlus, Eye, EyeOff, ListPlus, Plus, Settings2, Trash2 } from 'lucide-react';
import type { RoutineTask, TabKind, Weekday } from '../types';
import {
  addRoutineSection,
  addRoutineTask,
  deleteRoutineSection,
  deleteRoutineTask,
  duplicateRoutineTask,
  renameRoutineSection,
  reorderRoutineSections,
  reorderRoutineTasks,
  setRoutineTaskEnabled,
  setWorkoutRest,
  updateRoutineTask,
} from '../db/repository';
import { Page, PageTitle } from '../components/layout/Page';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { Button } from '../components/ui/Button';
import { Sheet } from '../components/ui/Sheet';
import { TextField, Toggle } from '../components/ui/Field';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { SortableList } from '../components/ui/SortableList';
import { TaskRow } from '../components/tasks/TaskRow';
import { TaskMeta } from '../components/tasks/TaskMeta';
import { TaskEditorSheet, type TaskDraft } from '../components/tasks/TaskEditorSheet';
import { CopyRoutineSheet } from '../components/routine/CopyRoutineSheet';
import { useToast } from '../components/ui/Toast';
import { useCategories, useRoutineSlice, useSettings } from '../state/useData';
import { weekdayInitial, weekdayLong, weekdayOf, weekdayOrder } from '../lib/dates';
import { cx } from '../lib/cx';
import type { DateKey } from '../types';

type EditorState =
  | { mode: 'create'; sectionId: string }
  | { mode: 'edit'; task: RoutineTask }
  | null;

type SectionSheetState = { mode: 'create' } | { mode: 'rename'; id: string } | null;

function draftFromTask(task: RoutineTask): TaskDraft {
  return {
    title: task.title,
    notes: task.notes,
    scheduledTime: task.scheduledTime,
    optional: task.optional,
    sets: task.sets,
    reps: task.reps,
    durationMinutes: task.durationMinutes,
    targetCount: task.targetCount,
    categoryId: task.categoryId,
    priority: task.priority,
    sectionId: task.sectionId,
  };
}

/**
 * The recurring weekly routine editor.
 *
 * Each weekday holds its own independent Food / Workout / Work configuration, and the
 * template repeats indefinitely. Nothing here touches days that are already recorded.
 */
export function RoutinePage({ today }: { today: DateKey }) {
  const settings = useSettings();
  const categories = useCategories();
  const { toast } = useToast();

  const [day, setDay] = useState<Weekday>(() => weekdayOf(today));
  const [tab, setTab] = useState<TabKind>('workout');
  const [arranging, setArranging] = useState(false);
  const [editor, setEditor] = useState<EditorState>(null);
  const [sectionSheet, setSectionSheet] = useState<SectionSheetState>(null);
  const [sectionTitle, setSectionTitle] = useState('');
  const [sectionToDelete, setSectionToDelete] = useState<{ id: string; title: string } | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);

  const slice = useRoutineSlice(day, tab);
  const weekStartsOn = settings?.weekStartsOn ?? 0;

  const tasksBySection = useMemo(() => {
    const map = new Map<string, RoutineTask[]>();
    for (const task of slice?.tasks ?? []) {
      const list = map.get(task.sectionId);
      if (list) list.push(task);
      else map.set(task.sectionId, [task]);
    }
    for (const list of map.values()) list.sort((a, b) => a.order - b.order);
    return map;
  }, [slice?.tasks]);

  const sections = slice?.sections ?? [];
  const sectionOptions = sections.map((section) => ({ id: section.id, title: section.title }));

  const saveTask = async (draft: TaskDraft) => {
    if (!editor) return;
    const spec = {
      title: draft.title,
      notes: draft.notes,
      scheduledTime: draft.scheduledTime,
      optional: draft.optional,
      sets: draft.sets,
      reps: draft.reps,
      durationMinutes: draft.durationMinutes,
      targetCount: draft.targetCount,
      categoryId: draft.categoryId,
      priority: draft.priority,
    };
    if (editor.mode === 'create') {
      await addRoutineTask(day, tab, draft.sectionId ?? editor.sectionId, spec);
      toast(`Added to every ${weekdayLong(day)}`);
    } else {
      await updateRoutineTask(editor.task.id, {
        ...spec,
        sectionId: draft.sectionId ?? editor.task.sectionId,
      });
    }
  };

  const submitSectionSheet = async () => {
    const title = sectionTitle.trim();
    if (title.length === 0 || !sectionSheet) return;
    if (sectionSheet.mode === 'create') await addRoutineSection(day, tab, title);
    else await renameRoutineSection(sectionSheet.id, title);
    setSectionSheet(null);
    setSectionTitle('');
  };

  return (
    <Page>
      <PageTitle
        title="Weekly routine"
        subtitle="Repeats every week until you change it"
        action={
          <Button size="sm" onClick={() => setCopyOpen(true)}>
            <Copy size={14} />
            Copy day
          </Button>
        }
      />

      <div className="flex gap-1.5" role="group" aria-label="Day of week">
        {weekdayOrder(weekStartsOn).map((value) => {
          const active = value === day;
          const isToday = value === weekdayOf(today);
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              aria-label={weekdayLong(value)}
              onClick={() => setDay(value)}
              className={cx(
                'flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border text-sm font-medium transition-colors',
                active
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line bg-card text-ink-muted hover:text-ink',
              )}
            >
              <span>{weekdayInitial(value)}</span>
              {isToday ? (
                <span
                  aria-hidden="true"
                  className={cx('h-1 w-1 rounded-full', active ? 'bg-accent' : 'bg-ink-faint')}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <p className="mt-2 text-xs text-ink-muted">
        {weekdayLong(day)}
        {slice?.config.label ? ` · ${slice.config.label}` : ''}
        {slice?.config.workoutRest ? ' · recovery day' : ''}
      </p>

      <div className="mt-3 flex items-center gap-2">
        <SegmentedControl
          label="Routine section"
          className="flex-1"
          value={tab}
          onChange={setTab}
          segments={[
            { value: 'food', label: 'Food' },
            { value: 'workout', label: 'Workout' },
            { value: 'work', label: 'Work' },
          ]}
        />
        <Button
          size="md"
          variant={arranging ? 'primary' : 'secondary'}
          icon
          aria-label={arranging ? 'Finish arranging' : 'Arrange sections and tasks'}
          onClick={() => setArranging((current) => !current)}
        >
          <Settings2 size={16} />
        </Button>
      </div>

      {tab === 'workout' ? (
        <div className="mt-3 rounded-xl border border-line bg-card px-3 py-2">
          <Toggle
            label="Recovery day"
            description="Workout items are not scored on this weekday, and resting keeps your streak."
            checked={slice?.config.workoutRest ?? false}
            onChange={(value) => void setWorkoutRest(day, value)}
          />
        </div>
      ) : null}

      <div className="mt-3 space-y-3">
        {slice === undefined ? (
          // Skeletons while the query resolves, so the empty state never flashes.
          <>
            <div className="h-24 animate-pulse rounded-2xl bg-card" />
            <div className="h-40 animate-pulse rounded-2xl bg-card" />
          </>
        ) : null}

        {slice !== undefined && sections.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={ListPlus}
              title={`No recurring ${tab} items on ${weekdayLong(day)}`}
              description="Add a section, or copy this day's routine from another day of the week."
              action={
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setSectionTitle('');
                      setSectionSheet({ mode: 'create' });
                    }}
                  >
                    <Plus size={14} />
                    Add section
                  </Button>
                  <Button size="sm" onClick={() => setCopyOpen(true)}>
                    <Copy size={14} />
                    Copy a day
                  </Button>
                </div>
              }
            />
          </div>
        ) : null}

        <SortableList
          items={sections}
          getId={(section) => section.id}
          disabled={!arranging}
          className="space-y-3"
          onReorder={(orderedIds) => void reorderRoutineSections(orderedIds)}
          renderItem={(section, sectionHelpers) => {
            const tasks = tasksBySection.get(section.id) ?? [];
            const enabledCount = tasks.filter((task) => task.enabled).length;
            return (
              <section
                className={cx(
                  'card overflow-hidden',
                  sectionHelpers.isDragging && 'border-accent/50',
                )}
              >
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {arranging ? (
                      <span
                        {...sectionHelpers.handleProps}
                        className="flex h-8 w-6 shrink-0 items-center justify-center text-ink-faint"
                      >
                        <Settings2 size={13} />
                      </span>
                    ) : null}
                    <h3 className="truncate text-sm font-semibold">{section.title}</h3>
                    <span className="rounded-full bg-raised px-1.5 py-px text-[10px] tabular-nums text-ink-faint">
                      {enabledCount}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {arranging ? (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSectionTitle(section.title);
                            setSectionSheet({ mode: 'rename', id: section.id });
                          }}
                        >
                          Rename
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon
                          aria-label={`Delete section ${section.title}`}
                          onClick={() =>
                            setSectionToDelete({ id: section.id, title: section.title })
                          }
                        >
                          <Trash2 size={14} />
                        </Button>
                      </>
                    ) : null}
                    <Button
                      variant="ghost"
                      size="sm"
                      icon
                      aria-label={`Add task to ${section.title}`}
                      onClick={() => setEditor({ mode: 'create', sectionId: section.id })}
                    >
                      <Plus size={16} />
                    </Button>
                  </div>
                </div>

                <div className="border-t border-line/60">
                  {tasks.length === 0 ? (
                    <p className="px-4 py-4 text-xs text-ink-faint">
                      Nothing here yet. Use + to add a recurring item.
                    </p>
                  ) : (
                    <SortableList
                      items={tasks}
                      getId={(task) => task.id}
                      disabled={!arranging}
                      onReorder={(orderedIds) => void reorderRoutineTasks(orderedIds)}
                      renderItem={(task, helpers) => (
                        <TaskRow
                          title={task.title}
                          notes={task.notes}
                          dimmed={!task.enabled}
                          editing={arranging}
                          isDragging={helpers.isDragging}
                          handleProps={helpers.handleProps}
                          onMoveUp={helpers.moveUp}
                          onMoveDown={helpers.moveDown}
                          onEdit={() => setEditor({ mode: 'edit', task })}
                          meta={
                            <TaskMeta
                              task={task}
                              categories={categories}
                              showPriority={tab === 'work'}
                            />
                          }
                          trailing={
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                icon
                                aria-label={
                                  task.enabled
                                    ? `Disable "${task.title}"`
                                    : `Enable "${task.title}"`
                                }
                                onClick={() => void setRoutineTaskEnabled(task.id, !task.enabled)}
                              >
                                {task.enabled ? <Eye size={14} /> : <EyeOff size={14} />}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                icon
                                aria-label={`Duplicate "${task.title}"`}
                                onClick={() =>
                                  void duplicateRoutineTask(task.id).then(() =>
                                    toast('Task duplicated'),
                                  )
                                }
                              >
                                <CopyPlus size={14} />
                              </Button>
                            </>
                          }
                        />
                      )}
                    />
                  )}
                </div>
              </section>
            );
          }}
        />

        {sections.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => {
              setSectionTitle('');
              setSectionSheet({ mode: 'create' });
            }}
          >
            <Plus size={14} />
            Add section
          </Button>
        ) : null}
      </div>

      <p className="mt-6 text-xs leading-relaxed text-ink-muted">
        Changes apply to every {weekdayLong(day)} from now on. Days you have already opened keep
        the plan they were given, so your history never changes retroactively.
      </p>

      <TaskEditorSheet
        open={editor !== null}
        onClose={() => setEditor(null)}
        tab={tab}
        categories={categories}
        sections={sectionOptions}
        title={editor?.mode === 'edit' ? 'Edit recurring task' : `Add to every ${weekdayLong(day)}`}
        submitLabel={editor?.mode === 'edit' ? 'Save' : 'Add'}
        initial={
          editor?.mode === 'edit'
            ? draftFromTask(editor.task)
            : editor
              ? { title: '', optional: false, priority: 'medium', sectionId: editor.sectionId }
              : undefined
        }
        onSubmit={(draft) => void saveTask(draft)}
        onDelete={
          editor?.mode === 'edit'
            ? () => {
                const task = editor.task;
                setEditor(null);
                void deleteRoutineTask(task.id).then(() => toast('Removed from the routine'));
              }
            : undefined
        }
      />

      <Sheet
        open={sectionSheet !== null}
        onClose={() => setSectionSheet(null)}
        title={sectionSheet?.mode === 'rename' ? 'Rename section' : 'Add section'}
        footer={
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => setSectionSheet(null)}>
              Cancel
            </Button>
            <Button
              className="flex-1"
              variant="primary"
              disabled={sectionTitle.trim().length === 0}
              onClick={() => void submitSectionSheet()}
            >
              Save
            </Button>
          </div>
        }
      >
        <TextField
          label="Section name"
          value={sectionTitle}
          autoFocus
          placeholder={tab === 'food' ? 'Morning' : tab === 'workout' ? 'Warm-up' : 'Deep work'}
          onChange={(event) => setSectionTitle(event.target.value)}
        />
      </Sheet>

      <ConfirmDialog
        open={sectionToDelete !== null}
        title="Delete section?"
        description={`"${sectionToDelete?.title}" and its recurring items will be removed from ${weekdayLong(
          day,
        )}. Days you have already tracked are not affected.`}
        confirmLabel="Delete"
        onCancel={() => setSectionToDelete(null)}
        onConfirm={() => {
          const target = sectionToDelete;
          setSectionToDelete(null);
          if (target) void deleteRoutineSection(target.id);
        }}
      />

      <CopyRoutineSheet
        open={copyOpen}
        onClose={() => setCopyOpen(false)}
        sourceDay={day}
        defaultTab={tab}
        weekStartsOn={weekStartsOn}
      />
    </Page>
  );
}
