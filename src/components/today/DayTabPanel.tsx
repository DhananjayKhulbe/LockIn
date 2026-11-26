import { useMemo, useState } from 'react';
import { ListPlus, Plus, Settings2, Trash2 } from 'lucide-react';
import type { Category, DateKey, DayTask, TabKind } from '../../types';
import type { DayView } from '../../db/repository';
import {
  addDaySection,
  addDayTask,
  deleteDaySection,
  deleteDayTask,
  renameDaySection,
  reorderDayTasks,
  setTaskDone,
  updateDayTask,
} from '../../db/repository';
import { SortableList } from '../ui/SortableList';
import { TaskRow } from '../tasks/TaskRow';
import { TaskMeta } from '../tasks/TaskMeta';
import { TaskEditorSheet, type TaskDraft } from '../tasks/TaskEditorSheet';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';
import { TextField } from '../ui/Field';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';
import { useToast } from '../ui/Toast';
import { cx } from '../../lib/cx';

type EditorState =
  | { mode: 'create'; sectionId: string }
  | { mode: 'edit'; task: DayTask }
  | null;

type SectionSheetState = { mode: 'create' } | { mode: 'rename'; id: string; title: string } | null;

function draftFromTask(task: DayTask): TaskDraft {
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
    actualMinutes: task.actualMinutes,
    actualCount: task.actualCount,
    skipped: task.skipped ?? false,
  };
}

/**
 * One tab of a day: its sections, its tasks and every edit affordance.
 *
 * Every change here writes to the *day*, never to the weekly template — that is what
 * "adjust today without changing next Tuesday" means in practice.
 */
export function DayTabPanel({
  date,
  tab,
  view,
  categories,
  banner,
}: {
  date: DateKey;
  tab: TabKind;
  view: DayView;
  categories: Category[];
  banner?: React.ReactNode;
}) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [editor, setEditor] = useState<EditorState>(null);
  const [sectionSheet, setSectionSheet] = useState<SectionSheetState>(null);
  const [sectionTitle, setSectionTitle] = useState('');
  const [sectionToDelete, setSectionToDelete] = useState<{ id: string; title: string } | null>(null);

  const sections = useMemo(
    () => view.sections.filter((section) => section.tab === tab),
    [view.sections, tab],
  );

  const tasksBySection = useMemo(() => {
    const map = new Map<string, DayTask[]>();
    for (const task of view.tasks) {
      if (task.tab !== tab) continue;
      const list = map.get(task.sectionId);
      if (list) list.push(task);
      else map.set(task.sectionId, [task]);
    }
    for (const list of map.values()) list.sort((a, b) => a.order - b.order);
    return map;
  }, [view.tasks, tab]);

  const sectionOptions = sections.map((section) => ({ id: section.id, title: section.title }));

  const saveTask = async (draft: TaskDraft) => {
    if (!editor) return;
    const patch = {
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
      actualMinutes: draft.actualMinutes,
      actualCount: draft.actualCount,
      skipped: draft.skipped ?? false,
    };
    if (editor.mode === 'create') {
      await addDayTask(date, tab, draft.sectionId ?? editor.sectionId, patch);
      toast('Added for today only');
    } else {
      await updateDayTask(date, editor.task.id, {
        ...patch,
        sectionId: draft.sectionId ?? editor.task.sectionId,
        done: draft.skipped ? false : editor.task.done,
      });
    }
  };

  const submitSectionSheet = async () => {
    const title = sectionTitle.trim();
    if (title.length === 0 || !sectionSheet) return;
    if (sectionSheet.mode === 'create') await addDaySection(date, tab, title);
    else await renameDaySection(date, sectionSheet.id, title);
    setSectionSheet(null);
    setSectionTitle('');
  };

  return (
    <div className="space-y-3">
      {banner}

      <div className="flex items-center justify-end gap-2">
        <Button
          size="sm"
          variant={editing ? 'primary' : 'ghost'}
          onClick={() => setEditing((current) => !current)}
        >
          <Settings2 size={14} />
          {editing ? 'Done' : 'Arrange'}
        </Button>
      </div>

      {sections.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ListPlus}
            title={`No ${tab} items for this day`}
            description={
              tab === 'workout'
                ? 'Add a section like "Warm-up" to start building this day, or set up a repeating workout in the Routine tab.'
                : 'Add a section to start building this day, or set up a repeating routine in the Routine tab.'
            }
            action={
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
            }
          />
        </div>
      ) : null}

      {sections.map((section) => {
        const tasks = tasksBySection.get(section.id) ?? [];
        const required = tasks.filter((task) => !task.optional && !task.skipped);
        const doneCount = required.filter((task) => task.done).length;
        const complete = required.length > 0 && doneCount === required.length;

        return (
          <section key={section.id} className="card overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <h3 className="truncate text-sm font-semibold">{section.title}</h3>
                {required.length > 0 ? (
                  <span
                    className={cx(
                      'rounded-full px-1.5 py-px text-[10px] tabular-nums',
                      complete ? 'bg-accent/15 text-accent' : 'bg-raised text-ink-faint',
                    )}
                  >
                    {doneCount}/{required.length}
                  </span>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {editing ? (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSectionTitle(section.title);
                        setSectionSheet({ mode: 'rename', id: section.id, title: section.title });
                      }}
                    >
                      Rename
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon
                      aria-label={`Delete section ${section.title}`}
                      onClick={() => setSectionToDelete({ id: section.id, title: section.title })}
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
                  Nothing here yet. Use + to add an item.
                </p>
              ) : (
                <SortableList
                  items={tasks}
                  getId={(task) => task.id}
                  disabled={!editing}
                  onReorder={(orderedIds) => void reorderDayTasks(date, orderedIds)}
                  renderItem={(task, helpers) => (
                    <TaskRow
                      title={task.title}
                      notes={task.notes}
                      done={task.done}
                      skipped={task.skipped ?? false}
                      dimmed={task.skipped ?? false}
                      editing={editing}
                      isDragging={helpers.isDragging}
                      handleProps={helpers.handleProps}
                      onMoveUp={helpers.moveUp}
                      onMoveDown={helpers.moveDown}
                      onToggle={(next) => void setTaskDone(date, task.id, next)}
                      onEdit={() => setEditor({ mode: 'edit', task })}
                      meta={
                        <TaskMeta
                          task={task}
                          categories={categories}
                          actualMinutes={task.actualMinutes}
                          actualCount={task.actualCount}
                          showPriority={tab === 'work'}
                        />
                      }
                      trailing={
                        task.adHoc ? (
                          <span className="pill border-accent/30 text-accent">today</span>
                        ) : null
                      }
                    />
                  )}
                />
              )}
            </div>
          </section>
        );
      })}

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
          Add section to this day
        </Button>
      ) : null}

      <TaskEditorSheet
        open={editor !== null}
        onClose={() => setEditor(null)}
        tab={tab}
        categories={categories}
        sections={sectionOptions}
        showActuals
        title={editor?.mode === 'edit' ? 'Edit task' : 'Add task for today'}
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
                void deleteDayTask(date, task.id).then(() => toast('Removed from this day'));
              }
            : undefined
        }
      />

      <Sheet
        open={sectionSheet !== null}
        onClose={() => setSectionSheet(null)}
        title={sectionSheet?.mode === 'rename' ? 'Rename section' : 'Add section'}
        description="Sections group items inside a tab, like Morning or Main circuit."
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
          placeholder={tab === 'food' ? 'Afternoon snack' : 'Main circuit'}
          onChange={(event) => setSectionTitle(event.target.value)}
        />
      </Sheet>

      <ConfirmDialog
        open={sectionToDelete !== null}
        title="Delete section?"
        description={`"${sectionToDelete?.title}" and its items will be removed from this day only. Your weekly routine stays as it is.`}
        confirmLabel="Delete"
        onCancel={() => setSectionToDelete(null)}
        onConfirm={() => {
          const target = sectionToDelete;
          setSectionToDelete(null);
          if (target) void deleteDaySection(date, target.id);
        }}
      />
    </div>
  );
}
