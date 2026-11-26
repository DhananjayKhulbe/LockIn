import { Clock, Flame, Repeat2, Target, Timer } from 'lucide-react';
import type { Category, Priority, TaskSpec } from '../../types';
import { formatClock, formatDuration } from '../../lib/dates';
import { cx } from '../../lib/cx';

const PRIORITY_STYLE: Record<Priority, string> = {
  high: 'text-warn border-warn/30 bg-warn/10',
  medium: '',
  low: 'text-ink-faint',
};

function Chip({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={cx('pill', className)}>{children}</span>;
}

/**
 * The compact row of attributes under a task title. Only non-empty values render, so
 * a bare "Coffee" reminder stays visually quiet while "LeetCode" shows its targets.
 */
export function TaskMeta({
  task,
  categories,
  actualMinutes,
  actualCount,
  showPriority = false,
}: {
  task: TaskSpec;
  categories?: Category[];
  actualMinutes?: number | undefined;
  actualCount?: number | undefined;
  showPriority?: boolean;
}) {
  const category = task.categoryId
    ? categories?.find((item) => item.id === task.categoryId)
    : undefined;
  const sets = task.sets;
  const reps = task.reps;
  const chips: React.ReactNode[] = [];

  if (task.scheduledTime) {
    chips.push(
      <Chip key="time">
        <Clock size={11} />
        {formatClock(task.scheduledTime)}
      </Chip>,
    );
  }
  if (sets || reps) {
    chips.push(
      <Chip key="sets">
        <Repeat2 size={11} />
        {sets && reps ? `${sets} × ${reps}` : sets ? `${sets} sets` : `${reps} reps`}
      </Chip>,
    );
  }
  if (task.durationMinutes) {
    chips.push(
      <Chip key="duration">
        <Timer size={11} />
        {actualMinutes !== undefined && actualMinutes > 0
          ? `${formatDuration(actualMinutes)} / ${formatDuration(task.durationMinutes)}`
          : formatDuration(task.durationMinutes)}
      </Chip>,
    );
  } else if (actualMinutes !== undefined && actualMinutes > 0) {
    chips.push(
      <Chip key="duration-actual">
        <Timer size={11} />
        {formatDuration(actualMinutes)}
      </Chip>,
    );
  }
  if (task.targetCount) {
    chips.push(
      <Chip key="target">
        <Target size={11} />
        {actualCount !== undefined && actualCount > 0
          ? `${actualCount} / ${task.targetCount}`
          : `× ${task.targetCount}`}
      </Chip>,
    );
  }
  if (category) {
    chips.push(
      <Chip key="category">
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: category.color }}
        />
        {category.name}
      </Chip>,
    );
  }
  if (showPriority && task.priority !== 'medium') {
    chips.push(
      <Chip key="priority" className={PRIORITY_STYLE[task.priority]}>
        {task.priority === 'high' ? <Flame size={11} /> : null}
        {task.priority === 'high' ? 'Priority' : 'Low'}
      </Chip>,
    );
  }
  if (task.optional) {
    chips.push(
      <Chip key="optional" className="text-ink-faint">
        Optional
      </Chip>,
    );
  }

  if (chips.length === 0) return null;
  return <div className="mt-1 flex flex-wrap items-center gap-1.5">{chips}</div>;
}
