import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';

export function Card(props: { children: ComponentChildren; class?: string; title?: ComponentChildren; action?: ComponentChildren; href?: string; testId?: string }) {
  const inner = (
    <>
      {(props.title || props.action) && (
        <div class="card-title">
          <span class="label">{props.title}</span>
          {props.action}
        </div>
      )}
      {props.children}
    </>
  );
  const cls = `card ${props.class ?? ''}`;
  return props.href ? (
    <a class={cls + ' link'} href={props.href} data-testid={props.testId}>{inner}</a>
  ) : (
    <section class={cls} data-testid={props.testId}>{inner}</section>
  );
}

export function Delta({ value, unit = '', goodWhen = 'down', digits = 1 }: { value: number | null; unit?: string; goodWhen?: 'down' | 'up' | 'none'; digits?: number }) {
  if (value === null || !Number.isFinite(value)) return null;
  const r = Number(value.toFixed(digits));
  const tone = goodWhen === 'none' || r === 0 ? '' : (r < 0) === (goodWhen === 'down') ? 'good' : 'bad';
  const sign = r > 0 ? '+' : r < 0 ? '−' : '±';
  return <span class={`delta ${tone}`}>{sign}{Math.abs(r).toFixed(digits)}{unit}</span>;
}

export function Stat(props: { value: string | number | null | undefined; unit?: string; label?: ComponentChildren; caption?: ComponentChildren; size?: 'sm' | 'md' | 'lg'; delta?: ComponentChildren; color?: string; testId?: string }) {
  const shown = props.value === null || props.value === undefined || props.value === '' ? '—' : props.value;
  return (
    <div class={`stat ${props.size ?? 'md'}`} data-testid={props.testId}>
      <div class="row" style={{ gap: '8px', alignItems: 'baseline' }}>
        <span class="value" style={props.color && shown !== '—' ? { color: props.color } : undefined}>{shown}</span>
        {shown !== '—' && props.unit && <span class="unit">{props.unit}</span>}
        {props.delta}
      </div>
      {props.label && <div class="label">{props.label}</div>}
      {props.caption && <div class="caption">{props.caption}</div>}
    </div>
  );
}

export function Ring({ value, max, size = 120, stroke = 12, color = 'var(--accent)', children }: { value: number; max: number; size?: number; stroke?: number; color?: string; children?: ComponentChildren }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const over = max > 0 && value > max;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--card-2)" stroke-width={stroke} />
        {frac > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={over ? 'var(--nutrition)' : color} stroke-width={stroke}
          stroke-linecap="round" stroke-dasharray={`${c * frac} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>{children}</div>
    </div>
  );
}

export function ProgressBar({ value, max, color }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return <div class="bar" role="progressbar" aria-valuenow={value} aria-valuemax={max}><i style={{ width: `${pct}%`, background: color }} /></div>;
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ComponentChildren }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [open]);
  if (!open) return null;
  return (
    <>
      <div class="sheet-backdrop" onClick={onClose} />
      <div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div class="grab" />
        {title && <h3>{title}</h3>}
        {children}
      </div>
    </>
  );
}

export function Chip(props: { on?: boolean; onClick?: () => void; children: ComponentChildren; class?: string; label?: string }) {
  return <button type="button" class={`chip ${props.on ? 'on' : ''} ${props.class ?? ''}`} aria-pressed={props.on} aria-label={props.label} onClick={props.onClick}>{props.children}</button>;
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div class="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function EmptyState({ children }: { children: ComponentChildren }) {
  return <div class="empty">{children}</div>;
}

export function Header({ title, sub, action }: { title: string; sub?: ComponentChildren; action?: ComponentChildren }) {
  return (
    <header class="header">
      <div>
        {sub && <div class="sub">{sub}</div>}
        <h1>{title}</h1>
      </div>
      {action}
    </header>
  );
}

export function Section({ title, action, children }: { title: string; action?: ComponentChildren; children: ComponentChildren }) {
  return (
    <div class="section">
      <div class="section-head"><h2>{title}</h2>{action}</div>
      {children}
    </div>
  );
}

