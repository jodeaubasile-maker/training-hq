import { render, fireEvent } from '@testing-library/preact';
import { h } from 'preact';
import { expect, it } from 'vitest';
import { NumberField, TextArea } from '../../src/ui/fields';

it('NumberField keeps what the user is typing when a stale value arrives', () => {
  const { container, rerender } = render(h(NumberField, { value: 70, onChange: () => {}, ariaLabel: 'w' }));
  const input = container.querySelector('input')!;
  fireEvent.focus(input);
  fireEvent.input(input, { target: { value: '72,' } });
  rerender(h(NumberField, { value: 7, onChange: () => {}, ariaLabel: 'w' }));
  expect(input.value).toBe('72,');
  fireEvent.blur(input);
  rerender(h(NumberField, { value: 72.5, onChange: () => {}, ariaLabel: 'w' }));
  expect(input.value).toBe('72.5');
});

it('TextArea keeps typed text while focused despite stale stored value', () => {
  const { container, rerender } = render(h(TextArea, { value: '', onChange: () => {}, label: 'Notes', id: 'n' }));
  const ta = container.querySelector('textarea')!;
  fireEvent.focus(ta);
  fireEvent.input(ta, { target: { value: 'abc' } });
  rerender(h(TextArea, { value: 'ab', onChange: () => {}, label: 'Notes', id: 'n' }));
  expect(ta.value).toBe('abc');
});
