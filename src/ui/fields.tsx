import { useEffect, useRef, useState } from 'preact/hooks';
import { parseDecimal } from '../domain/numbers';

const show = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));

/**
 * Numeric input that accepts "72,5" and "72.5". Emits null when empty/invalid.
 * While focused, the user's text is authoritative: late values from storage are ignored until blur.
 */
export function NumberField(props: { value: number | null | undefined; onChange: (v: number | null) => void; label?: string; placeholder?: string; id?: string; class?: string; integer?: boolean; ariaLabel?: string }) {
  const [text, setText] = useState(show(props.value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current && parseDecimal(text) !== (props.value ?? null)) setText(show(props.value));
  }, [props.value]);
  const input = (
    <input
      id={props.id}
      class={props.class ?? 'input'}
      inputMode={props.integer ? 'numeric' : 'decimal'}
      autoComplete="off"
      placeholder={props.placeholder ?? '—'}
      aria-label={props.ariaLabel ?? props.label}
      value={text}
      onInput={(e) => {
        const t = (e.target as HTMLInputElement).value;
        setText(t);
        const n = parseDecimal(t);
        props.onChange(n === null ? null : props.integer ? Math.round(n) : n);
      }}
      onFocus={(e) => { focused.current = true; (e.target as HTMLInputElement).select(); }}
      onBlur={() => { focused.current = false; setText(show(props.value)); }}
    />
  );
  if (!props.label) return input;
  return (
    <div class="field">
      <label for={props.id}>{props.label}</label>
      {input}
    </div>
  );
}

/** Textarea bound to stored data; keeps the user's text while focused (no stale overwrites). */
export function TextArea(props: { value: string; onChange: (v: string) => void; label: string; id: string; placeholder?: string }) {
  const [text, setText] = useState(props.value);
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setText(props.value); }, [props.value]);
  return (
    <div class="field">
      <label for={props.id}>{props.label}</label>
      <textarea id={props.id} class="input" placeholder={props.placeholder} value={text}
        onFocus={() => { focused.current = true; }}
        onBlur={() => { focused.current = false; props.onChange(text); }}
        onInput={(e) => { const v = (e.target as HTMLTextAreaElement).value; setText(v); props.onChange(v); }} />
    </div>
  );
}

export function Stepper(props: { value: number | null; onChange: (v: number | null) => void; step: number; min?: number; ariaLabel: string; integer?: boolean }) {
  const bump = (dir: 1 | -1) => {
    const base = props.value ?? 0;
    const next = Math.round((base + dir * props.step) * 100) / 100;
    props.onChange(Math.max(props.min ?? 0, next));
  };
  return (
    <div class="stepper">
      <button type="button" aria-label={`Decrease ${props.ariaLabel}`} onClick={() => bump(-1)}>−</button>
      <NumberField class="" value={props.value} onChange={props.onChange} ariaLabel={props.ariaLabel} integer={props.integer} />
      <button type="button" aria-label={`Increase ${props.ariaLabel}`} onClick={() => bump(1)}>+</button>
    </div>
  );
}

export function TextField(props: { value: string; onChange: (v: string) => void; label: string; id?: string; placeholder?: string; multiline?: boolean; inputMode?: 'text' | 'numeric' | 'decimal' }) {
  return (
    <div class="field">
      <label for={props.id}>{props.label}</label>
      {props.multiline ? (
        <textarea id={props.id} class="input" placeholder={props.placeholder} value={props.value} onInput={(e) => props.onChange((e.target as HTMLTextAreaElement).value)} />
      ) : (
        <input id={props.id} class="input" placeholder={props.placeholder} inputMode={props.inputMode} value={props.value} onInput={(e) => props.onChange((e.target as HTMLInputElement).value)} />
      )}
    </div>
  );
}
