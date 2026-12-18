import { describe, expect, it } from 'vitest';
import {
  addMoney,
  calculatePercentageAmount,
  clampPrecision,
  extractInclusiveTaxMinorUnits,
  formatMoney,
  formatSignedMoney,
  fromMinorUnits,
  multiplyMoney,
  parseMonetaryInput,
  roundMoney,
  subtractMoney,
  sumMoney,
  toMinorUnits,
} from '../money';

describe('money — decimal-safe arithmetic & configurable precision', () => {
  it('avoids IEEE-754 floating-point drift on addition and rounding', () => {
    expect(addMoney(0.1, 0.2, 2)).toBe(0.3);
    expect(sumMoney([0.1, 0.2, 0.3], 2)).toBe(0.6);
    expect(roundMoney(1.005, 2)).toBe(1.01);
    expect(roundMoney(-1.005, 2)).toBe(-1.01);
    expect(roundMoney(2.68515, 2)).toBe(2.69);
    expect(subtractMoney(100, 99.9, 2)).toBe(0.1);
  });

  it('converts accurately between major and minor units across precisions', () => {
    expect(toMinorUnits(123.45, 2)).toBe(12345);
    expect(fromMinorUnits(12345, 2)).toBe(123.45);

    expect(toMinorUnits(123.5, 0)).toBe(124);
    expect(fromMinorUnits(124, 0)).toBe(124);

    expect(toMinorUnits(1.2345, 3)).toBe(1235);
    expect(fromMinorUnits(1235, 3)).toBe(1.235);

    expect(toMinorUnits(-0, 2)).toBe(0);
    expect(toMinorUnits('1.005e2', 2)).toBe(10050);
  });

  it('clamps invalid or out-of-range precision safely', () => {
    expect(clampPrecision(undefined)).toBe(2);
    expect(clampPrecision(-1)).toBe(0);
    expect(clampPrecision(5)).toBe(3);
    expect(clampPrecision(1.5)).toBe(2);
  });

  it('multiplies and computes exact percentage amounts without float error', () => {
    expect(multiplyMoney(19.99, 3, 2)).toBe(59.97);
    expect(multiplyMoney(1.005, 2, 2)).toBe(2.02);
    expect(calculatePercentageAmount(19.99, 8.5, 2)).toBe(1.7);
    expect(calculatePercentageAmount(1.0, 0.5, 2)).toBe(0.01);
    expect(calculatePercentageAmount(1000, 18, 0)).toBe(180);
    expect(calculatePercentageAmount(10.005, 10, 3)).toBe(1.001);
  });

  it('extracts inclusive tax in minor units accurately', () => {
    // Gross ₹105.00 with 5% inclusive tax -> Net ₹100.00, Tax ₹5.00
    expect(extractInclusiveTaxMinorUnits(10500, 5)).toBe(500);
    // Gross ₹118.00 with 18% inclusive tax -> Net ₹100.00, Tax ₹18.00
    expect(extractInclusiveTaxMinorUnits(11800, 18)).toBe(1800);
    expect(extractInclusiveTaxMinorUnits(10000, 0)).toBe(0);
  });

  it('formats INR, zero-decimal, 3-decimal, and suffix currencies cleanly', () => {
    const inr = { symbol: '₹', decimals: 2, symbolPosition: 'before' as const };
    const zeroDec = { symbol: '¥', decimals: 0, symbolPosition: 'before' as const };
    const threeDec = { symbol: 'BD', decimals: 3, symbolPosition: 'after' as const };
    const eur = { symbol: '€', decimals: 2, symbolPosition: 'after' as const };

    expect(formatMoney(1245.5, inr)).toBe('₹1245.50');
    expect(formatMoney(-29.3, inr)).toBe('-₹29.30');
    expect(formatSignedMoney(12.5, inr)).toBe('+₹12.50');
    expect(formatSignedMoney(-12.5, inr)).toBe('-₹12.50');
    expect(formatSignedMoney(0, inr)).toBe('₹0.00');

    expect(formatMoney(1245.5, zeroDec)).toBe('¥1246');
    expect(formatMoney(1.2345, threeDec)).toBe('1.235 BD');
    expect(formatMoney(25.5, eur)).toBe('25.50 €');
  });

  it('sanitizes monetary inputs gracefully', () => {
    expect(parseMonetaryInput('', 2)).toBe(0);
    expect(parseMonetaryInput('abc', 2)).toBe(0);
    expect(parseMonetaryInput(-5, 2)).toBe(0);
    expect(parseMonetaryInput('250.505', 2)).toBe(250.51);
    expect(parseMonetaryInput('250.505', 0)).toBe(251);
  });
});
