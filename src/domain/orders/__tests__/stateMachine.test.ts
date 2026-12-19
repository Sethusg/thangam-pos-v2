import { describe, expect, it } from 'vitest';
import { Order } from '../../../types/pos';
import { calculateOrderTotals } from '../../../data/menuData';
import {
  buildPaymentIdempotencyKey,
  completeOrderWithPayment,
  createOrderAuditEntry,
  derivePaymentStatus,
  isOrderLocked,
  recordReceiptPrint,
  refundCompletedOrder,
  validateOrderPayment,
  voidOrCancelOrder,
} from '../stateMachine';

function makeSampleOrder(overrides: Partial<Order> = {}): Order {
  return {
    orderNumber: 101,
    registerNumber: '42524',
    branchId: 'BR-01',
    location: 'Dining In',
    paymentType: 'Cash',
    items: [
      {
        id: 'line-1',
        menuItemId: 'cappuccino',
        category: 'coffee',
        name: 'Cappuccino',
        size: 'Medium',
        unitPrice: 100,
        addIns: [],
      },
    ],
    paidInput: '',
    taxRatePercent: 8.5,
    discountPercent: 0,
    currencyCode: 'INR',
    createdAt: '12/19/2026 08:10:00',
    status: 'open',
    ...overrides,
  };
}

describe('orders/stateMachine — Stage 4 Payment & Order Lifecycle', () => {
  it('prevents unpaid and empty orders from completing', () => {
    const unpaidOrder = makeSampleOrder({ paidInput: '' });
    const unpaidTotals = calculateOrderTotals(unpaidOrder.items, unpaidOrder.paidInput, 8.5, 0, 0, 2);

    const validation = validateOrderPayment(unpaidOrder, unpaidTotals);
    expect(validation.ok).toBe(false);
    expect(validation.reason).toBe('insufficient_payment');
    expect(validation.paymentStatus).toBe('unpaid');
    expect(validation.balanceDue).toBe(108.5);

    const transition = completeOrderWithPayment(unpaidOrder, unpaidTotals, {
      employeeId: 'EMP-104',
      nowMs: 1700000000000,
      timestamp: '12/19/2026 08:10:05',
    });
    expect(transition.ok).toBe(false);
    expect(transition.reason).toBe('insufficient_payment');
    expect(transition.order.status).toBe('open');
    expect(isOrderLocked(transition.order)).toBe(false);

    const emptyOrder = makeSampleOrder({ items: [], paidInput: '100' });
    const emptyTotals = calculateOrderTotals(emptyOrder.items, emptyOrder.paidInput, 8.5, 0, 0, 2);
    const emptyResult = completeOrderWithPayment(emptyOrder, emptyTotals);
    expect(emptyResult.ok).toBe(false);
    expect(emptyResult.reason).toBe('empty_order');
  });

  it('tracks partial payments and blocks completion until full balance is paid', () => {
    const partialOrder = makeSampleOrder({ paidInput: '50.00' });
    const partialTotals = calculateOrderTotals(partialOrder.items, partialOrder.paidInput, 8.5, 0, 0, 2);

    expect(derivePaymentStatus(partialOrder, partialTotals)).toBe('partial');

    const validation = validateOrderPayment(partialOrder, partialTotals);
    expect(validation.ok).toBe(false);
    expect(validation.reason).toBe('insufficient_payment');
    expect(validation.paymentStatus).toBe('partial');
    expect(validation.balanceDue).toBe(58.5);

    const failComplete = completeOrderWithPayment(partialOrder, partialTotals);
    expect(failComplete.ok).toBe(false);
    expect(failComplete.order.status).toBe('open');
  });

  it('completes fully paid orders, records PaymentTransaction, locks order, and writes audit entries', () => {
    const order = makeSampleOrder({ paidInput: '120.00' });
    const totals = calculateOrderTotals(order.items, order.paidInput, 8.5, 0, 0, 2);

    const result = completeOrderWithPayment(order, totals, {
      employeeId: 'EMP-104',
      employeeRole: 'staff',
      shiftId: 'shift-1',
      branchId: 'BR-01',
      registerNumber: '42524',
      currencyCode: 'INR',
      nowMs: 1700000001000,
      timestamp: '12/19/2026 08:11:00',
    });

    expect(result.ok).toBe(true);
    expect(result.order.status).toBe('completed');
    expect(result.order.paymentStatus).toBe('paid');
    expect(result.order.lockedAt).toBe(1700000001000);
    expect(result.order.completedAt).toBe(1700000001000);
    expect(isOrderLocked(result.order)).toBe(true);

    expect(result.order.paymentTransactions).toHaveLength(1);
    const tx = result.order.paymentTransactions![0];
    expect(tx.amount).toBe(108.5);
    expect(tx.tendered).toBe(120);
    expect(tx.change).toBe(11.5);
    expect(tx.status).toBe('captured');
    expect(tx.idempotencyKey).toBe(buildPaymentIdempotencyKey(order, totals));

    expect(result.auditEntries.map((e) => e.action)).toEqual([
      'payment_recorded',
      'completed',
    ]);
    expect(result.auditEntries[0].actorEmployeeId).toBe('EMP-104');
    expect(result.auditEntries[0].orderNumber).toBe(101);
    expect(result.auditEntries[0].timestamp).toBe('12/19/2026 08:11:00');
  });

  it('allows completing 100% discounted orders (₹0.00 grand total)', () => {
    const freeOrder = makeSampleOrder({ discountPercent: 100, paidInput: '' });
    const freeTotals = calculateOrderTotals(freeOrder.items, freeOrder.paidInput, 8.5, 100, 0, 2);

    expect(freeTotals.total).toBe(0);
    const result = completeOrderWithPayment(freeOrder, freeTotals, {
      employeeId: 'MGR-01',
      nowMs: 1700000002000,
      timestamp: '12/19/2026 08:12:00',
    });
    expect(result.ok).toBe(true);
    expect(result.order.status).toBe('completed');
    expect(result.order.paymentStatus).toBe('paid');
  });

  it('prevents duplicate payment processing on completed or already-paid orders and logs audit entry', () => {
    const openOrder = makeSampleOrder({ paidInput: '108.50' });
    const totals = calculateOrderTotals(openOrder.items, openOrder.paidInput, 8.5, 0, 0, 2);
    const first = completeOrderWithPayment(openOrder, totals, {
      employeeId: 'EMP-104',
      nowMs: 1700000003000,
      timestamp: '12/19/2026 08:13:00',
    });
    expect(first.ok).toBe(true);

    // Second payment attempt on the completed order must be blocked and logged
    const second = completeOrderWithPayment(first.order, totals, {
      employeeId: 'EMP-104',
      nowMs: 1700000004000,
      timestamp: '12/19/2026 08:14:00',
    });
    expect(second.ok).toBe(false);
    expect(second.reason).toBe('duplicate_payment');
    expect(second.order.paymentTransactions).toHaveLength(1);
    expect(second.auditEntries).toHaveLength(1);
    expect(second.auditEntries[0].action).toBe('duplicate_payment_blocked');
    expect(second.auditEntries[0].orderNumber).toBe(101);

    // Entering tender on keypad (without prior payment capture) must allow completion
    const tenderedOrder = makeSampleOrder({ paidInput: '108.50' });
    const tenderedTotals = calculateOrderTotals(tenderedOrder.items, tenderedOrder.paidInput, 8.5, 0, 0, 2);
    expect(derivePaymentStatus(tenderedOrder, tenderedTotals)).toBe('paid');
    expect(validateOrderPayment(tenderedOrder, tenderedTotals).ok).toBe(true);

    // Duplicate idempotencyKey even if order were still marked open
    const idempKey = buildPaymentIdempotencyKey(openOrder, totals);
    const staleOpenWithTx = makeSampleOrder({
      paidInput: '108.50',
      paymentTransactions: [
        {
          id: 'pay-existing',
          idempotencyKey: idempKey,
          orderNumber: 101,
          paymentType: 'Cash',
          amount: 108.5,
          tendered: 108.5,
          change: 0,
          processedAt: 1700000003000,
          status: 'captured',
        },
      ],
    });
    const dupCheck = validateOrderPayment(staleOpenWithTx, totals);
    expect(dupCheck.ok).toBe(false);
    expect(dupCheck.reason).toBe('duplicate_payment');
  });

  it('guarantees receipt printing NEVER changes order status or paymentStatus', () => {
    const unpaidOrder = makeSampleOrder({ paidInput: '' });
    const unpaidPrint = recordReceiptPrint(unpaidOrder, {
      employeeId: 'EMP-104',
      nowMs: 1700000005000,
      timestamp: '12/19/2026 08:15:00',
    });
    expect(unpaidPrint.ok).toBe(true);
    expect(unpaidPrint.order.status).toBe('open');
    expect(unpaidPrint.order.paymentStatus).toBeUndefined();
    expect(unpaidPrint.order.printedAt).toBe('12/19/2026 08:15:00');
    expect(unpaidPrint.auditEntries[0].action).toBe('printed');

    const partialOrder = makeSampleOrder({
      paidInput: '40.00',
      paymentStatus: 'partial',
    });
    const partialPrint = recordReceiptPrint(partialOrder, {
      employeeId: 'EMP-104',
      nowMs: 1700000006000,
      timestamp: '12/19/2026 08:16:00',
    });
    expect(partialPrint.order.status).toBe('open');
    expect(partialPrint.order.paymentStatus).toBe('partial');

    const completedOrder = makeSampleOrder({
      status: 'completed',
      paymentStatus: 'paid',
      paidInput: '108.50',
    });
    const completedPrint = recordReceiptPrint(completedOrder, {
      employeeId: 'EMP-104',
      nowMs: 1700000007000,
      timestamp: '12/19/2026 08:17:00',
    });
    expect(completedPrint.order.status).toBe('completed');
    expect(completedPrint.order.paymentStatus).toBe('paid');
  });

  it('soft-voids and cancels open orders with audit trail and protects completed orders from voiding', () => {
    const openWithItems = makeSampleOrder();
    const voided = voidOrCancelOrder(openWithItems, {
      reason: 'Customer left queue',
      context: {
        employeeId: 'EMP-104',
        employeeRole: 'staff',
        nowMs: 1700000008000,
        timestamp: '12/19/2026 08:18:00',
      },
    });
    expect(voided.ok).toBe(true);
    expect(voided.order.status).toBe('voided');
    expect(voided.order.voidReason).toBe('Customer left queue');
    expect(voided.order.voidedBy).toBe('EMP-104');
    expect(isOrderLocked(voided.order)).toBe(true);
    expect(voided.auditEntries[0].action).toBe('voided');
    expect(voided.auditEntries[0].reason).toBe('Customer left queue');

    // Empty open order becomes 'cancelled'
    const emptyOpen = makeSampleOrder({ items: [] });
    const cancelled = voidOrCancelOrder(emptyOpen, {
      context: { employeeId: 'EMP-104', nowMs: 1700000008500 },
    });
    expect(cancelled.ok).toBe(true);
    expect(cancelled.order.status).toBe('cancelled');
    expect(cancelled.auditEntries[0].action).toBe('cancelled');

    // Completed order cannot be voided
    const completed = makeSampleOrder({ status: 'completed', paymentStatus: 'paid' });
    const invalidVoid = voidOrCancelOrder(completed);
    expect(invalidVoid.ok).toBe(false);
    expect(invalidVoid.reason).toBe('order_locked');
  });

  it('refunds completed orders only with a valid reason, updates payment transactions, and blocks invalid refunds', () => {
    const openOrder = makeSampleOrder({ paidInput: '108.50' });
    const totals = calculateOrderTotals(openOrder.items, openOrder.paidInput, 8.5, 0, 0, 2);

    // Cannot refund an open order
    const openRefund = refundCompletedOrder(openOrder, totals, { reason: 'Wrong drink' });
    expect(openRefund.ok).toBe(false);
    expect(openRefund.reason).toBe('not_completed');

    // Complete first
    const completed = completeOrderWithPayment(openOrder, totals, {
      employeeId: 'EMP-104',
      nowMs: 1700000009000,
      timestamp: '12/19/2026 08:19:00',
    }).order;

    // Missing reason rejected
    const missingReason = refundCompletedOrder(completed, totals, { reason: '   ' });
    expect(missingReason.ok).toBe(false);
    expect(missingReason.reason).toBe('missing_reason');

    // Valid refund
    const refunded = refundCompletedOrder(completed, totals, {
      reason: 'Spilled beverage at pickup',
      context: {
        employeeId: 'MGR-01',
        employeeRole: 'manager',
        nowMs: 1700000010000,
        timestamp: '12/19/2026 08:20:00',
      },
    });
    expect(refunded.ok).toBe(true);
    expect(refunded.order.status).toBe('refunded');
    expect(refunded.order.paymentStatus).toBe('refunded');
    expect(refunded.order.refundReason).toBe('Spilled beverage at pickup');
    expect(refunded.order.refundedBy).toBe('MGR-01');
    expect(refunded.order.refundedAmount).toBe(108.5);
    expect(refunded.order.paymentTransactions?.[0].status).toBe('refunded');
    expect(refunded.auditEntries[0].action).toBe('refunded');
    expect(refunded.auditEntries[0].amountDelta).toBe(-108.5);
    expect(refunded.auditEntries[0].reason).toBe('Spilled beverage at pickup');

    // Cannot refund twice
    const doubleRefund = refundCompletedOrder(refunded.order, totals, {
      reason: 'Duplicate refund try',
    });
    expect(doubleRefund.ok).toBe(false);
    expect(doubleRefund.reason).toBe('already_refunded');
  });

  it('creates structured adjustment audit entries with full context', () => {
    const entry = createOrderAuditEntry({
      orderNumber: 101,
      action: 'discount_adjusted',
      context: {
        employeeId: 'MGR-01',
        employeeRole: 'manager',
        branchId: 'BR-01',
        registerNumber: '42524',
        nowMs: 1700000011000,
        timestamp: '12/19/2026 08:21:00',
      },
      reason: 'VIP loyalty discount',
      details: 'Discount adjusted from 0% to 10%',
    });

    expect(entry.orderNumber).toBe(101);
    expect(entry.action).toBe('discount_adjusted');
    expect(entry.actorEmployeeId).toBe('MGR-01');
    expect(entry.branchId).toBe('BR-01');
    expect(entry.registerNumber).toBe('42524');
    expect(entry.timestamp).toBe('12/19/2026 08:21:00');
    expect(entry.reason).toBe('VIP loyalty discount');
    expect(entry.details).toContain('0% to 10%');
  });
});
