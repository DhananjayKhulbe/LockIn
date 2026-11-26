import { useCallback, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { cx } from '../../lib/cx';

/**
 * Drag-and-drop reordering for touch and mouse, in ~120 lines and no dependencies.
 *
 * How it works: on grab we measure every row once. While dragging, the grabbed row
 * follows the pointer with a transform and the rows it passes shift by exactly its
 * height — nothing is re-laid out, so the drag stays smooth on a phone. The new order
 * is committed only on release.
 *
 * Keyboard and screen-reader users get the `moveUp`/`moveDown` helpers instead, which
 * the callers render as buttons in edit mode.
 */
export interface SortableHelpers {
  index: number;
  total: number;
  isDragging: boolean;
  /** Spread onto the drag handle element. */
  handleProps: {
    onPointerDown: (event: ReactPointerEvent) => void;
    style: CSSProperties;
    'aria-hidden': boolean;
  };
  moveUp: () => void;
  moveDown: () => void;
}

interface Measurement {
  id: string;
  top: number;
  height: number;
}

export function SortableList<T>({
  items,
  getId,
  onReorder,
  renderItem,
  className,
  disabled = false,
}: {
  items: T[];
  getId: (item: T) => string;
  onReorder: (orderedIds: string[]) => void;
  renderItem: (item: T, helpers: SortableHelpers) => ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  const measurements = useRef<Measurement[]>([]);
  const startY = useRef(0);
  const fromIndex = useRef(0);

  const [dragId, setDragId] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [targetIndex, setTargetIndex] = useState<number | null>(null);

  const ids = items.map(getId);

  const commit = useCallback(
    (from: number, to: number) => {
      if (from === to) return;
      const next = [...ids];
      const [moved] = next.splice(from, 1);
      if (moved === undefined) return;
      next.splice(to, 0, moved);
      onReorder(next);
    },
    [ids, onReorder],
  );

  const move = useCallback(
    (index: number, delta: number) => {
      const to = index + delta;
      if (to < 0 || to >= ids.length) return;
      commit(index, to);
    },
    [commit, ids.length],
  );

  const onPointerDown = (event: ReactPointerEvent, id: string, index: number) => {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    const container = containerRef.current;
    if (!container) return;

    measurements.current = ids.flatMap((rowId) => {
      const element = rowRefs.current.get(rowId);
      if (!element) return [];
      const rect = element.getBoundingClientRect();
      return [{ id: rowId, top: rect.top, height: rect.height }];
    });
    startY.current = event.clientY;
    fromIndex.current = index;
    setDragId(id);
    setOffset(0);
    setTargetIndex(index);
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    if (!dragId) return;
    const delta = event.clientY - startY.current;
    setOffset(delta);

    const rects = measurements.current;
    const origin = rects[fromIndex.current];
    if (!origin) return;
    const center = origin.top + origin.height / 2 + delta;

    let next = fromIndex.current;
    rects.forEach((rect, index) => {
      if (index === fromIndex.current) return;
      const midpoint = rect.top + rect.height / 2;
      if (index < fromIndex.current && center < midpoint) next = Math.min(next, index);
      if (index > fromIndex.current && center > midpoint) next = Math.max(next, index);
    });
    setTargetIndex(next);
  };

  const endDrag = () => {
    if (dragId !== null && targetIndex !== null) commit(fromIndex.current, targetIndex);
    setDragId(null);
    setOffset(0);
    setTargetIndex(null);
  };

  /** Visual shift applied to a row while another row is being dragged over it. */
  const rowStyle = (index: number, id: string): CSSProperties => {
    if (!dragId) return {};
    if (id === dragId) {
      return {
        transform: `translateY(${offset}px) scale(1.01)`,
        zIndex: 30,
        position: 'relative',
        transition: 'none',
      };
    }
    if (targetIndex === null) return {};
    const from = fromIndex.current;
    const height = measurements.current[from]?.height ?? 0;
    const shifted =
      (index > from && index <= targetIndex && -height) ||
      (index < from && index >= targetIndex && height) ||
      0;
    return { transform: `translateY(${shifted}px)` };
  };

  return (
    <div
      ref={containerRef}
      className={className}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {items.map((item, index) => {
        const id = getId(item);
        const isDragging = dragId === id;
        return (
          <div
            key={id}
            ref={(element) => {
              if (element) rowRefs.current.set(id, element);
              else rowRefs.current.delete(id);
            }}
            style={rowStyle(index, id)}
            className={cx(
              'transition-transform duration-150 ease-out',
              isDragging && 'shadow-xl',
            )}
          >
            {renderItem(item, {
              index,
              total: items.length,
              isDragging,
              handleProps: {
                onPointerDown: (event) => onPointerDown(event, id, index),
                // `touch-action: none` is what stops the page from scrolling mid-drag.
                style: { touchAction: 'none', cursor: disabled ? 'default' : 'grab' },
                'aria-hidden': true,
              },
              moveUp: () => move(index, -1),
              moveDown: () => move(index, 1),
            })}
          </div>
        );
      })}
    </div>
  );
}
