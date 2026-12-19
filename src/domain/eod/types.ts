import {
  ActiveShift,
  CompletedShift,
  DenominationEntry,
  EodReport,
  Order,
  StaffRole,
} from '../../types/pos';

export interface InrDenominationSpec {
  id: string;
  label: string;
  type: 'bill' | 'coin';
  value: number;
  minorUnits: number;
}

export interface DenominationCalculation {
  entries: DenominationEntry[];
  billsTotal: number;
  coinsTotal: number;
  totalCash: number;
}

export interface ShiftScope {
  shiftId: string;
  registerNumber: string;
  branchId: string;
}

export interface ShiftTransactionGuardResult {
  ok: boolean;
  reason?:
    | 'closed_shift'
    | 'different_shift'
    | 'different_register'
    | 'different_branch';
  message?: string;
}

export interface ShiftEodMetrics {
  completedOrdersCount: number;
  refundedOrdersCount: number;
  voidedOrdersCount: number;
  cancelledOrdersCount: number;
  unpaidOrdersCount: number;
  partialOrdersCount: number;
  openOrdersCount: number;
  openOrderNumbers: number[];
  voidedTotal: number;
  subtotal: number;
  tax: number;
  discounts: number;
  grossRevenue: number;
  refundedTotal: number;
  totalRevenue: number;
  cashSales: number;
  cashRefunds: number;
  netCashSales: number;
  cardTotal: number;
  cardRefunds: number;
  netCardTotal: number;
  onlineTotal: number;
  onlineRefunds: number;
  netOnlineTotal: number;
  netsTotal: number;
  qrTotal: number;
  chequeTotal: number;
  kioskTotal: number;
  giftCardTotal: number;
}

export interface CashReconciliationInput {
  openingFloat: number;
  cashSales: number;
  cashRefunds: number;
  cashAdjustments: number;
  actualClosingCash: number;
  precision?: number;
}

export interface CashReconciliationResult {
  openingFloat: number;
  cashSales: number;
  cashRefunds: number;
  cashAdjustments: number;
  netCashSales: number;
  expectedClosingCash: number;
  actualClosingCash: number;
  netCashCollected: number;
  cashVariance: number;
  varianceStatus: 'balanced' | 'extra' | 'short';
}

export type EodClosureFailureReason =
  | 'no_active_shift'
  | 'duplicate_eod_closure'
  | 'register_mismatch'
  | 'branch_mismatch'
  | 'invalid_opening_float'
  | 'invalid_cash_counted'
  | 'invalid_cash_adjustment'
  | 'open_orders_pending'
  | 'variance_note_required';

export interface EodClosureInput {
  activeShift: ActiveShift | null;
  registerNumber: string;
  branchId: string;
  orders: Order[];
  eodReports: EodReport[];
  shiftLog: CompletedShift[];
  defaultTaxPercent: number;
  openingFloat: number;
  cashAdjustments?: number;
  denominations: DenominationEntry[];
  cashCounted?: number;
  notes?: string;
  checkOutAt?: number;
  currencyCode?: string;
  precision?: number;
  allowOpenOrders?: boolean;
}

export interface EodClosureValidationResult {
  ok: boolean;
  reason?: EodClosureFailureReason;
  message?: string;
  metrics: ShiftEodMetrics;
  reconciliation: CashReconciliationResult;
}

export interface EodClosureResult {
  ok: boolean;
  reason?: EodClosureFailureReason;
  message?: string;
  report?: EodReport;
  closedShift?: CompletedShift;
  stampedOrders?: Order[];
  metrics: ShiftEodMetrics;
  reconciliation: CashReconciliationResult;
}

export interface ShiftStartInput {
  employeeId: string;
  role: StaffRole;
  branchId: string;
  registerNumber: string;
  openingFloat?: number;
  clockInAt?: number;
  shiftId?: string;
}
