import { describe, expect, it } from 'vitest';
import { matchFood, nutritionFor, parseDescription, resolveAmount, type FoodRow } from '../../src/domain/describe';

// TEST DATA ONLY — shaped like CIQUAL rows (per 100 g), values invented for the tests.
const DB: FoodRow[] = [
  { c: '5000', fr: 'Bière blonde', en: 'Beer, lager', kcal: 40, p: 0.4, cg: 3, f: 0 },
  { c: '5001', fr: 'Bière sans alcool', en: 'Beer, alcohol-free', kcal: 20, p: 0.3, cg: 4, f: 0 },
  { c: '6000', fr: 'Huître creuse, crue', en: 'Oyster, Pacific, raw', kcal: 70, p: 9, cg: 3, f: 2 },
  { c: '7000', fr: 'Pain baguette', en: 'Bread, French baguette', kcal: 270, p: 9, cg: 55, f: 1.5 },
  { c: '7001', fr: 'Pain complet', en: 'Bread, wholemeal', kcal: 240, p: 9, cg: 45, f: 2.5 },
  { c: '8000', fr: 'Skyr nature', en: 'Skyr, plain', kcal: 60, p: 10, cg: 4, f: 0.2 },
  { c: '9000', fr: 'Vin rouge', en: 'Wine, red', kcal: 85, p: 0.1, cg: 1, f: 0 },
  { c: '9100', fr: 'Oeuf, cuit dur', en: 'Egg, hard-boiled', kcal: 140, p: 13, cg: 1, f: 10 },
];

describe('parseDescription', () => {
  it('splits items and reads quantities in English', () => {
    expect(parseDescription('a beer and 3 oysters')).toEqual([
      { raw: 'a beer', qty: 1, unit: null, words: ['beer'] },
      { raw: '3 oysters', qty: 3, unit: null, words: ['oyster'] },
    ]);
  });
  it('French, units and fractions', () => {
    expect(parseDescription('deux verres de vin rouge, 150 g de skyr et une demi baguette')).toEqual([
      { raw: 'deux verres de vin rouge', qty: 2, unit: 'glass', words: ['vin', 'rouge'] },
      { raw: '150 g de skyr', qty: 150, unit: 'g', words: ['skyr'] },
      { raw: 'une demi baguette', qty: 0.5, unit: null, words: ['baguette'] },
    ]);
  });
  it('drink sizes in the text', () => {
    expect(parseDescription('a 50cl beer')[0]).toMatchObject({ qty: 50, unit: 'cl', words: ['beer'] });
    expect(parseDescription('pint of beer')[0]).toMatchObject({ qty: 1, unit: 'pint', words: ['beer'] });
  });
  it('ignores empty pieces', () => {
    expect(parseDescription(' , and ')).toEqual([]);
  });
});

describe('matchFood', () => {
  it('finds English and French names, generic first', () => {
    expect(matchFood(['beer'], DB)[0].food.c).toBe('5000');
    expect(matchFood(['oyster'], DB)[0].food.c).toBe('6000');
    expect(matchFood(['vin', 'rouge'], DB)[0].food.c).toBe('9000');
  });
  it('is accent and plural tolerant', () => {
    expect(matchFood(['huitres'], DB)[0].food.c).toBe('6000');
    expect(matchFood(['eggs'], DB)[0].food.c).toBe('9100');
  });
  it('flags ambiguity when candidates are close', () => {
    const m = matchFood(['bread'], DB);
    expect(m.map((x) => x.food.c)).toEqual(expect.arrayContaining(['7000', '7001']));
    expect(m[0].confident).toBe(false);
  });
  it('the plain name wins over qualified variants (beer vs alcohol-free beer)', () => {
    expect(matchFood(['beer'], DB)[0]).toMatchObject({ confident: true, food: { c: '5000' } });
  });
  it('confident when one clear winner', () => {
    expect(matchFood(['skyr'], DB)[0].confident).toBe(true);
  });
  it('nothing for unknown words', () => {
    expect(matchFood(['zzzz'], DB)).toEqual([]);
  });
});

describe('resolveAmount', () => {
  it('grams and millilitres are direct', () => {
    expect(resolveAmount({ qty: 150, unit: 'g' }, DB[5])).toEqual({ grams: 150 });
    expect(resolveAmount({ qty: 50, unit: 'cl' }, DB[0])).toEqual({ grams: 500 });
    expect(resolveAmount({ qty: 1, unit: 'pint' }, DB[0])).toEqual({ grams: 568 });
  });
  it('a beer without size asks which size', () => {
    const r = resolveAmount({ qty: 1, unit: null }, DB[0]);
    expect(r).toMatchObject({ grams: null, question: { kind: 'size' } });
    expect((r as { question: { options: { label: string; grams: number }[] } }).question.options.map((o) => o.label)).toEqual(['25 cl', '33 cl', '50 cl']);
  });
  it('counted items use a typical portion that is shown and editable', () => {
    expect(resolveAmount({ qty: 3, unit: null }, DB[2])).toEqual({ grams: 3 * 15, portion: { per: 15, label: 'oyster' } });
  });
  it('unknown portion asks for grams', () => {
    expect(resolveAmount({ qty: 1, unit: null }, DB[5])).toMatchObject({ grams: null, question: { kind: 'grams' } });
  });
});

describe('nutritionFor', () => {
  it('scales per-100 g values', () => {
    expect(nutritionFor(DB[2], 45)).toEqual({ kcal: 32, protein: 4.1, carbs: 1.4, fat: 0.9 });
  });
});
