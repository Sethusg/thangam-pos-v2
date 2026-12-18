import { describe, expect, it } from 'vitest';
import {
  ADD_INS,
  CATEGORIES,
  DEFAULT_ACTIVE_CURRENCY,
  DEFAULT_CURRENCY_ID,
  DEFAULT_TAX_PERCENT,
  INITIAL_ORDERS,
  MENU_ITEMS,
  calculateOrderTotals,
  formatCurrency,
  getActiveCurrencySymbol,
} from '../../../data/menuData';
import { calculateLineItemTotals, calculateOrderFinancials } from '../calculator';

describe('calculator — POS line items, pre-tax discounts, tax, service charge, and grand total', () => {
  it('defaults to INR (₹) while preserving existing tax policy and catalog counts', () => {
    expect(DEFAULT_CURRENCY_ID).toBe('inr');
    expect(DEFAULT_ACTIVE_CURRENCY.code).toBe('INR');
    expect(getActiveCurrencySymbol()).toBe('₹');
    expect(formatCurrency(150)).toBe('₹150.00');

    // Preserve existing tax rate & catalog untouched
    expect(DEFAULT_TAX_PERCENT).toBe(8.5);
    expect(CATEGORIES).toHaveLength(6);
    expect(MENU_ITEMS).toHaveLength(60);
    expect(ADD_INS).toHaveLength(25);
  });

  it('calculates line item modifiers (No = 0, Add/Lite/Extra = price) and quantities safely', () => {
    const line = calculateLineItemTotals({
      unitPrice: 120,
      quantity: 2,
      addIns: [
        { price: 25, modifier: 'Add' },
        { price: 30, modifier: 'No' },
        { price: 15, modifier: 'Extra' },
      ],
    });

    expect(line.addInsUnitTotal).toBe(40);
    expect(line.lineUnitTotal).toBe(160);
    expect(line.lineTotal).toBe(320);
  });

  it('applies discounts on pre-tax subtotal before calculating tax (exclusive mode)', () => {
    const result = calculateOrderFinancials({
      items: [{ unitPrice: 100, addIns: [] }],
      paidInput: '100',
      taxRatePercent: 8.5,
      discountPercent: 10,
      precision: 2,
      currencyCode: 'INR',
    });

    // Subtotal: 100.00 -> Discount 10%: 10.00 -> Taxable Base: 90.00
    // Tax 8.5% of 90.00 = 7.65 -> Grand Total = 97.65 -> Change = 2.35
    expect(result.subtotal).toBe(100);
    expect(result.discountAmount).toBe(10);
    expect(result.discountedSubtotal).toBe(90);
    expect(result.taxableBase).toBe(90);
    expect(result.tax).toBe(7.65);
    expect(result.total).toBe(97.65);
    expect(result.grandTotal).toBe(97.65);
    expect(result.paid).toBe(100);
    expect(result.change).toBe(2.35);
    expect(result.balanceDue).toBe(0);
    expect(result.isPaidInFull).toBe(true);
  });

  it('supports configured service charge (non-taxable and taxable modes)', () => {
    const nonTaxableSvc = calculateOrderFinancials({
      items: [{ unitPrice: 200, addIns: [] }],
      paidInput: '',
      taxRatePercent: 10,
      discountPercent: 10,
      serviceChargePercent: 5,
      taxPolicy: { serviceChargeTaxable: false },
      precision: 2,
    });

    // Subtotal 200 -> Disc 20 -> Net 180 -> Svc 5% (9) -> Tax 10% of 180 (18) -> Total 207
    expect(nonTaxableSvc.discountedSubtotal).toBe(180);
    expect(nonTaxableSvc.serviceChargeAmount).toBe(9);
    expect(nonTaxableSvc.taxableBase).toBe(180);
    expect(nonTaxableSvc.tax).toBe(18);
    expect(nonTaxableSvc.grandTotal).toBe(207);
    expect(nonTaxableSvc.balanceDue).toBe(207);
    expect(nonTaxableSvc.isPaidInFull).toBe(false);

    const taxableSvc = calculateOrderFinancials({
      items: [{ unitPrice: 200, addIns: [] }],
      paidInput: '207.90',
      taxRatePercent: 10,
      discountPercent: 10,
      serviceChargePercent: 5,
      taxPolicy: { serviceChargeTaxable: true },
      precision: 2,
    });

    // Taxable base = 180 + 9 = 189 -> Tax 10% = 18.90 -> Total 207.90
    expect(taxableSvc.taxableBase).toBe(189);
    expect(taxableSvc.tax).toBe(18.9);
    expect(taxableSvc.grandTotal).toBe(207.9);
    expect(taxableSvc.isPaidInFull).toBe(true);
  });

  it('supports tax-inclusive calculation policy', () => {
    const result = calculateOrderFinancials({
      items: [{ unitPrice: 105, addIns: [] }],
      paidInput: '105',
      taxRatePercent: 5,
      discountPercent: 0,
      taxPolicy: { taxMode: 'inclusive' },
      precision: 2,
    });

    expect(result.subtotal).toBe(105);
    expect(result.tax).toBe(5);
    expect(result.grandTotal).toBe(105);
    expect(result.change).toBe(0);
  });

  it('supports 0-decimal and 3-decimal currency precisions cleanly', () => {
    const zeroDec = calculateOrderFinancials({
      items: [{ unitPrice: 100, addIns: [{ price: 15, modifier: 'Add' }] }],
      paidInput: '130',
      taxRatePercent: 8.5,
      discountPercent: 10,
      precision: 0,
    });
    // 115 - 10% (12) = 103 -> tax 8.5% of 103 = 8.755 -> 9 -> total 112
    expect(zeroDec.discountAmount).toBe(12);
    expect(zeroDec.discountedSubtotal).toBe(103);
    expect(zeroDec.tax).toBe(9);
    expect(zeroDec.total).toBe(112);
    expect(zeroDec.change).toBe(18);

    const threeDec = calculateOrderFinancials({
      items: [{ unitPrice: 10.005, addIns: [] }],
      paidInput: '11',
      taxRatePercent: 5,
      discountPercent: 0,
      precision: 3,
    });
    expect(threeDec.subtotal).toBe(10.005);
    expect(threeDec.tax).toBe(0.5);
    expect(threeDec.total).toBe(10.505);
    expect(threeDec.change).toBe(0.495);
  });

  it('clamps invalid percentages and 100% discount gracefully', () => {
    const fullDiscount = calculateOrderFinancials({
      items: [{ unitPrice: 50, addIns: [{ price: 10, modifier: 'Add' }] }],
      paidInput: '0',
      taxRatePercent: 8.5,
      discountPercent: 150,
      precision: 2,
    });
    expect(fullDiscount.discountPercent).toBe(100);
    expect(fullDiscount.discountAmount).toBe(60);
    expect(fullDiscount.discountedSubtotal).toBe(0);
    expect(fullDiscount.tax).toBe(0);
    expect(fullDiscount.total).toBe(0);
    expect(fullDiscount.isPaidInFull).toBe(true);

    const badInputs = calculateOrderFinancials({
      items: [{ unitPrice: 50, addIns: [] }],
      paidInput: 'not-a-number',
      taxRatePercent: Number.NaN,
      discountPercent: -25,
      precision: 2,
    });
    expect(badInputs.taxRatePercent).toBe(0);
    expect(badInputs.discountPercent).toBe(0);
    expect(badInputs.total).toBe(50);
    expect(badInputs.paid).toBe(0);
  });

  it('preserves exact totals for all existing seeded orders (#4-#8)', () => {
    const expectedByOrder: Record<number, { subtotal: number; tax: number; total: number }> = {
      4: { subtotal: 19.65, tax: 1.67, total: 21.32 },
      5: { subtotal: 11.9, tax: 1.01, total: 12.91 },
      6: { subtotal: 21.75, tax: 1.85, total: 23.6 },
      7: { subtotal: 14.25, tax: 1.21, total: 15.46 },
      8: { subtotal: 31.59, tax: 2.69, total: 34.28 },
    };

    for (const order of INITIAL_ORDERS) {
      const totals = calculateOrderTotals(
        order.items,
        order.paidInput,
        DEFAULT_TAX_PERCENT,
        0,
        0,
        2
      );
      const expected = expectedByOrder[order.orderNumber];
      expect(totals.subtotal).toBe(expected.subtotal);
      expect(totals.tax).toBe(expected.tax);
      expect(totals.total).toBe(expected.total);
    }
  });
});
