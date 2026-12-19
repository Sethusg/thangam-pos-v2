import { DenominationEntry } from '../../types/pos';
import { addMoney, clampPrecision, roundMoney } from '../finance';
import { DenominationCalculation, InrDenominationSpec } from './types';

/**
 * Official INR currency denominations supported at EOD cash drawer reconciliation:
 * Notes: ₹500, ₹200, ₹100, ₹50, ₹20, ₹10
 * Coins: ₹5, ₹2, ₹1
 */
export const INR_DENOMINATIONS: readonly InrDenominationSpec[] = [
  { id: 'inr-500', label: '₹500', type: 'bill', value: 500, minorUnits: 50000 },
  { id: 'inr-200', label: '₹200', type: 'bill', value: 200, minorUnits: 20000 },
  { id: 'inr-100', label: '₹100', type: 'bill', value: 100, minorUnits: 10000 },
  { id: 'inr-50', label: '₹50', type: 'bill', value: 50, minorUnits: 5000 },
  { id: 'inr-20', label: '₹20', type: 'bill', value: 20, minorUnits: 2000 },
  { id: 'inr-10', label: '₹10', type: 'bill', value: 10, minorUnits: 1000 },
  { id: 'inr-5', label: '₹5', type: 'coin', value: 5, minorUnits: 500 },
  { id: 'inr-2', label: '₹2', type: 'coin', value: 2, minorUnits: 200 },
  { id: 'inr-1', label: '₹1', type: 'coin', value: 1, minorUnits: 100 },
];

export function createEmptyDenominationCounts(): Record<string, number> {
  const map: Record<string, number> = {};
  for (const spec of INR_DENOMINATIONS) {
    map[spec.id] = 0;
  }
  return map;
}

/**
 * Computes a greedy whole-rupee INR denomination breakdown for an expected drawer amount.
 */
export function buildGreedyInrDenominations(
  amount: number
): Record<string, number> {
  const counts = createEmptyDenominationCounts();
  if (!Number.isFinite(amount) || amount <= 0) {
    return counts;
  }
  let remainingMinor = Math.max(0, Math.round(amount * 100));
  for (const spec of INR_DENOMINATIONS) {
    if (remainingMinor >= spec.minorUnits) {
      const qty = Math.floor(remainingMinor / spec.minorUnits);
      counts[spec.id] = qty;
      remainingMinor -= qty * spec.minorUnits;
    }
  }
  return counts;
}

/**
 * Calculates per-denomination totals, notes total, coins total, and total counted cash.
 */
export function calculateDenominationTotals(
  counts: Record<string, number>,
  precision = 2
): DenominationCalculation {
  const safePrecision = clampPrecision(precision);
  let billsTotal = 0;
  let coinsTotal = 0;

  const entries: DenominationEntry[] = INR_DENOMINATIONS.map((spec) => {
    const raw = counts[spec.id] ?? 0;
    const count =
      Number.isFinite(raw) && raw > 0 ? Math.min(9999, Math.floor(raw)) : 0;
    const total = roundMoney(count * spec.value, safePrecision);
    if (spec.type === 'bill') {
      billsTotal = addMoney(billsTotal, total, safePrecision);
    } else {
      coinsTotal = addMoney(coinsTotal, total, safePrecision);
    }
    return {
      id: spec.id,
      label: spec.label,
      type: spec.type,
      value: spec.value,
      count,
      total,
    };
  });

  const totalCash = addMoney(billsTotal, coinsTotal, safePrecision);
  return { entries, billsTotal, coinsTotal, totalCash };
}
