import type { Units } from '../domain/types';

// Weights are always stored in kilograms. Conversion happens only at the
// edges (display and input), so switching units never changes saved data.

const KG_PER_LB = 0.45359237;

export function toDisplay(kg: number, units: Units): number {
  const v = units === 'kg' ? kg : kg / KG_PER_LB;
  return Math.round(v * 10) / 10;
}

export function fromDisplay(value: number, units: Units): number {
  const kg = units === 'kg' ? value : value * KG_PER_LB;
  return Math.round(kg * 100) / 100;
}

/** The step used by the − / + buttons, in the user's units. */
export function weightStep(units: Units): number {
  return units === 'kg' ? 2.5 : 5;
}

/** Moves a kg weight by one display step, snapping to the step grid. */
export function stepWeight(kg: number, direction: 1 | -1, units: Units): number {
  const step = weightStep(units);
  const shown = toDisplay(kg, units);
  const snapped = Math.round(shown / step) * step;
  const next = snapped === shown ? shown + direction * step : direction === 1 ? Math.ceil(shown / step) * step : Math.floor(shown / step) * step;
  return fromDisplay(Math.max(0, next), units);
}

export function formatWeight(kg: number, units: Units): string {
  const v = toDisplay(kg, units);
  return `${Number.isInteger(v) ? v : v.toFixed(1)} ${units}`;
}
