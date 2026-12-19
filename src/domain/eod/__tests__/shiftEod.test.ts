import { describe, expect, it } from 'vitest';
import { calculateOrderFinancials } from '../../finance';
import { completeOrderWithPayment, refundCompletedOrder, voidOrCancelOrder } from '../../orders';
import { CompletedShift, EodReport, Order, PaymentType } from '../../../types/pos';
import {
  INR_DENOMINATIONS,
  buildGreedyInrDenominations,
  calculateCashReconciliation,
  calculateDenominationTotals,
  closeShiftEod,
  computeShiftEodMetrics,
  normalizeBranchId,
  startShiftRecord,
  validateEodClosure,
  validateShiftTransactionAccess,
} from '../index';

function makeOrder(params: {
  orderNumber: number;
  shiftId?: string;
  registerNumber?: string;
  branchId?: string;
  paymentType?: PaymentType;
  unitPrice?: number;
  paidInput?: string;
  taxRatePercent?: number;
  discountPercent?: number;
  status?: Order['status'];
}): Order {
  const orderNumber = params.orderNumber;
  const price = params.unitPrice ?? 100;
  const taxRate = params.taxRatePercent ?? 0;
  const discount = params.discountPercent ?? 0;
  const base: Order = {
    orderNumber,
    registerNumber: params.registerNumber ?? '42524',
    branchId: params.branchId ?? 'south-east-store',
    shiftId: params.shiftId,
    location: 'Take Away',
    paymentType: params.paymentType ?? 'Cash',
    paidInput: params.paidInput ?? String(price),
    taxRatePercent: taxRate,
    discountPercent: discount,
    employeeId: 'EMP-104',
    employeeRole: 'staff',
    createdAt: '12/19/2026 09:00:00',
    status: 'open',
    items: [
      {
        id: `line-${orderNumber}`,
        menuItemId: 'espresso',
        category: 'coffee',
        name: 'Espresso',
        size: 'Medium',
        unitPrice: price,
        addIns: [],
      },
    ],
  };

  if (params.status === 'voided') {
    const res = voidOrCancelOrder(base, {
      reason: 'Customer cancelled',
      context: { employeeId: 'EMP-104', shiftId: params.shiftId, nowMs: 1700000001000 },
    });
    return res.order;
  }

  if (params.status === 'cancelled') {
    const res = voidOrCancelOrder(base, {
      reason: 'Cleared draft',
      asCancelled: true,
      context: { employeeId: 'EMP-104', shiftId: params.shiftId, nowMs: 1700000002000 },
    });
    return res.order;
  }

  if (params.status === 'open') {
    return base;
  }

  const totals = calculateOrderFinancials({
    items: base.items,
    paidInput: base.paidInput,
    taxRatePercent: taxRate,
    discountPercent: discount,
  });

  const completed = completeOrderWithPayment(base, totals, {
    employeeId: 'EMP-104',
    shiftId: params.shiftId,
    branchId: base.branchId,
    registerNumber: base.registerNumber,
    nowMs: 1700000003000,
  });

  if (params.status === 'refunded') {
    const refunded = refundCompletedOrder(completed.order, totals, {
      reason: 'Drink remade',
      context: { employeeId: 'EMP-104', shiftId: params.shiftId, nowMs: 1700000004000 },
    });
    return refunded.order;
  }

  return completed.order;
}

describe('INR Cash Denominations', () => {
  it('supports exact INR denominations ₹500, ₹200, ₹100, ₹50, ₹20, ₹10, ₹5, ₹2, ₹1 with no USD', () => {
    const labels = INR_DENOMINATIONS.map((d) => d.label);
    expect(labels).toEqual(['₹500', '₹200', '₹100', '₹50', '₹20', '₹10', '₹5', '₹2', '₹1']);

    const counts = buildGreedyInrDenominations(888);
    expect(counts).toEqual({
      'inr-500': 1,
      'inr-200': 1,
      'inr-100': 1,
      'inr-50': 1,
      'inr-20': 1,
      'inr-10': 1,
      'inr-5': 1,
      'inr-2': 1,
      'inr-1': 1,
    });

    const calc = calculateDenominationTotals(counts);
    expect(calc.billsTotal).toBe(880);
    expect(calc.coinsTotal).toBe(8);
    expect(calc.totalCash).toBe(888);
  });
});

describe('Shift Scoping, Multi-Register, Multi-Branch, and Historical Isolation', () => {
  it('isolates sales to active shift on the same day, excluding historical and sibling shifts', () => {
    const shift1 = startShiftRecord({
      shiftId: 'shift-morning',
      employeeId: 'EMP-104',
      role: 'staff',
      branchId: 'South-East Store',
      registerNumber: '42524',
      openingFloat: 500,
      clockInAt: 1700000000000,
    });
    const shift2 = startShiftRecord({
      shiftId: 'shift-evening',
      employeeId: 'EMP-108',
      role: 'staff',
      branchId: 'South-East Store',
      registerNumber: '42524',
      openingFloat: 500,
      clockInAt: 1700020000000,
    });

    const orders: Order[] = [
      // Historical legacy seed order (no shiftId)
      makeOrder({ orderNumber: 4, unitPrice: 999, paymentType: 'Cash' }),
      // Morning shift order
      makeOrder({
        orderNumber: 101,
        shiftId: shift1.id,
        branchId: shift1.branchId,
        registerNumber: shift1.registerNumber,
        unitPrice: 250,
        paymentType: 'Cash',
      }),
      // Evening shift order (same day, same register, same branch)
      makeOrder({
        orderNumber: 102,
        shiftId: shift2.id,
        branchId: shift2.branchId,
        registerNumber: shift2.registerNumber,
        unitPrice: 400,
        paymentType: 'Cash',
      }),
    ];

    const morningMetrics = computeShiftEodMetrics(
      orders,
      { shiftId: shift1.id, registerNumber: shift1.registerNumber, branchId: shift1.branchId },
      8.5
    );
    expect(morningMetrics.completedOrdersCount).toBe(1);
    expect(morningMetrics.cashSales).toBe(250);
    expect(morningMetrics.totalRevenue).toBe(250);

    const eveningMetrics = computeShiftEodMetrics(
      orders,
      { shiftId: shift2.id, registerNumber: shift2.registerNumber, branchId: shift2.branchId },
      8.5
    );
    expect(eveningMetrics.completedOrdersCount).toBe(1);
    expect(eveningMetrics.cashSales).toBe(400);
    expect(eveningMetrics.totalRevenue).toBe(400);
  });

  it('isolates multiple registers and multiple branches cleanly', () => {
    const orders: Order[] = [
      makeOrder({
        orderNumber: 201,
        shiftId: 'shift-a',
        branchId: 'south-east-store',
        registerNumber: 'REG-01',
        unitPrice: 120,
        paymentType: 'Cash',
      }),
      makeOrder({
        orderNumber: 202,
        shiftId: 'shift-a',
        branchId: 'south-east-store',
        registerNumber: 'REG-02',
        unitPrice: 300,
        paymentType: 'Card',
      }),
      makeOrder({
        orderNumber: 203,
        shiftId: 'shift-a',
        branchId: normalizeBranchId('North-West Roastery'),
        registerNumber: 'REG-01',
        unitPrice: 500,
        paymentType: 'QR',
      }),
    ];

    const reg1Metrics = computeShiftEodMetrics(
      orders,
      { shiftId: 'shift-a', registerNumber: 'REG-01', branchId: 'south-east-store' },
      8.5
    );
    expect(reg1Metrics.completedOrdersCount).toBe(1);
    expect(reg1Metrics.cashSales).toBe(120);
    expect(reg1Metrics.cardTotal).toBe(0);
    expect(reg1Metrics.qrTotal).toBe(0);

    const northMetrics = computeShiftEodMetrics(
      orders,
      { shiftId: 'shift-a', registerNumber: 'REG-01', branchId: 'north-west-roastery' },
      8.5
    );
    expect(northMetrics.completedOrdersCount).toBe(1);
    expect(northMetrics.qrTotal).toBe(500);
  });
});

describe('Payment Channels, Refunds, Voids, Open Orders & Cash Reconciliation', () => {
  it('separates cash, card, and other channels while reflecting refunds, voids, cancelled, and open orders without double counting', () => {
    const shiftId = 'shift-mixed';
    const orders: Order[] = [
      makeOrder({ orderNumber: 1, shiftId, paymentType: 'Cash', unitPrice: 200 }),
      makeOrder({ orderNumber: 2, shiftId, paymentType: 'Card', unitPrice: 350 }),
      makeOrder({ orderNumber: 3, shiftId, paymentType: 'QR', unitPrice: 150 }),
      makeOrder({ orderNumber: 4, shiftId, paymentType: 'Nets', unitPrice: 100 }),
      // Same-shift Cash refund: paid 80, refunded 80 -> net cash sales stays 200
      makeOrder({ orderNumber: 5, shiftId, paymentType: 'Cash', unitPrice: 80, status: 'refunded' }),
      // Voided & cancelled orders excluded from revenue & expected cash
      makeOrder({ orderNumber: 6, shiftId, paymentType: 'Cash', unitPrice: 500, status: 'voided' }),
      makeOrder({ orderNumber: 7, shiftId, paymentType: 'Card', unitPrice: 250, status: 'cancelled' }),
      // Unpaid & partial open orders excluded from sales
      makeOrder({ orderNumber: 8, shiftId, paymentType: 'Cash', unitPrice: 120, paidInput: '', status: 'open' }),
      makeOrder({ orderNumber: 9, shiftId, paymentType: 'Cash', unitPrice: 120, paidInput: '50', status: 'open' }),
    ];

    const metrics = computeShiftEodMetrics(
      orders,
      { shiftId, registerNumber: '42524', branchId: 'south-east-store' },
      0
    );

    expect(metrics.completedOrdersCount).toBe(4);
    expect(metrics.refundedOrdersCount).toBe(1);
    expect(metrics.voidedOrdersCount).toBe(1);
    expect(metrics.cancelledOrdersCount).toBe(1);
    expect(metrics.unpaidOrdersCount).toBe(1);
    expect(metrics.partialOrdersCount).toBe(1);
    expect(metrics.openOrdersCount).toBe(2);
    expect(metrics.openOrderNumbers).toEqual([8, 9]);

    expect(metrics.cashSales).toBe(280);
    expect(metrics.cashRefunds).toBe(80);
    expect(metrics.netCashSales).toBe(200);

    expect(metrics.cardTotal).toBe(350);
    expect(metrics.qrTotal).toBe(150);
    expect(metrics.netsTotal).toBe(100);
    expect(metrics.onlineTotal).toBe(250);
    expect(metrics.totalRevenue).toBe(800);
  });

  it('deducts cross-shift cash refunds once from the refunding shift drawer', () => {
    const priorOrder = makeOrder({
      orderNumber: 50,
      shiftId: 'shift-earlier',
      paymentType: 'Cash',
      unitPrice: 75,
    });
    const priorTotals = calculateOrderFinancials({
      items: priorOrder.items,
      paidInput: priorOrder.paidInput,
      taxRatePercent: 0,
    });
    const refundedLater = refundCompletedOrder(priorOrder, priorTotals, {
      reason: 'Wrong beans',
      context: {
        employeeId: 'EMP-108',
        shiftId: 'shift-current',
        branchId: 'south-east-store',
        registerNumber: '42524',
        nowMs: 1700000050000,
      },
    }).order;

    const currentCashOrder = makeOrder({
      orderNumber: 51,
      shiftId: 'shift-current',
      paymentType: 'Cash',
      unitPrice: 300,
    });

    const metrics = computeShiftEodMetrics(
      [refundedLater, currentCashOrder],
      { shiftId: 'shift-current', registerNumber: '42524', branchId: 'south-east-store' },
      0
    );

    expect(metrics.cashSales).toBe(300);
    expect(metrics.cashRefunds).toBe(75);
    expect(metrics.netCashSales).toBe(225);

    const recon = calculateCashReconciliation({
      openingFloat: 500,
      cashSales: metrics.cashSales,
      cashRefunds: metrics.cashRefunds,
      cashAdjustments: -25, // petty cash payout
      actualClosingCash: 700,
    });
    expect(recon.expectedClosingCash).toBe(700);
    expect(recon.cashVariance).toBe(0);
    expect(recon.varianceStatus).toBe('balanced');
  });

  it('computes cash extra and short variances with float and adjustments', () => {
    const over = calculateCashReconciliation({
      openingFloat: 500,
      cashSales: 1200,
      cashRefunds: 100,
      cashAdjustments: 50,
      actualClosingCash: 1670,
    });
    expect(over.expectedClosingCash).toBe(1650);
    expect(over.cashVariance).toBe(20);
    expect(over.varianceStatus).toBe('extra');

    const short = calculateCashReconciliation({
      openingFloat: 500,
      cashSales: 1200,
      cashRefunds: 100,
      cashAdjustments: 0,
      actualClosingCash: 1580,
    });
    expect(short.expectedClosingCash).toBe(1600);
    expect(short.cashVariance).toBe(-20);
    expect(short.varianceStatus).toBe('short');
  });
});

describe('EOD Closure Rules & Closed-Shift Protection', () => {
  it('blocks duplicate EOD closure, enforces variance note & open-order resolution, and locks closed shifts', () => {
    const shift = startShiftRecord({
      shiftId: 'shift-close-test',
      employeeId: 'EMP-104',
      role: 'staff',
      branchId: 'south-east-store',
      registerNumber: '42524',
      openingFloat: 500,
      clockInAt: 1700000000000,
    });

    const completedOrder = makeOrder({
      orderNumber: 301,
      shiftId: shift.id,
      paymentType: 'Cash',
      unitPrice: 200,
    });
    const openOrder = makeOrder({
      orderNumber: 302,
      shiftId: shift.id,
      paymentType: 'Cash',
      unitPrice: 100,
      paidInput: '',
      status: 'open',
    });

    const denoms = calculateDenominationTotals(buildGreedyInrDenominations(700)).entries;

    // 1. Open order pending should block EOD closure
    const openBlocked = validateEodClosure({
      activeShift: shift,
      registerNumber: '42524',
      branchId: 'south-east-store',
      orders: [completedOrder, openOrder],
      eodReports: [],
      shiftLog: [],
      defaultTaxPercent: 0,
      openingFloat: 500,
      denominations: denoms,
    });
    expect(openBlocked.ok).toBe(false);
    expect(openBlocked.reason).toBe('open_orders_pending');

    // 2. Variance without note should be rejected
    const shortDenoms = calculateDenominationTotals(buildGreedyInrDenominations(650)).entries;
    const noteBlocked = validateEodClosure({
      activeShift: shift,
      registerNumber: '42524',
      branchId: 'south-east-store',
      orders: [completedOrder],
      eodReports: [],
      shiftLog: [],
      defaultTaxPercent: 0,
      openingFloat: 500,
      denominations: shortDenoms,
      notes: '',
    });
    expect(noteBlocked.ok).toBe(false);
    expect(noteBlocked.reason).toBe('variance_note_required');

    // 3. Valid closure succeeds and returns immutable EodReport + closed CompletedShift + stamped orders
    const closed = closeShiftEod({
      activeShift: shift,
      registerNumber: '42524',
      branchId: 'south-east-store',
      orders: [completedOrder],
      eodReports: [],
      shiftLog: [],
      defaultTaxPercent: 0,
      openingFloat: 500,
      denominations: denoms,
      checkOutAt: 1700003600000,
    });
    expect(closed.ok).toBe(true);
    expect(closed.report?.shiftId).toBe(shift.id);
    expect(closed.report?.cashExpected).toBe(700);
    expect(closed.report?.cashCounted).toBe(700);
    expect(closed.report?.cashVariance).toBe(0);
    expect(closed.closedShift?.status).toBe('closed');
    expect(closed.closedShift?.eodClosed).toBe(true);
    expect(closed.stampedOrders?.[0].eodReportId).toBe(closed.report?.id);

    // 4. Duplicate EOD closure on the same shift is blocked
    const eodReports: EodReport[] = [closed.report!];
    const shiftLog: CompletedShift[] = [closed.closedShift!];
    const duplicate = closeShiftEod({
      activeShift: shift,
      registerNumber: '42524',
      branchId: 'south-east-store',
      orders: [completedOrder],
      eodReports,
      shiftLog,
      defaultTaxPercent: 0,
      openingFloat: 500,
      denominations: denoms,
    });
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('duplicate_eod_closure');

    // 5. Adding transactions to a closed shift or moving across shifts is blocked
    const closedShiftOrderAccess = validateShiftTransactionAccess(
      completedOrder,
      null,
      eodReports,
      shiftLog
    );
    expect(closedShiftOrderAccess.ok).toBe(false);
    expect(closedShiftOrderAccess.reason).toBe('closed_shift');

    const newActiveShift = startShiftRecord({
      shiftId: 'shift-next',
      employeeId: 'EMP-108',
      role: 'staff',
      branchId: 'south-east-store',
      registerNumber: '42524',
      openingFloat: 500,
    });
    const crossShiftAccess = validateShiftTransactionAccess(
      { orderNumber: 99, shiftId: 'shift-other', registerNumber: '42524', branchId: 'south-east-store', status: 'open' },
      newActiveShift,
      eodReports,
      shiftLog
    );
    expect(crossShiftAccess.ok).toBe(false);
    expect(crossShiftAccess.reason).toBe('different_shift');
  });
});
