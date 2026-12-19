import {
  Order,
  OrderAuditAction,
  OrderAuditEntry,
  OrderTotals,
  PaymentStatus,
  PaymentTransaction,
} from '../../types/pos';
import { clampPrecision, toMinorUnits } from '../finance';
import {
  OrderActorContext,
  OrderTransitionResult,
  PaymentValidationResult,
} from './types';

function uid(prefix: string, nowMs: number): string {
  return `${prefix}-${nowMs}-${Math.random().toString(36).slice(2, 7)}`;
}

function formatFallbackStamp(nowMs: number): string {
  const d = new Date(nowMs);
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const year = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${month}/${day}/${year} ${hh}:${mm}:${ss}`;
}

/**
 * Returns true if the order is in a terminal/locked state and must not be mutated.
 */
export function isOrderLocked(order: Pick<Order, 'status'>): boolean {
  return order.status !== 'open';
}

/**
 * Derives current payment status from order status, payment transactions, and totals.
 */
export function derivePaymentStatus(
  order: Pick<Order, 'status' | 'paymentStatus' | 'items' | 'paymentTransactions'>,
  totals: Pick<OrderTotals, 'total' | 'paid' | 'balanceDue' | 'precision'>
): PaymentStatus {
  if (order.status === 'refunded' || order.paymentStatus === 'refunded') {
    return 'refunded';
  }
  if (order.status === 'completed') {
    return 'paid';
  }
  const hasCapturedTx = Boolean(
    order.paymentTransactions?.some((tx) => tx.status === 'captured')
  );
  if (hasCapturedTx || order.paymentStatus === 'paid') {
    return 'paid';
  }
  if (order.items.length === 0) {
    return 'unpaid';
  }

  const precision = clampPrecision(totals.precision);
  const paidMinor = toMinorUnits(totals.paid, precision);
  const totalMinor = toMinorUnits(totals.total, precision);

  if (paidMinor <= 0) {
    return 'unpaid';
  }
  if (paidMinor < totalMinor) {
    return 'partial';
  }
  return 'paid';
}

/**
 * Builds a deterministic idempotency key for a payment capture attempt on an order.
 */
export function buildPaymentIdempotencyKey(
  order: Pick<Order, 'orderNumber' | 'paymentType' | 'items'>,
  totals: Pick<OrderTotals, 'total' | 'paid' | 'precision'>
): string {
  const precision = clampPrecision(totals.precision);
  const totalMinor = toMinorUnits(totals.total, precision);
  const paidMinor = toMinorUnits(totals.paid, precision);
  const itemSig = order.items
    .map(
      (l) =>
        `${l.menuItemId}:${l.size ?? '-'}:${l.quantity ?? 1}:${l.addIns
          .map((a) => `${a.addInId}:${a.modifier}`)
          .join(',')}`
    )
    .join('|');
  return `ord-${order.orderNumber}:${order.paymentType}:${totalMinor}:${paidMinor}:${itemSig}`;
}

export function createOrderAuditEntry(params: {
  orderNumber: number;
  action: OrderAuditAction;
  context?: OrderActorContext;
  previousStatus?: Order['status'];
  nextStatus?: Order['status'];
  amountDelta?: number;
  reason?: string;
  details?: string;
}): OrderAuditEntry {
  const nowMs = params.context?.nowMs ?? Date.now();
  return {
    id: uid('aud', nowMs),
    orderNumber: params.orderNumber,
    action: params.action,
    timestamp: params.context?.timestamp ?? formatFallbackStamp(nowMs),
    timestampMs: nowMs,
    actorEmployeeId: params.context?.employeeId,
    actorRole: params.context?.employeeRole,
    branchId: params.context?.branchId,
    registerNumber: params.context?.registerNumber,
    shiftId: params.context?.shiftId,
    previousStatus: params.previousStatus,
    nextStatus: params.nextStatus,
    amountDelta: params.amountDelta,
    reason: params.reason,
    details: params.details,
  };
}

/**
 * Validates whether an order is eligible for payment capture and completion.
 * Prevents unpaid completion, locked-order mutation, and duplicate payment processing.
 */
export function validateOrderPayment(
  order: Order,
  totals: OrderTotals
): PaymentValidationResult {
  const precision = clampPrecision(totals.precision);
  const totalMinor = toMinorUnits(totals.total, precision);
  const paidMinor = toMinorUnits(totals.paid, precision);
  const balanceDue = Math.max(0, totals.balanceDue ?? totals.total - totals.paid);
  const paymentStatus = derivePaymentStatus(order, totals);

  if (isOrderLocked(order)) {
    const isAlreadyPaid = order.status === 'completed' || paymentStatus === 'paid';
    return {
      ok: false,
      reason: isAlreadyPaid ? 'duplicate_payment' : 'order_locked',
      balanceDue,
      paymentStatus,
    };
  }

  if (order.items.length === 0) {
    return {
      ok: false,
      reason: 'empty_order',
      balanceDue,
      paymentStatus,
    };
  }

  const idempotencyKey = buildPaymentIdempotencyKey(order, totals);
  const hasCapturedTx = Boolean(
    order.paymentTransactions?.some((tx) => tx.status === 'captured')
  );
  if (hasCapturedTx || order.paymentStatus === 'paid') {
    return {
      ok: false,
      reason: 'duplicate_payment',
      idempotencyKey,
      balanceDue,
      paymentStatus: 'paid',
    };
  }

  // Must pay full total (Note: 100% discounted order has totalMinor === 0 and is allowed)
  if (paidMinor < totalMinor) {
    return {
      ok: false,
      reason: 'insufficient_payment',
      idempotencyKey,
      balanceDue,
      paymentStatus: paidMinor > 0 ? 'partial' : 'unpaid',
    };
  }

  return {
    ok: true,
    idempotencyKey,
    balanceDue: 0,
    paymentStatus: 'paid',
  };
}

/**
 * Transitions an open order with valid full payment to `completed` + `paid`,
 * recording an idempotent PaymentTransaction and audit entries.
 */
export function completeOrderWithPayment(
  order: Order,
  totals: OrderTotals,
  context: OrderActorContext = {}
): OrderTransitionResult {
  const nowMs = context.nowMs ?? Date.now();
  const timestamp = context.timestamp ?? formatFallbackStamp(nowMs);
  const actorCtx: OrderActorContext = { ...context, nowMs, timestamp };

  const validation = validateOrderPayment(order, totals);
  if (!validation.ok) {
    if (validation.reason === 'duplicate_payment') {
      const blockedEntry = createOrderAuditEntry({
        orderNumber: order.orderNumber,
        action: 'duplicate_payment_blocked',
        context: actorCtx,
        previousStatus: order.status,
        nextStatus: order.status,
        amountDelta: totals.total,
        details: `Duplicate payment attempt blocked for Order #${order.orderNumber} (${order.paymentType})`,
      });
      const updatedOrder: Order = {
        ...order,
        auditLog: [...(order.auditLog ?? []), blockedEntry],
      };
      return {
        ok: false,
        reason: 'duplicate_payment',
        order: updatedOrder,
        auditEntries: [blockedEntry],
        balanceDue: validation.balanceDue,
      };
    }

    return {
      ok: false,
      reason: validation.reason,
      order,
      auditEntries: [],
      balanceDue: validation.balanceDue,
    };
  }

  const tx: PaymentTransaction = {
    id: uid('pay', nowMs),
    idempotencyKey: validation.idempotencyKey!,
    orderNumber: order.orderNumber,
    paymentType: order.paymentType,
    amount: totals.total,
    tendered: totals.paid,
    change: totals.change,
    currencyCode: context.currencyCode ?? order.currencyCode,
    processedAt: nowMs,
    processedBy: context.employeeId ?? order.employeeId,
    shiftId: context.shiftId ?? order.shiftId,
    branchId: context.branchId ?? order.branchId,
    registerNumber: context.registerNumber ?? order.registerNumber,
    status: 'captured',
  };

  const paymentEntry = createOrderAuditEntry({
    orderNumber: order.orderNumber,
    action: 'payment_recorded',
    context: actorCtx,
    previousStatus: order.status,
    nextStatus: 'completed',
    amountDelta: totals.total,
    details: `Captured ${order.paymentType} payment ${totals.total} (tendered ${totals.paid}, change ${totals.change})`,
  });

  const completedEntry = createOrderAuditEntry({
    orderNumber: order.orderNumber,
    action: 'completed',
    context: actorCtx,
    previousStatus: order.status,
    nextStatus: 'completed',
    amountDelta: totals.total,
    details: `Order #${order.orderNumber} completed and locked`,
  });

  const nextOrder: Order = {
    ...order,
    employeeId: context.employeeId ?? order.employeeId,
    employeeRole: context.employeeRole ?? order.employeeRole,
    shiftId: context.shiftId ?? order.shiftId,
    branchId: context.branchId ?? order.branchId,
    currencyCode: context.currencyCode ?? order.currencyCode,
    createdAt: order.createdAt || timestamp,
    completedAt: order.completedAt ?? nowMs,
    lockedAt: nowMs,
    status: 'completed',
    paymentStatus: 'paid',
    paymentTransactions: [...(order.paymentTransactions ?? []), tx],
    auditLog: [...(order.auditLog ?? []), paymentEntry, completedEntry],
  };

  return {
    ok: true,
    order: nextOrder,
    auditEntries: [paymentEntry, completedEntry],
    balanceDue: 0,
  };
}

/**
 * Records a receipt print timestamp and audit log entry.
 * NEVER changes order status or paymentStatus.
 */
export function recordReceiptPrint(
  order: Order,
  context: OrderActorContext = {}
): OrderTransitionResult {
  const nowMs = context.nowMs ?? Date.now();
  const timestamp = context.timestamp ?? formatFallbackStamp(nowMs);
  const printEntry = createOrderAuditEntry({
    orderNumber: order.orderNumber,
    action: 'printed',
    context: { ...context, nowMs, timestamp },
    previousStatus: order.status,
    nextStatus: order.status,
    details: `Receipt printed (status=${order.status}, payment=${order.paymentStatus ?? 'unpaid'})`,
  });

  return {
    ok: true,
    order: {
      ...order,
      printedAt: timestamp,
      auditLog: [...(order.auditLog ?? []), printEntry],
    },
    auditEntries: [printEntry],
  };
}

/**
 * Soft-transitions an open order to `voided` (or `cancelled`) and locks it with an audit trail.
 */
export function voidOrCancelOrder(
  order: Order,
  options: {
    reason?: string;
    asCancelled?: boolean;
    context?: OrderActorContext;
  } = {}
): OrderTransitionResult {
  if (isOrderLocked(order)) {
    return {
      ok: false,
      reason: 'order_locked',
      order,
      auditEntries: [],
    };
  }

  const nowMs = options.context?.nowMs ?? Date.now();
  const timestamp = options.context?.timestamp ?? formatFallbackStamp(nowMs);
  const nextStatus =
    options.asCancelled || order.items.length === 0 ? 'cancelled' : 'voided';
  const action: OrderAuditAction = nextStatus;
  const cleanedReason = options.reason?.trim() || 'Cashier voided open order';

  const entry = createOrderAuditEntry({
    orderNumber: order.orderNumber,
    action,
    context: { ...options.context, nowMs, timestamp },
    previousStatus: order.status,
    nextStatus,
    reason: cleanedReason,
    details: `Order #${order.orderNumber} ${nextStatus}: ${cleanedReason}`,
  });

  return {
    ok: true,
    order: {
      ...order,
      status: nextStatus,
      voidReason: cleanedReason,
      voidedAt: nowMs,
      voidedBy: options.context?.employeeId ?? order.employeeId,
      lockedAt: nowMs,
      auditLog: [...(order.auditLog ?? []), entry],
    },
    auditEntries: [entry],
  };
}

/**
 * Refunds a completed order with a mandatory reason and marks its payment transactions refunded.
 */
export function refundCompletedOrder(
  order: Order,
  totals: OrderTotals,
  options: {
    reason: string;
    context?: OrderActorContext;
  }
): OrderTransitionResult {
  if (order.status === 'refunded') {
    return { ok: false, reason: 'already_refunded', order, auditEntries: [] };
  }
  if (order.status !== 'completed') {
    return { ok: false, reason: 'not_completed', order, auditEntries: [] };
  }
  const cleanedReason = options.reason.trim();
  if (!cleanedReason) {
    return { ok: false, reason: 'missing_reason', order, auditEntries: [] };
  }

  const nowMs = options.context?.nowMs ?? Date.now();
  const timestamp = options.context?.timestamp ?? formatFallbackStamp(nowMs);
  const refundAmount = totals.total;

  const entry = createOrderAuditEntry({
    orderNumber: order.orderNumber,
    action: 'refunded',
    context: { ...options.context, nowMs, timestamp },
    previousStatus: order.status,
    nextStatus: 'refunded',
    amountDelta: -refundAmount,
    reason: cleanedReason,
    details: `Order #${order.orderNumber} refunded (${refundAmount}): ${cleanedReason}`,
  });

  const updatedTransactions = (order.paymentTransactions ?? []).map((tx) => ({
    ...tx,
    status: 'refunded' as const,
  }));

  return {
    ok: true,
    order: {
      ...order,
      status: 'refunded',
      paymentStatus: 'refunded',
      paymentTransactions: updatedTransactions,
      refundReason: cleanedReason,
      refundedAt: nowMs,
      refundedBy: options.context?.employeeId,
      refundedAmount: refundAmount,
      lockedAt: order.lockedAt ?? nowMs,
      auditLog: [...(order.auditLog ?? []), entry],
    },
    auditEntries: [entry],
  };
}
