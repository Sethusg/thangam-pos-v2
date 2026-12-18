export type CurrencyPrecision = 0 | 1 | 2 | 3;

export type CurrencySymbolPlacement = 'before' | 'after';

export type TaxMode = 'exclusive' | 'inclusive';

export type FinanceModifierType = 'No' | 'Add' | 'Lite' | 'Extra';

export interface CurrencyDescriptor {
  id: string;
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  symbolPosition: CurrencySymbolPlacement;
  isActive: boolean;
}

export interface TaxPolicyConfig {
  taxRatePercent: number;
  taxMode: TaxMode;
  applyDiscountBeforeTax: boolean;
  serviceChargePercent: number;
  serviceChargeTaxable: boolean;
}

export interface ServiceChargeConfig {
  ratePercent: number;
  taxable: boolean;
  label?: string;
}

export interface BranchFinancialContext {
  branchId: string;
  registerNumber: string;
  currency: Pick<CurrencyDescriptor, 'code' | 'symbol' | 'decimals' | 'symbolPosition'>;
  taxPolicy: TaxPolicyConfig;
}

export interface FinanceAddInInput {
  price: number;
  modifier?: FinanceModifierType;
}

export interface FinanceLineItemInput {
  id?: string;
  unitPrice: number;
  quantity?: number;
  addIns: ReadonlyArray<FinanceAddInInput>;
}

export interface LineCalculationResult {
  unitPrice: number;
  quantity: number;
  addInsUnitTotal: number;
  lineUnitTotal: number;
  lineTotal: number;
}

export interface OrderCalculationInput {
  items: ReadonlyArray<FinanceLineItemInput>;
  paidInput: string | number;
  taxRatePercent?: number;
  discountPercent?: number;
  serviceChargePercent?: number;
  taxPolicy?: Partial<Omit<TaxPolicyConfig, 'taxRatePercent' | 'serviceChargePercent'>>;
  precision?: number;
  currencyCode?: string;
  branchId?: string;
}

export interface OrderCalculationResult {
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  discountedSubtotal: number;
  taxableBase: number;
  serviceChargePercent: number;
  serviceChargeAmount: number;
  taxRatePercent: number;
  tax: number;
  taxMode: TaxMode;
  total: number;
  grandTotal: number;
  paid: number;
  change: number;
  balanceDue: number;
  isPaidInFull: boolean;
  precision: number;
  currencyCode?: string;
  branchId?: string;
}
