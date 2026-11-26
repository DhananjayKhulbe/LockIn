import { cx } from '../../lib/cx';

/**
 * Apple-Fitness-style completion ring. The SVG is sized by its container so the same
 * component works for the big dashboard ring and the small per-section indicators.
 */
export function ProgressRing({
  value,
  size = 72,
  thickness = 7,
  className,
  label,
  caption,
  tone = 'accent',
}: {
  /** 0..1 */
  value: number;
  size?: number;
  thickness?: number;
  className?: string;
  label?: string;
  caption?: string;
  tone?: 'accent' | 'muted';
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * clamped;

  return (
    <div className={cx('relative inline-flex items-center justify-center', className)}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#21262D"
          strokeWidth={thickness}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone === 'accent' ? '#3FB950' : '#8B949E'}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          className="transition-[stroke-dasharray] duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {label ? (
          <span className="text-lg font-semibold tabular-nums leading-none">{label}</span>
        ) : null}
        {caption ? <span className="mt-0.5 text-[10px] text-ink-muted">{caption}</span> : null}
      </div>
    </div>
  );
}
