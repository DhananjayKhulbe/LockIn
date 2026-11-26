import { ChevronUp, ChevronDown, GripVertical, Pencil } from 'lucide-react';
import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { CheckButton } from '../ui/CheckButton';
import { Button } from '../ui/Button';

export interface TaskRowProps {
  title: string;
  meta?: ReactNode;
  notes?: string | undefined;
  done?: boolean;
  skipped?: boolean;
  dimmed?: boolean;
  onToggle?: (next: boolean) => void;
  onEdit?: () => void;
  trailing?: ReactNode;
  /** Edit mode shows the drag handle and the accessible move buttons. */
  editing?: boolean;
  handleProps?: {
    onPointerDown: (event: ReactPointerEvent) => void;
    style: CSSProperties;
  };
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  isDragging?: boolean;
}

/**
 * One task line. Presentational on purpose: the dashboard, the routine editor and the
 * historical day view all render this, and all behaviour arrives through props.
 */
export function TaskRow({
  title,
  meta,
  notes,
  done = false,
  skipped = false,
  dimmed = false,
  onToggle,
  onEdit,
  trailing,
  editing = false,
  handleProps,
  onMoveUp,
  onMoveDown,
  isDragging = false,
}: TaskRowProps) {
  return (
    <div
      className={cx(
        'flex items-start gap-1 border-b border-line/60 px-1.5 py-1 last:border-b-0',
        isDragging ? 'rounded-xl border border-accent/40 bg-raised' : 'bg-transparent',
        dimmed && 'opacity-55',
      )}
    >
      {editing ? (
        <span
          {...handleProps}
          className="flex h-11 w-7 shrink-0 items-center justify-center text-ink-faint"
        >
          <GripVertical size={16} />
        </span>
      ) : null}

      {onToggle ? (
        <CheckButton
          checked={done}
          skipped={skipped}
          onChange={onToggle}
          label={done ? `Mark "${title}" as not done` : `Mark "${title}" as done`}
        />
      ) : null}

      <button
        type="button"
        onClick={onEdit}
        disabled={!onEdit}
        className={cx(
          'min-w-0 flex-1 rounded-lg px-1.5 py-2 text-left transition-colors',
          onEdit && 'hover:bg-hover/60',
        )}
      >
        <span
          className={cx(
            'block text-sm leading-snug',
            done ? 'text-ink-muted line-through decoration-ink-faint' : 'text-ink',
            skipped && 'text-ink-faint line-through decoration-ink-faint',
          )}
        >
          {title}
        </span>
        {meta}
        {notes ? (
          <span className="mt-1 block text-xs leading-relaxed text-ink-muted">{notes}</span>
        ) : null}
      </button>

      <div className="flex shrink-0 items-center gap-0.5 pt-1.5">
        {editing && onMoveUp && onMoveDown ? (
          <>
            <Button variant="ghost" size="sm" icon onClick={onMoveUp} aria-label={`Move "${title}" up`}>
              <ChevronUp size={15} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon
              onClick={onMoveDown}
              aria-label={`Move "${title}" down`}
            >
              <ChevronDown size={15} />
            </Button>
          </>
        ) : null}
        {trailing}
        {onEdit && !editing ? (
          <Button
            variant="ghost"
            size="sm"
            icon
            onClick={onEdit}
            aria-label={`Edit "${title}"`}
            className="opacity-60 hover:opacity-100"
          >
            <Pencil size={14} />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
