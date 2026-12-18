import {
  calculatePercentageMinorUnits,
  clampPrecision,
  extractInclusiveTaxMinorUnits,
  fromMinorUnits,
  multiplyMoney,
  parseMonetaryInput,
  toMinorUnits,
} from './money';
import {
  FinanceAddInInput,
  FinanceLineItemInput,
  LineCalculationResult,
  OrderCalculationInput,
  OrderCalculationResult,
  TaxPolicyConfig,
} from './types';

export const DEFAULT_FINANCE_TAX_POLICY: Omit<
  TaxPolicyConfig,
  'taxRatePercent' | 'serviceChargePercent'
> = {
  taxMode: 'exclusive',
  applyDiscountBeforeTax: true,
  serviceChargeTaxable: false,
};

function clampPercent(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.min(value, 100);
}

function resolveAddInCharge(addIn: FinanceAddInInput): number {
  if (addIn.modifier === 'No') return 0;
  if (!Number.isFinite(addIn.price) || addIn.price < 0) return 0;
  return addIn.price;
}

function resolveLineQuantity(quantity?: number): number {
  if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0) {
    return 1;
  }
  return quantity;
}

/**
 * Calculates decimal-safe add-ins, unit total, and quantity-adjusted line total.
 */
export function calculateLineItemTotals(
  line: FinanceLineItemInput,
  precision: number = 2
): LineCalculationResult {
  const safePrecision = clampPrecision(precision);
  const unitPriceMinor = toMinorUnits(
    Number.isFinite(line.unitPrice) && line.unitPrice >= 0 ? line.unitPrice : 0,
    safePrecision
  );

  let addInsMinor = 0;
  for (const addIn of line.addIns) {
    addInsMinor += toMinorUnits(resolveAddInCharge(addIn), safePrecision);
  }

  const lineUnitMinor = unitPriceMinor + addInsMinor;
  const quantity = resolveLineQuantity(line.quantity);
  const lineUnitAmount = fromMinorUnits(lineUnitMinor, safePrecision);
  const lineTotal =
    quantity === 1
      ? lineUnitAmount
      : multiplyMoney(lineUnitAmount, quantity, safePrecision);

  return {
    unitPrice: fromMinorUnits(unitPriceMinor, safePrecision),
    quantity,
    addInsUnitTotal: fromMinorUnits(addInsMinor, safePrecision),
    lineUnitTotal: lineUnitAmount,
    lineTotal,
  };
}

/**
 * Pure financial engine for order subtotal, modifiers/add-ins, pre-tax discounts,
 * optional service charge, tax, grand total, and tender change/balance.
 */
export function calculateOrderFinancials(
  input: OrderCalculationInput
): OrderCalculationResult {
  const safePrecision = clampPrecision(input.precision);
  const safeTaxPercent = clampPercent(input.taxRatePercent, 0);
  const safeDiscountPercent = clampPercent(input.discountPercent, 0);
  const safeServiceChargePercent = clampPercent(input.serviceChargePercent, 0);

  const taxMode = input.taxPolicy?.taxMode ?? DEFAULT_FINANCE_TAX_POLICY.taxMode;
  const applyDiscountBeforeTax =
    input.taxPolicy?.applyDiscountBeforeTax ??
    DEFAULT_FINANCE_TAX_POLICY.applyDiscountBeforeTax;
  const serviceChargeTaxable =
    input.taxPolicy?.serviceChargeTaxable ??
    DEFAULT_FINANCE_TAX_POLICY.serviceChargeTaxable;

  // 1. Subtotal in exact minor units (line base price + add-ins, * quantity)
  let subtotalMinor = 0;
  for (const item of input.items) {
    const lineTotals = calculateLineItemTotals(item, safePrecision);
    subtotalMinor += toMinorUnits(lineTotals.lineTotal, safePrecision);
  }

  let discountMinor = 0;
  let discountedSubtotalMinor = subtotalMinor;
  let serviceChargeMinor = 0;
  let taxableBaseMinor = subtotalMinor;
  let taxMinor = 0;
  let grandTotalMinor = 0;

  if (taxMode === 'inclusive') {
    // Tax-inclusive menu pricing:
    // Discount reduces the gross item price first; service charge is added on discounted amount;
    // tax is extracted from the taxable gross base.
    discountMinor = Math.min(
      subtotalMinor,
      calculatePercentageMinorUnits(subtotalMinor, safeDiscountPercent)
    );
    discountedSubtotalMinor = Math.max(0, subtotalMinor - discountMinor);
    serviceChargeMinor = calculatePercentageMinorUnits(
      discountedSubtotalMinor,
      safeServiceChargePercent
    );
    taxableBaseMinor = serviceChargeTaxable
      ? discountedSubtotalMinor + serviceChargeMinor
      : discountedSubtotalMinor;
    taxMinor = extractInclusiveTaxMinorUnits(taxableBaseMinor, safeTaxPercent);
    grandTotalMinor = discountedSubtotalMinor + serviceChargeMinor;
  } else if (applyDiscountBeforeTax) {
    // Standard tax-exclusive POS calculation:
    // 1) Discount reduces subtotal before tax.
    // 2) Service charge (if configured) applies to discounted subtotal.
    // 3) Tax applies to discounted subtotal (+ service charge if configured taxable).
    discountMinor = Math.min(
      subtotalMinor,
      calculatePercentageMinorUnits(subtotalMinor, safeDiscountPercent)
    );
    discountedSubtotalMinor = Math.max(0, subtotalMinor - discountMinor);
    serviceChargeMinor = calculatePercentageMinorUnits(
      discountedSubtotalMinor,
      safeServiceChargePercent
    );
    taxableBaseMinor = serviceChargeTaxable
      ? discountedSubtotalMinor + serviceChargeMinor
      : discountedSubtotalMinor;
    taxMinor = calculatePercentageMinorUnits(taxableBaseMinor, safeTaxPercent);
    grandTotalMinor = discountedSubtotalMinor + serviceChargeMinor + taxMinor;
  } else {
    // Optional post-tax discount mode (retained only as an explicit policy toggle)
    serviceChargeMinor = calculatePercentageMinorUnits(
      subtotalMinor,
      safeServiceChargePercent
    );
    taxableBaseMinor = serviceChargeTaxable
      ? subtotalMinor + serviceChargeMinor
      : subtotalMinor;
    taxMinor = calculatePercentageMinorUnits(taxableBaseMinor, safeTaxPercent);
    const preDiscountGrossMinor = subtotalMinor + serviceChargeMinor + taxMinor;
    discountMinor = Math.min(
      preDiscountGrossMinor,
      calculatePercentageMinorUnits(preDiscountGrossMinor, safeDiscountPercent)
    );
    discountedSubtotalMinor = Math.max(0, subtotalMinor - discountMinor);
    grandTotalMinor = Math.max(0, preDiscountGrossMinor - discountMinor);
  }

  const paidAmount = parseMonetaryInput(input.paidInput, safePrecision);
  const paidMinor = toMinorUnits(paidAmount, safePrecision);
  const changeMinor = paidMinor - grandTotalMinor;
  const balanceDueMinor = Math.max(0, grandTotalMinor - paidMinor);

  const total = fromMinorUnits(grandTotalMinor, safePrecision);

  return {
    subtotal: fromMinorUnits(subtotalMinor, safePrecision),
    discountPercent: safeDiscountPercent,
    discountAmount: fromMinorUnits(discountMinor, safePrecision),
    discountedSubtotal: fromMinorUnits(discountedSubtotalMinor, safePrecision),
    taxableBase: fromMinorUnits(taxableBaseMinor, safePrecision),
    serviceChargePercent: safeServiceChargePercent,
    serviceChargeAmount: fromMinorUnits(serviceChargeMinor, safePrecision),
    taxRatePercent: safeTaxPercent,
    tax: fromMinorUnits(taxMinor, safePrecision),
    taxMode,
    total,
    grandTotal: total,
    paid: paidAmount,
    change: fromMinorUnits(changeMinor, safePrecision),
    balanceDue: fromMinorUnits(balanceDueMinor, safePrecision),
    isPaidInFull: grandTotalMinor === 0 ? paidMinor >= 0 : paidMinor >= grandTotalMinor,
    precision: safePrecision,
    currencyCode: input.currencyCode,
    branchId: input.branchId,
  };
}
