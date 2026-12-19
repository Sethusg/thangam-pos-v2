import {
  ActiveShift,
  CompletedShift,
  EodReport,
  Order,
  PaymentType,
} from '../../types/pos';
import {
  addMoney,
  calculateOrderFinancials,
  clampPrecision,
  roundMoney,
  subtractMoney,
} from '../finance';
import { derivePaymentStatus } from '../orders';
import {
  CashReconciliationInput,
  CashReconciliationResult,
  EodClosureInput,
  EodClosureResult,
  EodClosureValidationResult,
  ShiftEodMetrics,
  ShiftScope,
  ShiftStartInput,
  ShiftTransactionGuardResult,
} from './types';

export const DEFAULT_BRANCH_ID = 'south-east-store';

export function normalizeBranchId(branchNameOrId?: string): string {
  const trimmed = (branchNameOrId ?? '').trim().toLowerCase();
  if (!trimmed) return DEFAULT_BRANCH_ID;
  const slug = trimmed
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || DEFAULT_BRANCH_ID;
}

export function normalizeRegisterNumber(registerNumber?: string): string {
  const trimmed = (registerNumber ?? '').trim();
  return trimmed || '42524';
}

export function createShiftId(nowMs = Date.now()): string {
  return `shift-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
}

export function startShiftRecord(input: ShiftStartInput): ActiveShift {
  const clockInAt = input.clockInAt ?? Date.now();
  return {
    id: input.shiftId?.trim() || createShiftId(clockInAt),
    branchId: normalizeBranchId(input.branchId),
    registerNumber: normalizeRegisterNumber(input.registerNumber),
    employeeId: input.employeeId.trim().toUpperCase(),
    role: input.role,
    clockInAt,
    openingFloat:
      typeof input.openingFloat === 'number' && Number.isFinite(input.openingFloat)
        ? Math.max(0, roundMoney(input.openingFloat))
        : undefined,
    status: 'open',
  };
}

/**
 * Checks whether a shift ID has already been closed via EOD or clocked out as closed.
 */
export function isShiftClosed(
  shiftId: string | undefined,
  eodReports: EodReport[],
  shiftLog: CompletedShift[]
): boolean {
  if (!shiftId) return false;
  if (eodReports.some((r) => r.shiftId === shiftId)) {
    return true;
  }
  return shiftLog.some(
    (s) => s.id === shiftId && (Boolean(s.eodClosed) || s.status === 'closed')
  );
}

/**
 * Guards against adding, mutating, or completing transactions on closed shifts,
 * or silently reassigning an order from another shift, register, or branch.
 */
export function validateShiftTransactionAccess(
  order: Pick<Order, 'orderNumber' | 'shiftId' | 'registerNumber' | 'branchId' | 'status'>,
  activeShift: ActiveShift | null,
  eodReports: EodReport[],
  shiftLog: CompletedShift[]
): ShiftTransactionGuardResult {
  if (order.shiftId && isShiftClosed(order.shiftId, eodReports, shiftLog)) {
    return {
      ok: false,
      reason: 'closed_shift',
      message: `Shift ${order.shiftId} is already closed. Start a new shift or Next Order before recording new transactions.`,
    };
  }

  if (!activeShift) {
    return { ok: true };
  }

  if (isShiftClosed(activeShift.id, eodReports, shiftLog) || activeShift.status === 'closed') {
    return {
      ok: false,
      reason: 'closed_shift',
      message: `Active shift ${activeShift.id} is closed. Clock in to open a new shift.`,
    };
  }

  if (order.shiftId && order.shiftId !== activeShift.id) {
    return {
      ok: false,
      reason: 'different_shift',
      message: `Order #${order.orderNumber} belongs to shift ${order.shiftId} and cannot be moved to ${activeShift.id}. Start a Next Order.`,
    };
  }

  if (
    order.registerNumber &&
    normalizeRegisterNumber(order.registerNumber) !==
      normalizeRegisterNumber(activeShift.registerNumber)
  ) {
    return {
      ok: false,
      reason: 'different_register',
      message: `Order #${order.orderNumber} belongs to Register #${order.registerNumber}, not active Register #${activeShift.registerNumber}.`,
    };
  }

  if (
    order.branchId &&
    activeShift.branchId &&
    normalizeBranchId(order.branchId) !== normalizeBranchId(activeShift.branchId)
  ) {
    return {
      ok: false,
      reason: 'different_branch',
      message: `Order #${order.orderNumber} belongs to branch ${order.branchId}, not ${activeShift.branchId}.`,
    };
  }

  return { ok: true };
}

/**
 * Filters orders strictly to the target shift, register, and branch.
 * Historical orders without a matching shiftId are excluded.
 */
export function filterOrdersForShift(
  orders: Order[],
  scope: ShiftScope,
  eodReportIdForShift?: string
): Order[] {
  const targetRegister = normalizeRegisterNumber(scope.registerNumber);
  const targetBranch = normalizeBranchId(scope.branchId);

  return orders.filter((order) => {
    if (!order.shiftId || order.shiftId !== scope.shiftId) {
      return false;
    }
    if (normalizeRegisterNumber(order.registerNumber) !== targetRegister) {
      return false;
    }
    if (order.branchId && normalizeBranchId(order.branchId) !== targetBranch) {
      return false;
    }
    if (
      order.eodReportId &&
      (!eodReportIdForShift || order.eodReportId !== eodReportIdForShift)
    ) {
      return false;
    }
    return true;
  });
}

function addToPaymentChannel(
  channels: {
    cashSales: number;
    cardTotal: number;
    netsTotal: number;
    qrTotal: number;
    chequeTotal: number;
    kioskTotal: number;
    giftCardTotal: number;
  },
  paymentType: PaymentType,
  amount: number,
  precision: number
): void {
  switch (paymentType) {
    case 'Cash':
      channels.cashSales = addMoney(channels.cashSales, amount, precision);
      break;
    case 'Card':
      channels.cardTotal = addMoney(channels.cardTotal, amount, precision);
      break;
    case 'Nets':
      channels.netsTotal = addMoney(channels.netsTotal, amount, precision);
      break;
    case 'QR':
      channels.qrTotal = addMoney(channels.qrTotal, amount, precision);
      break;
    case 'Cheque':
      channels.chequeTotal = addMoney(channels.chequeTotal, amount, precision);
      break;
    case 'Kiosk':
      channels.kioskTotal = addMoney(channels.kioskTotal, amount, precision);
      break;
    case 'Gift Card':
      channels.giftCardTotal = addMoney(channels.giftCardTotal, amount, precision);
      break;
  }
}

/**
 * Aggregates sales, payment channels, refunds, voids, cancellations, and open orders
 * strictly for the selected shift, register, and branch.
 */
export function computeShiftEodMetrics(
  orders: Order[],
  scope: ShiftScope,
  defaultTaxPercent: number,
  precision = 2,
  eodReportIdForShift?: string
): ShiftEodMetrics {
  const safePrecision = clampPrecision(precision);
  const scopedOrders = filterOrdersForShift(orders, scope, eodReportIdForShift);

  let completedOrdersCount = 0;
  let refundedOrdersCount = 0;
  let voidedOrdersCount = 0;
  let cancelledOrdersCount = 0;
  let unpaidOrdersCount = 0;
  let partialOrdersCount = 0;
  const openOrderNumbers: number[] = [];

  let voidedTotal = 0;
  let subtotal = 0;
  let tax = 0;
  let discounts = 0;
  let refundedTotal = 0;

  const grossChannels = {
    cashSales: 0,
    cardTotal: 0,
    netsTotal: 0,
    qrTotal: 0,
    chequeTotal: 0,
    kioskTotal: 0,
    giftCardTotal: 0,
  };

  let cashRefunds = 0;
  let cardRefunds = 0;
  let onlineRefunds = 0;

  const recordRefundByPaymentType = (paymentType: PaymentType, amount: number) => {
    if (paymentType === 'Cash') {
      cashRefunds = addMoney(cashRefunds, amount, safePrecision);
    } else if (paymentType === 'Card') {
      cardRefunds = addMoney(cardRefunds, amount, safePrecision);
    } else {
      onlineRefunds = addMoney(onlineRefunds, amount, safePrecision);
    }
  };

  for (const order of scopedOrders) {
    const totals = calculateOrderFinancials({
      items: order.items,
      paidInput: order.paidInput,
      taxRatePercent: order.taxRatePercent ?? defaultTaxPercent,
      discountPercent: order.discountPercent ?? 0,
      serviceChargePercent: order.serviceChargePercent ?? 0,
      precision: safePrecision,
    });

    if (order.status === 'voided') {
      voidedOrdersCount += 1;
      voidedTotal = addMoney(voidedTotal, totals.total, safePrecision);
      continue;
    }

    if (order.status === 'cancelled') {
      cancelledOrdersCount += 1;
      continue;
    }

    if (order.status === 'open') {
      const pStatus = derivePaymentStatus(order, totals);
      if (pStatus === 'partial') {
        partialOrdersCount += 1;
      } else {
        unpaidOrdersCount += 1;
      }
      if (order.items.length > 0) {
        openOrderNumbers.push(order.orderNumber);
      }
      continue;
    }

    if (order.items.length === 0) {
      continue;
    }

    if (order.status === 'completed') {
      completedOrdersCount += 1;
      subtotal = addMoney(subtotal, totals.subtotal, safePrecision);
      tax = addMoney(tax, totals.tax, safePrecision);
      discounts = addMoney(discounts, totals.discountAmount, safePrecision);
      addToPaymentChannel(grossChannels, order.paymentType, totals.total, safePrecision);
      continue;
    }

    if (order.status === 'refunded') {
      refundedOrdersCount += 1;
      const refundAmt = roundMoney(order.refundedAmount ?? totals.total, safePrecision);
      // An order completed and refunded within the same shift added its payment before refunding it.
      addToPaymentChannel(grossChannels, order.paymentType, totals.total, safePrecision);
      refundedTotal = addMoney(refundedTotal, refundAmt, safePrecision);
      recordRefundByPaymentType(order.paymentType, refundAmt);
    }
  }

  // Account for refunds processed during this shift against orders originally completed in a prior shift
  const targetRegister = normalizeRegisterNumber(scope.registerNumber);
  const targetBranch = normalizeBranchId(scope.branchId);
  for (const order of orders) {
    if (order.shiftId === scope.shiftId || order.status !== 'refunded') continue;
    const refundedInThisShift = Boolean(
      order.auditLog?.some(
        (entry) =>
          entry.action === 'refunded' &&
          entry.shiftId === scope.shiftId &&
          (!entry.registerNumber ||
            normalizeRegisterNumber(entry.registerNumber) === targetRegister) &&
          (!entry.branchId || normalizeBranchId(entry.branchId) === targetBranch)
      )
    );
    if (!refundedInThisShift) continue;

    const totals = calculateOrderFinancials({
      items: order.items,
      paidInput: order.paidInput,
      taxRatePercent: order.taxRatePercent ?? defaultTaxPercent,
      discountPercent: order.discountPercent ?? 0,
      serviceChargePercent: order.serviceChargePercent ?? 0,
      precision: safePrecision,
    });
    const refundAmt = roundMoney(order.refundedAmount ?? totals.total, safePrecision);
    refundedOrdersCount += 1;
    refundedTotal = addMoney(refundedTotal, refundAmt, safePrecision);
    recordRefundByPaymentType(order.paymentType, refundAmt);
  }

  const onlineTotal = addMoney(
    grossChannels.netsTotal,
    addMoney(
      grossChannels.qrTotal,
      addMoney(
        grossChannels.chequeTotal,
        addMoney(grossChannels.kioskTotal, grossChannels.giftCardTotal, safePrecision),
        safePrecision
      ),
      safePrecision
    ),
    safePrecision
  );

  const grossRevenue = addMoney(
    grossChannels.cashSales,
    addMoney(grossChannels.cardTotal, onlineTotal, safePrecision),
    safePrecision
  );

  const netCashSales = subtractMoney(grossChannels.cashSales, cashRefunds, safePrecision);
  const netCardTotal = subtractMoney(grossChannels.cardTotal, cardRefunds, safePrecision);
  const netOnlineTotal = subtractMoney(onlineTotal, onlineRefunds, safePrecision);
  const totalRevenue = subtractMoney(grossRevenue, refundedTotal, safePrecision);

  return {
    completedOrdersCount,
    refundedOrdersCount,
    voidedOrdersCount,
    cancelledOrdersCount,
    unpaidOrdersCount,
    partialOrdersCount,
    openOrdersCount: unpaidOrdersCount + partialOrdersCount,
    openOrderNumbers,
    voidedTotal,
    subtotal,
    tax,
    discounts,
    grossRevenue,
    refundedTotal,
    totalRevenue,
    cashSales: grossChannels.cashSales,
    cashRefunds,
    netCashSales,
    cardTotal: grossChannels.cardTotal,
    cardRefunds,
    netCardTotal,
    onlineTotal,
    onlineRefunds,
    netOnlineTotal,
    netsTotal: grossChannels.netsTotal,
    qrTotal: grossChannels.qrTotal,
    chequeTotal: grossChannels.chequeTotal,
    kioskTotal: grossChannels.kioskTotal,
    giftCardTotal: grossChannels.giftCardTotal,
  };
}

/**
 * Computes decimal-safe drawer cash reconciliation:
 * expectedClosingCash = openingFloat + cashSales - cashRefunds + cashAdjustments
 */
export function calculateCashReconciliation(
  input: CashReconciliationInput
): CashReconciliationResult {
  const precision = clampPrecision(input.precision);
  const openingFloat = roundMoney(input.openingFloat, precision);
  const cashSales = roundMoney(input.cashSales, precision);
  const cashRefunds = roundMoney(input.cashRefunds, precision);
  const cashAdjustments = roundMoney(input.cashAdjustments, precision);
  const actualClosingCash = roundMoney(input.actualClosingCash, precision);

  const netCashSales = subtractMoney(cashSales, cashRefunds, precision);
  const expectedClosingCash = addMoney(
    openingFloat,
    addMoney(netCashSales, cashAdjustments, precision),
    precision
  );
  const netCashCollected = subtractMoney(actualClosingCash, openingFloat, precision);
  const cashVariance = subtractMoney(
    actualClosingCash,
    expectedClosingCash,
    precision
  );
  const varianceStatus: CashReconciliationResult['varianceStatus'] =
    cashVariance > 0 ? 'extra' : cashVariance < 0 ? 'short' : 'balanced';

  return {
    openingFloat,
    cashSales,
    cashRefunds,
    cashAdjustments,
    netCashSales,
    expectedClosingCash,
    actualClosingCash,
    netCashCollected,
    cashVariance,
    varianceStatus,
  };
}

/**
 * Validates EOD shift closure requirements without mutating state.
 */
export function validateEodClosure(
  input: EodClosureInput
): EodClosureValidationResult {
  const precision = clampPrecision(input.precision);
  const branchId = normalizeBranchId(input.branchId);
  const registerNumber = normalizeRegisterNumber(input.registerNumber);
  const scope: ShiftScope = {
    shiftId: input.activeShift?.id ?? '',
    registerNumber,
    branchId,
  };

  const metrics = computeShiftEodMetrics(
    input.orders,
    scope,
    input.defaultTaxPercent,
    precision
  );

  const cashFromDenoms = roundMoney(
    input.denominations.reduce((sum, d) => addMoney(sum, d.total, precision), 0),
    precision
  );
  const actualClosingCash =
    typeof input.cashCounted === 'number'
      ? roundMoney(input.cashCounted, precision)
      : cashFromDenoms;
  const cashAdjustments = input.cashAdjustments ?? 0;

  const reconciliation = calculateCashReconciliation({
    openingFloat: input.openingFloat,
    cashSales: metrics.cashSales,
    cashRefunds: metrics.cashRefunds,
    cashAdjustments: Number.isFinite(cashAdjustments) ? cashAdjustments : 0,
    actualClosingCash: Number.isFinite(actualClosingCash) ? actualClosingCash : 0,
    precision,
  });

  if (!input.activeShift) {
    return {
      ok: false,
      reason: 'no_active_shift',
      message: 'Clock in an employee before completing EOD check-out.',
      metrics,
      reconciliation,
    };
  }

  if (
    isShiftClosed(input.activeShift.id, input.eodReports, input.shiftLog) ||
    input.activeShift.status === 'closed'
  ) {
    return {
      ok: false,
      reason: 'duplicate_eod_closure',
      message: `Shift ${input.activeShift.id} is already closed. Duplicate EOD closure blocked.`,
      metrics,
      reconciliation,
    };
  }

  if (
    normalizeRegisterNumber(input.activeShift.registerNumber) !== registerNumber
  ) {
    return {
      ok: false,
      reason: 'register_mismatch',
      message: `Active shift is bound to Register #${input.activeShift.registerNumber}, not #${registerNumber}.`,
      metrics,
      reconciliation,
    };
  }

  if (normalizeBranchId(input.activeShift.branchId) !== branchId) {
    return {
      ok: false,
      reason: 'branch_mismatch',
      message: `Active shift belongs to branch ${input.activeShift.branchId}, not ${branchId}.`,
      metrics,
      reconciliation,
    };
  }

  if (!Number.isFinite(input.openingFloat) || input.openingFloat < 0) {
    return {
      ok: false,
      reason: 'invalid_opening_float',
      message: 'Opening cash float must be zero or positive.',
      metrics,
      reconciliation,
    };
  }

  if (!Number.isFinite(actualClosingCash) || actualClosingCash < 0) {
    return {
      ok: false,
      reason: 'invalid_cash_counted',
      message: 'Counted closing cash must be zero or positive.',
      metrics,
      reconciliation,
    };
  }

  if (!Number.isFinite(cashAdjustments)) {
    return {
      ok: false,
      reason: 'invalid_cash_adjustment',
      message: 'Cash adjustment must be a valid finite amount.',
      metrics,
      reconciliation,
    };
  }

  if (!input.allowOpenOrders && metrics.openOrderNumbers.length > 0) {
    return {
      ok: false,
      reason: 'open_orders_pending',
      message: `Complete or void open shift order(s) (${metrics.openOrderNumbers
        .map((n) => `#${n}`)
        .join(', ')}) before closing EOD.`,
      metrics,
      reconciliation,
    };
  }

  if (
    reconciliation.cashVariance !== 0 &&
    (!input.notes || input.notes.trim() === '')
  ) {
    return {
      ok: false,
      reason: 'variance_note_required',
      message: 'Cash variance detected. Enter a closing/variance note before confirming EOD.',
      metrics,
      reconciliation,
    };
  }

  return {
    ok: true,
    metrics,
    reconciliation,
  };
}

/**
 * Finalizes an active shift into an immutable EodReport and closed CompletedShift,
 * stamping scoped finalized orders with `eodReportId` to prevent re-aggregation.
 */
export function closeShiftEod(input: EodClosureInput): EodClosureResult {
  const validation = validateEodClosure(input);
  if (!validation.ok || !input.activeShift) {
    return {
      ok: false,
      reason: validation.reason,
      message: validation.message,
      metrics: validation.metrics,
      reconciliation: validation.reconciliation,
    };
  }

  const precision = clampPrecision(input.precision);
  const checkOutAt = input.checkOutAt ?? Date.now();
  const shift = input.activeShift;
  const branchId = normalizeBranchId(input.branchId || shift.branchId);
  const registerNumber = normalizeRegisterNumber(
    input.registerNumber || shift.registerNumber
  );
  const durationMs = Math.max(0, checkOutAt - shift.clockInAt);
  const reportId = `eod-${shift.id}-${checkOutAt}`;

  const { metrics, reconciliation } = validation;

  const totalCollected = addMoney(
    reconciliation.netCashCollected,
    addMoney(metrics.netCardTotal, metrics.netOnlineTotal, precision),
    precision
  );

  const report: EodReport = {
    id: reportId,
    branchId,
    shiftId: shift.id,
    employeeId: shift.employeeId,
    role: shift.role,
    registerNumber,
    currencyCode: input.currencyCode ?? 'INR',
    checkInAt: shift.clockInAt,
    checkOutAt,
    durationMs,
    completedOrdersCount: metrics.completedOrdersCount,
    refundedOrdersCount: metrics.refundedOrdersCount,
    voidedOrdersCount: metrics.voidedOrdersCount,
    cancelledOrdersCount: metrics.cancelledOrdersCount,
    openOrdersCount: metrics.openOrdersCount,
    subtotal: metrics.subtotal,
    tax: metrics.tax,
    discounts: metrics.discounts,
    grossRevenue: metrics.grossRevenue,
    refundedTotal: metrics.refundedTotal,
    totalRevenue: metrics.totalRevenue,
    openingFloat: reconciliation.openingFloat,
    cashSales: reconciliation.cashSales,
    cashRefunds: reconciliation.cashRefunds,
    cashAdjustments: reconciliation.cashAdjustments,
    netCashSales: reconciliation.netCashSales,
    cashExpected: reconciliation.expectedClosingCash,
    cashCounted: reconciliation.actualClosingCash,
    cashVariance: reconciliation.cashVariance,
    varianceStatus: reconciliation.varianceStatus,
    denominations: input.denominations.filter((d) => d.count > 0),
    cardTotal: metrics.netCardTotal,
    cardRefunds: metrics.cardRefunds,
    giftCardTotal: metrics.giftCardTotal,
    onlineTotal: metrics.netOnlineTotal,
    onlineRefunds: metrics.onlineRefunds,
    netsTotal: metrics.netsTotal,
    qrTotal: metrics.qrTotal,
    chequeTotal: metrics.chequeTotal,
    kioskTotal: metrics.kioskTotal,
    totalCollected,
    cardEodAutoClosed: true,
    onlineEodAutoClosed: true,
    lockedAt: checkOutAt,
    notes: (input.notes ?? '').trim(),
  };

  const closedShift: CompletedShift = {
    id: shift.id,
    branchId,
    registerNumber,
    employeeId: shift.employeeId,
    role: shift.role,
    clockInAt: shift.clockInAt,
    clockOutAt: checkOutAt,
    durationMs,
    openingFloat: reconciliation.openingFloat,
    status: 'closed',
    eodClosed: true,
    eodReportId: reportId,
  };

  const scopedOrderNumbers = new Set(
    filterOrdersForShift(input.orders, {
      shiftId: shift.id,
      registerNumber,
      branchId,
    }).map((o) => o.orderNumber)
  );

  const stampedOrders = input.orders.map((order) =>
    scopedOrderNumbers.has(order.orderNumber) && order.status !== 'open'
      ? { ...order, eodReportId: reportId }
      : order
  );

  return {
    ok: true,
    report,
    closedShift,
    stampedOrders,
    metrics,
    reconciliation,
  };
}
