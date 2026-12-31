import React from 'react';
import { sfxTick } from '../utils/sound';

export interface TactileButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'emerald' | 'amber' | 'neutral' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function TactileButton({
  variant = 'emerald',
  size = 'md',
  className = '',
  onClick,
  children,
  disabled,
  type = 'button',
  ...rest
}: TactileButtonProps) {
  const variantClass =
    variant === 'emerald'
      ? 'tactile-btn-emerald'
      : variant === 'amber'
        ? 'tactile-btn-amber'
        : variant === 'danger'
          ? 'tactile-btn-danger'
          : 'tactile-btn-neutral';

  const sizeClass =
    size === 'sm'
      ? 'min-h-[38px] px-3.5 py-1.5 text-xs rounded-xl'
      : size === 'lg'
        ? 'min-h-[50px] px-6 py-3 text-base rounded-2xl'
        : 'min-h-[44px] px-4 py-2 text-sm rounded-xl';

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={(e) => {
        if (!disabled) sfxTick();
        onClick?.(e);
      }}
      className={`tactile-btn inline-flex items-center justify-center gap-2 font-display font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] ${variantClass} ${sizeClass} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function ProgressRing({
  value,
  max,
  size = 64,
  stroke = 7,
  color = 'var(--emerald)',
  label,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  color?: string;
  label?: string;
}) {
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const pct = Math.min(1, Math.max(0, max > 0 ? value / max : 0));
  const dashOffset = circ * (1 - pct);

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--card-alt)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 280ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <span className="absolute text-xs font-mono-num font-bold text-[var(--ink)]">
        {label ?? `${Math.round(pct * 100)}%`}
      </span>
    </div>
  );
}

export function StarLogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <polygon
        points="18,2 32,10 32,26 18,34 4,26 4,10"
        fill="#10B981"
        stroke="#047857"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M12 24h12v2.5H12V24zm1.2-2.2 1.4-6.4 3.4 2.8 3.4-2.8 1.4 6.4h-9.6zm4.8-12.3 1.4 2.8 3.1.4-2.2 2.2.5 3.1-2.8-1.5-2.8 1.5.5-3.1-2.2-2.2 3.1-.4L18 9.5z"
        fill="#FEF3C7"
      />
    </svg>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--surface)] text-[var(--ink)]">
          <div className="tactile-card rounded-2xl p-6 max-w-md w-full space-y-4">
            <h1 className="font-display text-xl font-bold">Something went wrong</h1>
            <p className="text-sm text-[var(--ink-muted)] break-words">{this.state.message}</p>
            <TactileButton
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
            >
              Reload App
            </TactileButton>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
