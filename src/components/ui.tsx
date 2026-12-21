import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Icon, type IconName } from './Icon';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-lime text-bg hover:bg-lime-hi active:bg-lime-hi disabled:bg-control disabled:text-muted',
  secondary: 'border border-control text-ink hover:bg-raised active:bg-raised disabled:text-muted',
  ghost: 'text-ink hover:bg-raised active:bg-raised disabled:text-muted',
  danger: 'border border-control text-alert hover:bg-raised active:bg-raised'
};

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  block,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'md' | 'lg' | 'sm'; icon?: IconName; block?: boolean }) {
  const h = size === 'lg' ? 'h-14 px-7 text-[17px]' : size === 'sm' ? 'h-9 px-4 text-sm' : 'h-12 px-6 text-[15px]';
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:cursor-not-allowed ${h} ${VARIANTS[variant]} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {icon && <Icon name={icon} size={size === 'sm' ? 18 : 20} />}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid h-11 w-11 place-items-center rounded-full text-ink hover:bg-raised active:bg-raised disabled:text-muted ${className}`}
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
}

export function Card({ children, className = '', as: As = 'div', ...rest }: { children: ReactNode; className?: string; as?: 'div' | 'section' | 'li' } & Record<string, unknown>) {
  return (
    <As className={`rounded-[20px] border border-hair bg-surface ${className}`} {...rest}>
      {children}
    </As>
  );
}

export function Chip({ selected, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors ${
        selected ? 'border-lime bg-lime text-bg' : 'border-control text-ink hover:bg-raised'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Field({ label, hint, error, className = '', ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string | null }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-muted">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={`h-13 w-full rounded-[14px] border bg-surface px-4 text-[16px] text-ink placeholder:text-muted/70 focus:border-lime focus:outline-none ${
          error ? 'border-alert' : 'border-control'
        }`}
        {...rest}
      />
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-2 text-sm ${error ? 'text-alert' : 'text-muted'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function Header({ title, back, right, sub }: { title?: string; back?: boolean | string; right?: ReactNode; sub?: string }) {
  const navigate = useNavigate();
  return (
    <header className="pt-safe sticky top-0 z-20 bg-bg/90 backdrop-blur">
      <div className="flex h-14 items-center gap-1 px-3">
        {back ? (
          <IconButton icon="back" label="Back" onClick={() => (typeof back === 'string' ? navigate(back) : navigate(-1))} />
        ) : (
          <span className="w-3" />
        )}
        <div className="min-w-0 flex-1">
          {title && <h1 className="truncate text-[17px] font-semibold">{title}</h1>}
          {sub && <p className="truncate text-xs text-muted">{sub}</p>}
        </div>
        {right}
      </div>
    </header>
  );
}

/**
 * Large page header for the main tabs.
 * - Clears the status bar / notch (safe area) plus comfortable breathing room.
 * - Two rows: a small context line (with an optional status chip) and the title
 *   with its action, vertically centred.
 * - Once the title scrolls away, a slim blurred bar keeps the title and action
 *   reachable at the top.
 */
export function PageTitle({ eyebrow, title, meta, right }: { eyebrow?: string; title: string; meta?: ReactNode; right?: ReactNode }) {
  const sentinel = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setCompact(!e!.isIntersecting), { rootMargin: '-60px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <>
      <div
        aria-hidden={!compact}
        inert={!compact}
        className={`pt-safe fixed inset-x-0 top-0 z-20 mx-auto max-w-[520px] border-b bg-bg/85 backdrop-blur-xl transition-[opacity,border-color] duration-200 ${compact ? 'border-hair opacity-100' : 'pointer-events-none border-transparent opacity-0'}`}
      >
        <div className="flex h-[60px] items-center justify-between gap-3 px-6">
          <p className="truncate font-display text-[17px] font-semibold tracking-[-0.01em]">{title}</p>
          {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
        </div>
      </div>
      <header className="pt-header px-6 pb-6">
        {(eyebrow || meta) && (
          <div className="flex min-h-8 items-center justify-between gap-3">
            {eyebrow ? <p className="truncate text-[13px] font-medium tracking-[0.01em] text-muted">{eyebrow}</p> : <span />}
            {meta}
          </div>
        )}
        <div className={`flex items-center justify-between gap-4 ${eyebrow || meta ? 'mt-1.5' : ''}`}>
          <h1 className="min-w-0 font-display text-[32px] font-semibold leading-[1.12] tracking-[-0.025em]">{title}</h1>
          {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
        </div>
        <div ref={sentinel} aria-hidden className="h-px" />
      </header>
    </>
  );
}

/** A 44 px header action: lime for the main action, outlined for secondary ones. */
export function HeaderAction({ to, icon, label, primary = false, iconOnly = false }: { to: string; icon: IconName; label: string; primary?: boolean; iconOnly?: boolean }) {
  const base = 'inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full text-[15px] font-semibold transition-colors active:scale-[0.97]';
  const tone = primary ? 'bg-lime text-bg hover:bg-lime-hi' : 'border border-line bg-surface text-ink hover:bg-raised';
  return (
    <Link to={to} aria-label={iconOnly ? label : undefined} className={`${base} ${tone} ${iconOnly ? 'w-11' : 'pl-4 pr-5'}`}>
      <Icon name={icon} size={19} />
      {!iconOnly && label}
    </Link>
  );
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex items-center justify-between px-6">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{children}</h2>
      {right}
    </div>
  );
}

/** − value + control with large touch targets for the gym. */
export function Stepper({
  label,
  value,
  onMinus,
  onPlus,
  onChange,
  unit,
  inputMode = 'decimal',
  big
}: {
  label: string;
  value: string;
  onMinus(): void;
  onPlus(): void;
  onChange(v: string): void;
  unit?: string;
  inputMode?: 'decimal' | 'numeric';
  big?: boolean;
}) {
  const id = useId();
  const btn = big ? 'h-15 w-15' : 'h-11 w-11';
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-center text-sm text-muted">
        {label}
        {unit ? ` (${unit})` : ''}
      </label>
      <div className="flex items-center justify-between gap-2 rounded-[20px] border border-hair bg-surface p-1.5">
        <button type="button" aria-label={`Decrease ${label}`} onClick={onMinus} className={`grid ${btn} place-items-center rounded-full bg-raised active:bg-control`}>
          <Icon name="minus" />
        </button>
        <input
          id={id}
          value={value}
          inputMode={inputMode}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => e.target.select()}
          className={`tnum w-full min-w-0 bg-transparent text-center font-display font-semibold focus:outline-none ${big ? 'text-[34px]' : 'text-[20px]'}`}
        />
        <button type="button" aria-label={`Increase ${label}`} onClick={onPlus} className={`grid ${btn} place-items-center rounded-full bg-raised active:bg-control`}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}

/** Bottom sheet built on <dialog>, so focus and Escape work natively. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose(): void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-label={title}
      className="m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-[24px] border-t border-line bg-surface p-0 text-ink backdrop:bg-black/60 sm:mx-auto sm:max-w-[480px]"
    >
      {open && (
        <div className="pb-safe">
          <div className="sticky top-0 z-10 flex items-center justify-between bg-surface px-6 pb-2 pt-5">
            <h2 className="text-lg font-semibold">{title}</h2>
            <IconButton icon="close" label="Close" onClick={onClose} className="-mr-3" />
          </div>
          <div className="px-6 pb-6">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-8 py-12 text-center">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-raised text-muted">
        <Icon name={icon} />
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-[280px] text-[15px] text-muted">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="grid min-h-[60dvh] place-items-center">
      <div className="flex flex-col items-center gap-3 text-muted">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-control border-t-lime" />
        <span className="text-sm">{label}</span>
      </div>
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error'; children: ReactNode }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-[14px] border px-4 py-3 text-sm ${tone === 'error' ? 'border-alert/40 text-alert' : 'border-line text-muted'}`}>
      {children}
    </div>
  );
}
