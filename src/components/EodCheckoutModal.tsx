import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Coins,
  CreditCard,
  Globe,
  LogOut,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  TrendingUp,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import {
  DEFAULT_BRAND_SETTINGS,
  formatCurrency,
  formatSignedCurrency,
  formatTimestampWithSeconds,
  getActiveCurrencyConfig,
  getActiveCurrencySymbol,
} from '../data/menuData';
import { clampPrecision, roundMoney } from '../domain/finance';
import {
  buildGreedyInrDenominations,
  calculateCashReconciliation,
  calculateDenominationTotals,
  computeShiftEodMetrics,
  createEmptyDenominationCounts,
  isShiftClosed,
  normalizeBranchId,
  validateEodClosure,
} from '../domain/eod';
import { hasPermission, normalizeRbacRole } from '../domain/auth';
import {
  ActiveShift,
  BrandSettings,
  CompletedShift,
  DenominationEntry,
  EodReport,
  Order,
} from '../types/pos';
import {
  formatShiftDuration,
  formatStaffRole,
} from './EmployeeShiftControl';
import { FreddersEmblem } from './PosIcons';

export interface CompleteEodPayload {
  checkOutAt: number;
  branchId: string;
  registerNumber: string;
  openingFloat: number;
  cashAdjustments: number;
  cashSales: number;
  cashRefunds: number;
  cashExpected: number;
  cashCounted: number;
  denominations: DenominationEntry[];
  notes: string;
  metrics: {
    completedOrdersCount: number;
    refundedOrdersCount: number;
    voidedOrdersCount: number;
    cancelledOrdersCount: number;
    openOrdersCount: number;
    subtotal: number;
    tax: number;
    discounts: number;
    grossRevenue: number;
    refundedTotal: number;
    totalRevenue: number;
    cardTotal: number;
    giftCardTotal: number;
    onlineTotal: number;
    netsTotal: number;
    qrTotal: number;
    chequeTotal: number;
    kioskTotal: number;
  };
}

function formatSignedVariance(value: number): string {
  return formatSignedCurrency(value);
}

interface EodCheckoutModalProps {
  activeShift: ActiveShift | null;
  registerNumber: string;
  branchId?: string;
  orders: Order[];
  defaultTaxPercent: number;
  eodReports: EodReport[];
  shiftLog?: CompletedShift[];
  brand?: BrandSettings;
  triggeredByCheckout?: boolean;
  onCompleteEod: (params: CompleteEodPayload) => { ok: boolean; report?: EodReport; message?: string };
  onQuickClockOut?: () => void;
  onClose: () => void;
}

export function EodCheckoutModal({
  activeShift,
  registerNumber,
  branchId,
  orders,
  defaultTaxPercent,
  eodReports,
  shiftLog = [],
  brand = DEFAULT_BRAND_SETTINGS,
  triggeredByCheckout = false,
  onCompleteEod,
  onQuickClockOut,
  onClose,
}: EodCheckoutModalProps) {
  const [activeTab, setActiveTab] = useState<'checkout' | 'history'>(
    activeShift ? 'checkout' : 'history'
  );
  const [now, setNow] = useState<number>(() => Date.now());
  const currencyConfig = getActiveCurrencyConfig();
  const currencySymbol = getActiveCurrencySymbol();
  const precision = clampPrecision(currencyConfig.decimals);

  const [openingFloatInput, setOpeningFloatInput] = useState<string>(() =>
    typeof activeShift?.openingFloat === 'number'
      ? activeShift.openingFloat.toFixed(precision)
      : (0).toFixed(precision)
  );
  const [cashAdjustmentsInput, setCashAdjustmentsInput] = useState<string>(
    (0).toFixed(precision)
  );
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [justCompletedReport, setJustCompletedReport] =
    useState<EodReport | null>(null);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(
    null
  );

  const resolvedBranchId = normalizeBranchId(
    activeShift?.branchId ?? branchId ?? brand.storeBranch
  );
  const resolvedRegisterNumber =
    activeShift?.registerNumber || registerNumber;

  // Sync opening float whenever a different shift checks in
  useEffect(() => {
    setOpeningFloatInput(
      typeof activeShift?.openingFloat === 'number'
        ? activeShift.openingFloat.toFixed(precision)
        : (0).toFixed(precision)
    );
    setCashAdjustmentsInput((0).toFixed(precision));
    setValidationError(null);
  }, [activeShift?.id, activeShift?.clockInAt, activeShift?.openingFloat, precision]);

  // Real-time 1-second clock for EOD checkout timestamp & duration
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Close with Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const metrics = useMemo(
    () =>
      computeShiftEodMetrics(
        orders,
        {
          shiftId: activeShift?.id ?? '',
          registerNumber: resolvedRegisterNumber,
          branchId: resolvedBranchId,
        },
        defaultTaxPercent,
        precision
      ),
    [
      orders,
      activeShift?.id,
      resolvedRegisterNumber,
      resolvedBranchId,
      defaultTaxPercent,
      precision,
    ]
  );

  const openingFloat = useMemo(() => {
    const parsed = Number.parseFloat(openingFloatInput);
    return Number.isFinite(parsed) && parsed >= 0
      ? roundMoney(parsed, precision)
      : 0;
  }, [openingFloatInput, precision]);

  const cashAdjustments = useMemo(() => {
    const parsed = Number.parseFloat(cashAdjustmentsInput);
    return Number.isFinite(parsed) ? roundMoney(parsed, precision) : 0;
  }, [cashAdjustmentsInput, precision]);

  // Denomination counts initialized to exact expected cash in drawer (opening float + net cash sales)
  const [denomCounts, setDenomCounts] = useState<Record<string, number>>(() =>
    buildGreedyInrDenominations(
      roundMoney((activeShift?.openingFloat ?? 0) + metrics.netCashSales, precision)
    )
  );

  const denomTotals = useMemo(
    () => calculateDenominationTotals(denomCounts, precision),
    [denomCounts, precision]
  );
  const denominationEntries = denomTotals.entries;
  const billsTotal = denomTotals.billsTotal;
  const coinsTotal = denomTotals.coinsTotal;
  const cashCounted = denomTotals.totalCash;

  const reconciliation = useMemo(
    () =>
      calculateCashReconciliation({
        openingFloat,
        cashSales: metrics.cashSales,
        cashRefunds: metrics.cashRefunds,
        cashAdjustments,
        actualClosingCash: cashCounted,
        precision,
      }),
    [
      openingFloat,
      metrics.cashSales,
      metrics.cashRefunds,
      cashAdjustments,
      cashCounted,
      precision,
    ]
  );

  const expectedCashInDrawer = reconciliation.expectedClosingCash;
  const netCashCollected = reconciliation.netCashCollected;
  const cashVariance = reconciliation.cashVariance;
  const varianceStatus = reconciliation.varianceStatus;

  const alreadyClosedShift = isShiftClosed(
    activeShift?.id,
    eodReports,
    shiftLog
  );

  // Card EOD and Online EOD auto-close to net settled income
  const totalEodCollected = roundMoney(
    netCashCollected + metrics.netCardTotal + metrics.netOnlineTotal,
    precision
  );

  const liveCollectionRows = useMemo(() => {
    const rows = [
      {
        label: 'Cash (Net of Refunds)',
        income: metrics.netCashSales,
        collected: roundMoney(netCashCollected - cashAdjustments, precision),
        mode: 'cash' as const,
      },
      {
        label: 'Nets',
        income: metrics.netsTotal,
        collected: metrics.netsTotal,
        mode: 'online' as const,
      },
      {
        label: 'Cheque',
        income: metrics.chequeTotal,
        collected: metrics.chequeTotal,
        mode: 'online' as const,
      },
      {
        label: 'Kiosk',
        income: metrics.kioskTotal,
        collected: metrics.kioskTotal,
        mode: 'online' as const,
      },
      {
        label: 'Visa/Master',
        income: metrics.netCardTotal,
        collected: metrics.netCardTotal,
        mode: 'card' as const,
      },
      {
        label: 'QR',
        income: metrics.qrTotal,
        collected: metrics.qrTotal,
        mode: 'online' as const,
      },
    ];
    if (metrics.giftCardTotal > 0) {
      rows.push({
        label: 'Gift Card',
        income: metrics.giftCardTotal,
        collected: metrics.giftCardTotal,
        mode: 'online' as const,
      });
    }
    return rows;
  }, [metrics, netCashCollected, cashAdjustments, precision]);

  const liveDurationMs = activeShift
    ? Math.max(0, now - activeShift.clockInAt)
    : 0;

  const updateDenomCount = (id: string, nextCount: number) => {
    const safe = Number.isFinite(nextCount)
      ? Math.min(9999, Math.max(0, Math.floor(nextCount)))
      : 0;
    setDenomCounts((prev) => ({ ...prev, [id]: safe }));
    setValidationError(null);
  };

  const handleAutoFillExact = () => {
    setDenomCounts(buildGreedyInrDenominations(expectedCashInDrawer));
    setValidationError(null);
  };

  const handleClearCounts = () => {
    setDenomCounts(createEmptyDenominationCounts());
    setValidationError(null);
  };

  const handleConfirmEod = (e: React.FormEvent) => {
    e.preventDefault();
    const checkOutAt = Date.now();
    const validation = validateEodClosure({
      activeShift,
      registerNumber: resolvedRegisterNumber,
      branchId: resolvedBranchId,
      orders,
      eodReports,
      shiftLog,
      defaultTaxPercent,
      openingFloat,
      cashAdjustments,
      denominations: denominationEntries,
      cashCounted,
      notes,
      checkOutAt,
      currencyCode: currencyConfig.code,
      precision,
    });

    if (!validation.ok) {
      setValidationError(validation.message ?? 'Cannot complete EOD check-out.');
      return;
    }

    const result = onCompleteEod({
      checkOutAt,
      branchId: resolvedBranchId,
      registerNumber: resolvedRegisterNumber,
      openingFloat,
      cashAdjustments,
      cashSales: metrics.cashSales,
      cashRefunds: metrics.cashRefunds,
      cashExpected: expectedCashInDrawer,
      cashCounted,
      denominations: denominationEntries.filter((d) => d.count > 0),
      notes: notes.trim(),
      metrics: {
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
        cardTotal: metrics.netCardTotal,
        giftCardTotal: metrics.giftCardTotal,
        onlineTotal: metrics.netOnlineTotal,
        netsTotal: metrics.netsTotal,
        qrTotal: metrics.qrTotal,
        chequeTotal: metrics.chequeTotal,
        kioskTotal: metrics.kioskTotal,
      },
    });

    if (!result.ok || !result.report) {
      setValidationError(result.message ?? 'Failed to complete EOD check-out.');
      return;
    }

    setValidationError(null);
    setJustCompletedReport(result.report);
  };

  const handlePrintEod = () => {
    window.print();
  };

  const displayedReport =
    justCompletedReport ??
    (selectedHistoryId
      ? eodReports.find((r) => r.id === selectedHistoryId) ?? null
      : null);

  const billEntries = denominationEntries.filter((d) => d.type === 'bill');
  const coinEntries = denominationEntries.filter((d) => d.type === 'coin');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#23140b]/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="eod-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-[#f7f1e8] border border-[#b5977a] rounded-xl shadow-2xl w-full max-w-[820px] max-h-[92vh] flex flex-col overflow-hidden text-[#3d2415]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#d5bfa7] bg-[#efe3d4]">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck
              className="w-5 h-5 text-[#5c3620] shrink-0"
              strokeWidth={2.2}
            />
            <div>
              <h2
                id="eod-modal-title"
                className="text-[17px] font-bold text-[#3c2314] leading-tight"
              >
                End-of-Day (EOD) Check-Out &amp; Cash Count
              </h2>
              <p className="text-[12px] text-[#6d4c35] mt-0.5">
                {brand.storeName} · Branch {resolvedBranchId} · Register #
                {resolvedRegisterNumber}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-lg bg-[#e2d1bd] border border-[#c5ab8e]">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('checkout');
                  setSelectedHistoryId(null);
                }}
                className={`px-3 py-1 rounded-md text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'checkout'
                    ? 'bg-[#fbf7f1] text-[#3a2113] shadow-xs'
                    : 'text-[#61422c] hover:text-[#3a2113]'
                }`}
              >
                EOD Check-Out
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('history');
                  setJustCompletedReport(null);
                }}
                className={`px-3 py-1 rounded-md text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'history'
                    ? 'bg-[#fbf7f1] text-[#3a2113] shadow-xs'
                    : 'text-[#61422c] hover:text-[#3a2113]'
                }`}
              >
                EOD Log ({eodReports.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close EOD check-out"
              className="p-1.5 rounded-lg text-[#5c3a25] hover:bg-[#e2ceb7] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto pos-scroll flex-1">
          {displayedReport ? (
            /* Printable Finalized EOD Slip View */
            <div className="space-y-4">
              {justCompletedReport && (
                <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#e9f2e8] border border-[#b4d1b1] text-[#22502c] text-[13px] font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    EOD Check-Out completed for{' '}
                    <strong>{justCompletedReport.employeeId}</strong> at{' '}
                    <span className="font-mono tabular-nums">
                      {formatTimestampWithSeconds(
                        new Date(justCompletedReport.checkOutAt)
                      )}
                    </span>
                    . User has been clocked out.
                  </span>
                </div>
              )}

              <div
                id="printable-eod-report"
                className="mx-auto max-w-[400px] bg-white border border-[#cbb49c] rounded-lg p-5 font-mono text-[12px] text-[#221711] shadow-xs space-y-3"
              >
                <div className="text-center border-b border-dashed border-[#6e5849] pb-2.5 flex flex-col items-center">
                  <FreddersEmblem brand={brand} className="w-12 h-12 mb-1" />
                  <p className="font-serif italic font-bold text-[15px]">
                    {brand.storeName}
                  </p>
                  {brand.storeBranch && (
                    <p className="font-serif italic text-[12px] text-[#554236]">
                      {brand.storeBranch}
                    </p>
                  )}
                  <p className="font-sans font-bold tracking-[0.08em] text-[11px] uppercase text-[#4a2b1a] mt-1.5">
                    END-OF-DAY CHECK-OUT SLIP
                  </p>
                </div>

                <div className="space-y-1 text-[11.5px]">
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">Shift ID</span>
                    <span className="font-mono text-[10.5px] font-bold">
                      {displayedReport.shiftId}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">Branch / Register</span>
                    <span className="tabular-nums">
                      {displayedReport.branchId} · #{displayedReport.registerNumber}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">User ID</span>
                    <span className="font-bold">
                      {displayedReport.employeeId} (
                      {formatStaffRole(displayedReport.role)})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">Record Status</span>
                    <span className="font-sans font-bold text-[10px] uppercase text-[#1f572d] bg-[#e6f3e6] px-1.5 py-0.5 rounded">
                      EOD CLOSED · LOCKED
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">Login / Check-In</span>
                    <span className="tabular-nums">
                      {formatTimestampWithSeconds(
                        new Date(displayedReport.checkInAt)
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>EOD Check-Out</span>
                    <span className="tabular-nums">
                      {formatTimestampWithSeconds(
                        new Date(displayedReport.checkOutAt)
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">Shift Duration</span>
                    <span className="font-semibold tabular-nums">
                      {formatShiftDuration(displayedReport.durationMs)}
                    </span>
                  </div>
                </div>

                {/* Revenue Addition: Cash + Card + Online */}
                <div className="border-t border-dashed border-[#6e5849] pt-2.5 space-y-1 text-[11.5px]">
                  <div className="font-sans font-bold text-[10.5px] uppercase tracking-wider text-[#5a3b26] mb-1">
                    Revenue Addition (Cash + Card + Online)
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">Completed Orders</span>
                    <span className="tabular-nums">
                      {displayedReport.completedOrdersCount}
                    </span>
                  </div>
                  {(displayedReport.refundedOrdersCount ?? 0) > 0 && (
                    <div className="flex justify-between text-[#7b3122]">
                      <span>
                        Refunded Orders ({displayedReport.refundedOrdersCount})
                      </span>
                      <span className="tabular-nums">
                        {formatCurrency(-(displayedReport.refundedTotal ?? 0))}
                      </span>
                    </div>
                  )}
                  {(displayedReport.voidedOrdersCount ?? 0) +
                    (displayedReport.cancelledOrdersCount ?? 0) >
                    0 && (
                    <div className="flex justify-between text-[#5e4a3d]">
                      <span>Voided / Cancelled</span>
                      <span className="tabular-nums">
                        {(displayedReport.voidedOrdersCount ?? 0) +
                          (displayedReport.cancelledOrdersCount ?? 0)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">Cash Sales</span>
                    <span className="tabular-nums">
                      {formatCurrency(displayedReport.cashSales ?? 0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">
                      + Card Sales (Visa/Master)
                    </span>
                    <span className="tabular-nums">
                      {formatCurrency(displayedReport.cardTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">
                      + Online Sales (Nets/QR/Other)
                    </span>
                    <span className="tabular-nums">
                      {formatCurrency(
                        displayedReport.onlineTotal ??
                          displayedReport.giftCardTotal
                      )}
                    </span>
                  </div>
                  {displayedReport.discounts > 0 && (
                    <div className="flex justify-between text-[#7b3122]">
                      <span>Discounts Applied</span>
                      <span className="tabular-nums">
                        {formatCurrency(-displayedReport.discounts)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-[12.5px] pt-1 border-t border-[#d8c7b6]">
                    <span>= Total Revenue</span>
                    <span className="tabular-nums">
                      {formatCurrency(displayedReport.totalRevenue)}
                    </span>
                  </div>
                </div>

                {/* Auto-Closed Card & Online EOD Settlement Status */}
                <div className="border-t border-dashed border-[#6e5849] pt-2.5 space-y-1 text-[11px]">
                  <div className="font-sans font-bold text-[10.5px] uppercase tracking-wider text-[#5a3b26] mb-1">
                    EOD Settlement Status
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[#4c3a2f]">Card EOD (Visa/Master)</span>
                    <span className="font-sans font-bold text-[10px] uppercase tracking-wide text-[#1f572d] bg-[#e6f3e6] px-1.5 py-0.5 rounded">
                      Auto-Closed · {formatCurrency(displayedReport.cardTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[#4c3a2f]">Online EOD (Nets/QR/Other)</span>
                    <span className="font-sans font-bold text-[10px] uppercase tracking-wide text-[#1f572d] bg-[#e6f3e6] px-1.5 py-0.5 rounded">
                      Auto-Closed ·{' '}
                      {formatCurrency(
                        displayedReport.onlineTotal ??
                          displayedReport.giftCardTotal
                      )}
                    </span>
                  </div>
                </div>

                {/* Collection Summary Table on EOD Slip (Reference Layout) */}
                {(() => {
                  const slipCashIncome =
                    displayedReport.netCashSales ??
                    roundMoney(
                      (displayedReport.cashSales ?? 0) -
                        (displayedReport.cashRefunds ?? 0),
                      precision
                    );
                  const slipCashCollected = roundMoney(
                    displayedReport.cashCounted -
                      (displayedReport.openingFloat ?? 0) -
                      (displayedReport.cashAdjustments ?? 0),
                    precision
                  );
                  const slipNets = displayedReport.netsTotal ?? 0;
                  const slipCheque = displayedReport.chequeTotal ?? 0;
                  const slipKiosk = displayedReport.kioskTotal ?? 0;
                  const slipCard = displayedReport.cardTotal ?? 0;
                  const slipQr = displayedReport.qrTotal ?? 0;
                  const slipGift = displayedReport.giftCardTotal ?? 0;
                  const slipRows = [
                    {
                      label: 'Cash',
                      income: slipCashIncome,
                      collected: slipCashCollected,
                    },
                    { label: 'Nets', income: slipNets, collected: slipNets },
                    {
                      label: 'Cheque',
                      income: slipCheque,
                      collected: slipCheque,
                    },
                    { label: 'Kiosk', income: slipKiosk, collected: slipKiosk },
                    {
                      label: 'Visa/Master',
                      income: slipCard,
                      collected: slipCard,
                    },
                    { label: 'QR', income: slipQr, collected: slipQr },
                    ...(slipGift > 0
                      ? [
                          {
                            label: 'Gift Card',
                            income: slipGift,
                            collected: slipGift,
                          },
                        ]
                      : []),
                    { label: 'Refund by Cheque', income: 0, collected: 0 },
                  ];
                  const slipTotalIncome = roundMoney(
                    slipRows.reduce((s, r) => s + r.income, 0),
                    precision
                  );
                  const slipTotalCollected = roundMoney(
                    slipRows.reduce((s, r) => s + r.collected, 0),
                    precision
                  );
                  const slipExcessShort = roundMoney(
                    slipTotalCollected - slipTotalIncome,
                    precision
                  );
                  return (
                    <div className="border-t border-dashed border-[#6e5849] pt-2.5">
                      <table className="w-full border-collapse border border-[#cfc6bc] font-sans text-[10.5px] text-[#18181b]">
                        <thead>
                          <tr>
                            <th
                              colSpan={3}
                              className="py-1.5 px-2 text-center font-bold text-[12px] bg-[#f8f6f3] border-b border-[#cfc6bc]"
                            >
                              Collection Summary
                            </th>
                          </tr>
                          <tr className="bg-[#f4f1ed] border-b border-[#cfc6bc]">
                            <th className="py-1 px-1.5 text-left font-bold border-r border-[#cfc6bc]">
                              Payment Mode
                            </th>
                            <th className="py-1 px-1.5 text-left font-bold border-r border-[#cfc6bc]">
                              Income
                            </th>
                            <th className="py-1 px-1.5 text-left font-bold">
                              Collected/Paid
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {slipRows.map((row) => (
                            <tr
                              key={row.label}
                              className="border-b border-[#e3dcd4]"
                            >
                              <td className="py-1 px-1.5 font-semibold border-r border-[#e3dcd4]">
                                {row.label}
                              </td>
                              <td className="py-1 px-1.5 font-mono tabular-nums border-r border-[#e3dcd4]">
                                {formatCurrency(row.income)}
                              </td>
                              <td className="py-1 px-1.5 font-mono tabular-nums">
                                {formatCurrency(row.collected)}
                              </td>
                            </tr>
                          ))}
                          <tr className="border-b border-[#cfc6bc] bg-[#f8f6f3] font-bold">
                            <td className="py-1 px-1.5 border-r border-[#cfc6bc]">
                              Total Collection
                            </td>
                            <td className="py-1 px-1.5 font-mono tabular-nums border-r border-[#cfc6bc]">
                              {formatCurrency(slipTotalIncome)}
                            </td>
                            <td className="py-1 px-1.5 font-mono tabular-nums">
                              {formatCurrency(slipTotalCollected)}
                            </td>
                          </tr>
                          <tr className="font-bold">
                            <td className="py-1 px-1.5 border-r border-[#cfc6bc]">
                              Excess/Shortage
                            </td>
                            <td
                              colSpan={2}
                              className={`py-1 px-1.5 font-mono tabular-nums ${
                                slipExcessShort < 0
                                  ? 'text-[#7f2d1e]'
                                  : slipExcessShort > 0
                                  ? 'text-[#245c34]'
                                  : ''
                              }`}
                            >
                              {formatSignedVariance(slipExcessShort)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  );
                })()}

                {/* Denomination Breakdown on Slip */}
                {displayedReport.denominations &&
                  displayedReport.denominations.length > 0 && (
                    <div className="border-t border-dashed border-[#6e5849] pt-2.5 space-y-1 text-[11px]">
                      <div className="font-sans font-bold text-[10.5px] uppercase tracking-wider text-[#5a3b26] mb-1">
                        Cash Denominations Counted
                      </div>
                      {displayedReport.denominations.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex justify-between tabular-nums"
                        >
                          <span className="text-[#4c3a2f]">
                            {entry.label} × {entry.count}
                          </span>
                          <span>{formatCurrency(entry.total)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                {/* Cash Reconciliation Details on Slip */}
                <div className="border-t border-dashed border-[#6e5849] pt-2.5 space-y-1 text-[11.5px]">
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">Opening Float</span>
                    <span className="tabular-nums">
                      {formatCurrency(displayedReport.openingFloat ?? 0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">Gross Cash Sales</span>
                    <span className="tabular-nums">
                      {formatCurrency(displayedReport.cashSales ?? 0)}
                    </span>
                  </div>
                  {(displayedReport.cashRefunds ?? 0) > 0 && (
                    <div className="flex justify-between text-[#7b3122]">
                      <span>Less: Cash Refunds</span>
                      <span className="tabular-nums">
                        {formatCurrency(-(displayedReport.cashRefunds ?? 0))}
                      </span>
                    </div>
                  )}
                  {(displayedReport.cashAdjustments ?? 0) !== 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#5e4a3d]">Cash Adjustments</span>
                      <span className="tabular-nums">
                        {formatSignedCurrency(displayedReport.cashAdjustments ?? 0)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#5e4a3d]">Expected Closing Cash</span>
                    <span className="tabular-nums">
                      {formatCurrency(displayedReport.cashExpected)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>Counted Cash</span>
                    <span className="tabular-nums">
                      {formatCurrency(displayedReport.cashCounted)}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold pt-1 border-t border-[#d8c7b6]">
                    <span>
                      {displayedReport.cashVariance > 0
                        ? 'Extra Cash (Over)'
                        : displayedReport.cashVariance < 0
                        ? 'Short Cash'
                        : 'Cash Variance'}
                    </span>
                    <span
                      className={`tabular-nums ${
                        displayedReport.cashVariance < 0
                          ? 'text-[#7f2d1e]'
                          : displayedReport.cashVariance > 0
                          ? 'text-[#245c34]'
                          : ''
                      }`}
                    >
                      {displayedReport.cashVariance > 0
                        ? `+${formatCurrency(displayedReport.cashVariance)}`
                        : displayedReport.cashVariance < 0
                        ? formatCurrency(displayedReport.cashVariance)
                        : `${formatCurrency(0)} (Balanced)`}
                    </span>
                  </div>
                </div>

                {displayedReport.notes && (
                  <div className="border-t border-dashed border-[#6e5849] pt-2 text-[11px] text-[#4d3b30]">
                    <span className="font-semibold">Notes:</span>{' '}
                    {displayedReport.notes}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-center gap-2.5">
                {selectedHistoryId && (
                  <button
                    type="button"
                    onClick={() => setSelectedHistoryId(null)}
                    className="pos-tile px-3.5 py-2 rounded-lg text-[12.5px] font-semibold text-[#442818] cursor-pointer"
                  >
                    Back to Log
                  </button>
                )}
                <button
                  type="button"
                  onClick={handlePrintEod}
                  className="px-4 py-2 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print EOD Slip</span>
                </button>
              </div>
            </div>
          ) : activeTab === 'checkout' ? (
            !activeShift ? (
              <div className="py-12 px-4 text-center border border-dashed border-[#c5ad96] rounded-lg bg-[#fbf7f1]">
                <UserCheck className="w-8 h-8 text-[#7a583f] mx-auto mb-2.5" />
                <p className="text-[15px] font-semibold text-[#472a18]">
                  No employee currently clocked in
                </p>
                <p className="text-[13px] text-[#75553e] mt-1 max-w-md mx-auto">
                  Enter an Employee ID and click <strong>Clock In</strong> in
                  the header first to start a shift, count cash denominations,
                  and complete End-of-Day check-out.
                </p>
              </div>
            ) : (
              <form onSubmit={handleConfirmEod} className="space-y-4">
                {triggeredByCheckout && (
                  <div className="rounded-lg border border-[#c29e7a] bg-[#f4e5d3] px-3.5 py-2 text-[12px] text-[#472816] flex items-center gap-2">
                    <Coins className="w-4 h-4 text-[#6d4224] shrink-0" />
                    <span>
                      <strong>Check-Out EOD Denomination Count:</strong> Enter
                      drawer bills &amp; coins below to verify Extra / Short
                      cash variance and complete check-out for{' '}
                      <strong>{activeShift.employeeId}</strong>.
                    </span>
                  </div>
                )}

                {/* Active User & Live Check-Out Clock */}
                <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#bca38a] rounded-lg bg-[#fbf7f1] divide-y sm:divide-y-0 sm:divide-x divide-[#d6c2ac]">
                  <div className="px-4 py-3">
                    <p className="text-[11.5px] font-medium text-[#6f4f38]">
                      Logged-In User ID
                    </p>
                    <p className="mt-1 font-mono text-[18px] font-bold text-[#2b180e] flex items-center gap-2">
                      <span>{activeShift.employeeId}</span>
                      <span className="font-sans text-[10.5px] font-bold uppercase tracking-wide text-[#6b442a] bg-[#ead9c4] px-1.5 py-0.5 rounded">
                        {formatStaffRole(activeShift.role)}
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] font-mono tabular-nums text-[#7b5b43]">
                      {activeShift.id} · Reg #{resolvedRegisterNumber} · {resolvedBranchId}
                    </p>
                    <p className="mt-0.5 text-[11px] font-mono tabular-nums text-[#7b5b43]">
                      In:{' '}
                      {formatTimestampWithSeconds(
                        new Date(activeShift.clockInAt)
                      )}
                    </p>
                  </div>

                  <div className="px-4 py-3">
                    <p className="text-[11.5px] font-medium text-[#6f4f38] flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>EOD Check-Out Time</span>
                    </p>
                    <p className="mt-1 font-mono text-[15px] font-bold tabular-nums text-[#2b180e]">
                      {formatTimestampWithSeconds(new Date(now))}
                    </p>
                    <p className="mt-1 text-[11px] text-[#7b5b43]">
                      Synced live to register clock
                    </p>
                  </div>

                  <div className="px-4 py-3">
                    <p className="text-[11.5px] font-medium text-[#6f4f38]">
                      Total Shift Time
                    </p>
                    <p className="mt-1 font-mono text-[18px] font-bold tabular-nums text-[#2b180e]">
                      {formatShiftDuration(liveDurationMs)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#7b5b43]">
                      {metrics.completedOrdersCount} completed{' '}
                      {metrics.completedOrdersCount === 1 ? 'order' : 'orders'}
                    </p>
                  </div>
                </div>

                {/* Shift Order Status Breakdown (Excludes historical / other-register orders) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11.5px]">
                  <div className="rounded-lg border border-[#c9b39c] bg-[#fbf7f1] px-3 py-2">
                    <div className="text-[#6f4f38] font-medium">Completed</div>
                    <div className="font-mono font-bold text-[15px] text-[#22502c]">
                      {metrics.completedOrdersCount}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#c9b39c] bg-[#fbf7f1] px-3 py-2">
                    <div className="text-[#6f4f38] font-medium">Refunded</div>
                    <div className="font-mono font-bold text-[15px] text-[#7b3122]">
                      {metrics.refundedOrdersCount} ({formatCurrency(metrics.refundedTotal)})
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#c9b39c] bg-[#fbf7f1] px-3 py-2">
                    <div className="text-[#6f4f38] font-medium">Voided / Cancelled</div>
                    <div className="font-mono font-bold text-[15px] text-[#5c3e2a]">
                      {metrics.voidedOrdersCount + metrics.cancelledOrdersCount}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#c9b39c] bg-[#fbf7f1] px-3 py-2">
                    <div className="text-[#6f4f38] font-medium">Open (Unpaid / Partial)</div>
                    <div className="font-mono font-bold text-[15px] text-[#8b4513]">
                      {metrics.unpaidOrdersCount} / {metrics.partialOrdersCount}
                    </div>
                  </div>
                </div>

                {metrics.openOrderNumbers.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#d69b6c] bg-[#fdf3e7] px-3.5 py-2 text-[12px] text-[#723b13] flex items-center gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      Open order(s) in this shift (
                      <strong>
                        {metrics.openOrderNumbers.map((n) => `#${n}`).join(', ')}
                      </strong>
                      ) must be completed or voided before closing EOD.
                    </span>
                  </div>
                )}

                {/* Revenue Addition Bar: Cash Sales + Card Sales + Online Sales = Total Revenue */}
                <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] overflow-hidden">
                  <div className="px-3.5 py-2 bg-[#f1e5d6] border-b border-[#d4bea6] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-bold text-[#442818]">
                      EOD Revenue Addition &amp; Automatic Closure
                    </span>
                    <span className="text-[11px] font-semibold text-[#1f572d] bg-[#e6f3e6] border border-[#b6d7b4] px-2 py-0.5 rounded">
                      Card EOD &amp; Online EOD Auto-Close on Check-Out
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#e2d2bf]">
                    <div className="px-3.5 py-2.5">
                      <p className="text-[11px] font-medium text-[#6f4f38] flex items-center gap-1">
                        <Coins className="w-3.5 h-3.5 text-[#7a4b2a]" />
                        <span>Net Cash Sales</span>
                      </p>
                      <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-[#2b180e]">
                        {formatCurrency(metrics.netCashSales)}
                      </p>
                      <p className="text-[10.5px] font-semibold text-[#75553e] mt-0.5">
                        Gross {formatCurrency(metrics.cashSales)} − Refund {formatCurrency(metrics.cashRefunds)}
                      </p>
                    </div>
                    <div className="px-3.5 py-2.5">
                      <p className="text-[11px] font-medium text-[#6f4f38] flex items-center gap-1">
                        <CreditCard className="w-3.5 h-3.5 text-[#2d6238]" />
                        <span>+ Card Sales (Visa/MC)</span>
                      </p>
                      <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-[#2b180e]">
                        {formatCurrency(metrics.netCardTotal)}
                      </p>
                      <p className="text-[10.5px] font-bold text-[#1f572d] mt-0.5 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>Card EOD Auto-Closed</span>
                      </p>
                    </div>
                    <div className="px-3.5 py-2.5">
                      <p className="text-[11px] font-medium text-[#6f4f38] flex items-center gap-1">
                        <Globe className="w-3.5 h-3.5 text-[#2d6238]" />
                        <span>+ Online Sales</span>
                      </p>
                      <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-[#2b180e]">
                        {formatCurrency(metrics.netOnlineTotal)}
                      </p>
                      <p className="text-[10.5px] font-bold text-[#1f572d] mt-0.5 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>Online EOD Auto-Closed</span>
                      </p>
                    </div>
                    <div className="px-3.5 py-2.5 bg-[#f5ece0]">
                      <p className="text-[11px] font-bold text-[#442818]">
                        = Total Revenue
                      </p>
                      <p className="mt-0.5 font-mono text-[17px] font-extrabold tabular-nums text-[#2b180e]">
                        {formatCurrency(metrics.totalRevenue)}
                      </p>
                      <p className="text-[10.5px] font-mono tabular-nums text-[#6d4c35] mt-0.5">
                        Cash + Card + Online
                      </p>
                    </div>
                  </div>
                </div>

                {/* Cash Denomination Counter + Variance Details */}
                <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.95fr] gap-4 items-start">
                  {/* Left: Bills & Coins Denomination Counter */}
                  <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-[#f1e5d6] border-b border-[#d4bea6] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Coins className="w-4 h-4 text-[#5c3620]" />
                        <span className="text-[12.5px] font-bold text-[#442818]">
                          INR Cash Denomination Count
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleAutoFillExact}
                          title="Auto-fill exact denominations matching expected cash"
                          className="pos-tile h-7 px-2 rounded-md text-[11px] font-semibold text-[#442818] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Wand2 className="w-3 h-3" />
                          <span>Match Expected</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleClearCounts}
                          title="Reset all bill and coin counts to zero"
                          className="h-7 px-2 rounded-md border border-[#cbb49c] bg-[#fbf7f1] hover:bg-[#efe3d4] text-[11px] font-semibold text-[#6d4c35] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* INR Notes Column */}
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#6d4c35] pb-1.5 mb-1.5 border-b border-[#e5d5c3]">
                          <span>Notes (₹500–₹10)</span>
                          <span className="font-mono tabular-nums text-[#3d2415]">
                            {formatCurrency(billsTotal)}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {billEntries.map((entry) => (
                            <div
                              key={entry.id}
                              className="flex items-center justify-between gap-1.5 text-[12px]"
                            >
                              <span className="font-mono font-bold text-[#3a2113] w-10 shrink-0">
                                {entry.label}
                              </span>
                              <div className="inline-flex items-center border border-[#cbb49c] rounded-md bg-white overflow-hidden">
                                <button
                                  type="button"
                                  aria-label={`Decrease ${entry.label} count`}
                                  onClick={() =>
                                    updateDenomCount(entry.id, entry.count - 1)
                                  }
                                  className="w-6 h-7 flex items-center justify-center text-[#5c3a25] hover:bg-[#f2e6d8] cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <input
                                  type="number"
                                  min="0"
                                  max="9999"
                                  aria-label={`${entry.label} bill quantity`}
                                  value={entry.count === 0 ? '' : entry.count}
                                  placeholder="0"
                                  onChange={(e) => {
                                    const parsed = Number.parseInt(
                                      e.target.value,
                                      10
                                    );
                                    updateDenomCount(
                                      entry.id,
                                      Number.isNaN(parsed) ? 0 : parsed
                                    );
                                  }}
                                  className="w-10 h-7 text-center font-mono text-[12px] tabular-nums text-[#2b180e] bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <button
                                  type="button"
                                  aria-label={`Increase ${entry.label} count`}
                                  onClick={() =>
                                    updateDenomCount(entry.id, entry.count + 1)
                                  }
                                  className="w-6 h-7 flex items-center justify-center text-[#5c3a25] hover:bg-[#f2e6d8] cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                              <span className="font-mono text-[11.5px] tabular-nums text-right text-[#4a301f] w-[62px] shrink-0">
                                {formatCurrency(entry.total)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* INR Coins Column */}
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#6d4c35] pb-1.5 mb-1.5 border-b border-[#e5d5c3]">
                          <span>Coins (₹5–₹1)</span>
                          <span className="font-mono tabular-nums text-[#3d2415]">
                            {formatCurrency(coinsTotal)}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {coinEntries.map((entry) => (
                            <div
                              key={entry.id}
                              className="flex items-center justify-between gap-1.5 text-[12px]"
                            >
                              <span className="font-mono font-bold text-[#3a2113] w-10 shrink-0">
                                {entry.label}
                              </span>
                              <div className="inline-flex items-center border border-[#cbb49c] rounded-md bg-white overflow-hidden">
                                <button
                                  type="button"
                                  aria-label={`Decrease ${entry.label} count`}
                                  onClick={() =>
                                    updateDenomCount(entry.id, entry.count - 1)
                                  }
                                  className="w-6 h-7 flex items-center justify-center text-[#5c3a25] hover:bg-[#f2e6d8] cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <input
                                  type="number"
                                  min="0"
                                  max="9999"
                                  aria-label={`${entry.label} coin quantity`}
                                  value={entry.count === 0 ? '' : entry.count}
                                  placeholder="0"
                                  onChange={(e) => {
                                    const parsed = Number.parseInt(
                                      e.target.value,
                                      10
                                    );
                                    updateDenomCount(
                                      entry.id,
                                      Number.isNaN(parsed) ? 0 : parsed
                                    );
                                  }}
                                  className="w-10 h-7 text-center font-mono text-[12px] tabular-nums text-[#2b180e] bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <button
                                  type="button"
                                  aria-label={`Increase ${entry.label} count`}
                                  onClick={() =>
                                    updateDenomCount(entry.id, entry.count + 1)
                                  }
                                  className="w-6 h-7 flex items-center justify-center text-[#5c3a25] hover:bg-[#f2e6d8] cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                              <span className="font-mono text-[11.5px] tabular-nums text-right text-[#4a301f] w-[62px] shrink-0">
                                {formatCurrency(entry.total)}
                              </span>
                            </div>
                          ))}
                        </div>

                        {/* Denomination Subtotals Box */}
                        <div className="mt-4 pt-2.5 border-t border-[#e5d5c3] space-y-1 text-[11.5px]">
                          <div className="flex justify-between text-[#6d4c35]">
                            <span>Total Notes</span>
                            <span className="font-mono tabular-nums">
                              {formatCurrency(billsTotal)}
                            </span>
                          </div>
                          <div className="flex justify-between text-[#6d4c35]">
                            <span>Total Coins</span>
                            <span className="font-mono tabular-nums">
                              {formatCurrency(coinsTotal)}
                            </span>
                          </div>
                          <div className="flex justify-between font-bold text-[#2b180e] text-[12.5px] pt-1 border-t border-[#e5d5c3]">
                            <span>Total Counted</span>
                            <span className="font-mono tabular-nums">
                              {formatCurrency(cashCounted)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Variance Details & Register Summary */}
                  <div className="space-y-3">
                    {/* Extra / Short / Balanced Variance Callout */}
                    <div
                      className={`rounded-lg border p-3.5 ${
                        varianceStatus === 'extra'
                          ? 'bg-[#ebf4ea] border-[#9ec59a] text-[#1e4d28]'
                          : varianceStatus === 'short'
                          ? 'bg-[#fcedea] border-[#d99d91] text-[#7a2518]'
                          : 'bg-[#fbf7f1] border-[#bca38a] text-[#3d2415]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {varianceStatus === 'extra' ? (
                            <TrendingUp className="w-4 h-4 shrink-0" />
                          ) : varianceStatus === 'short' ? (
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#2e6b3d]" />
                          )}
                          <span className="text-[12px] font-bold uppercase tracking-wider">
                            {varianceStatus === 'extra'
                              ? 'Extra Cash (Over)'
                              : varianceStatus === 'short'
                              ? 'Short Cash (Deficit)'
                              : 'Drawer Balanced'}
                          </span>
                        </div>
                        <span className="font-mono text-[17px] font-bold tabular-nums leading-none">
                          {varianceStatus === 'extra'
                            ? `+${formatCurrency(cashVariance)}`
                            : varianceStatus === 'short'
                            ? formatCurrency(cashVariance)
                            : formatCurrency(0)}
                        </span>
                      </div>

                      <p className="mt-1.5 text-[11.5px] leading-snug opacity-90">
                        {varianceStatus === 'extra'
                          ? `Counted cash (${formatCurrency(
                              cashCounted
                            )}) exceeds expected drawer (${formatCurrency(
                              expectedCashInDrawer
                            )}) by ${formatCurrency(cashVariance)} extra.`
                          : varianceStatus === 'short'
                          ? `Counted cash (${formatCurrency(
                              cashCounted
                            )}) is short of expected drawer (${formatCurrency(
                              expectedCashInDrawer
                            )}) by ${formatCurrency(Math.abs(cashVariance))}.`
                          : `Counted denominations (${formatCurrency(
                              cashCounted
                            )}) match expected cash in drawer exactly.`}
                      </p>
                    </div>

                    {/* Expected vs Counted Ledger */}
                    <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] divide-y divide-[#e4d4c2] text-[12px]">
                      <div className="px-3.5 py-2 bg-[#f1e5d6] font-bold text-[#442818]">
                        Cash Reconciliation Details
                      </div>

                      <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                        <div>
                          <label
                            htmlFor="eod-opening-float"
                            className="text-[#4a301f] block"
                          >
                            Opening Till Float ({currencySymbol})
                          </label>
                          <span className="text-[10.5px] text-[#7a5b44]">
                            {activeShift.role === 'staff' &&
                            typeof activeShift.openingFloat === 'number'
                              ? 'Loaded from staff check-in float'
                              : `${formatStaffRole(activeShift.role)} login · optional`}
                          </span>
                        </div>
                        <input
                          id="eod-opening-float"
                          type="number"
                          step="0.01"
                          min="0"
                          value={openingFloatInput}
                          onChange={(e) => setOpeningFloatInput(e.target.value)}
                          className="w-24 h-7 px-2 rounded border border-[#cbb49c] bg-white text-right font-mono text-[12px] tabular-nums text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                        />
                      </div>

                      <div className="px-3.5 py-1.5 flex justify-between">
                        <span className="text-[#5e4330]">
                          Gross Cash Sales
                        </span>
                        <span className="font-mono tabular-nums text-[#2b180e]">
                          {formatCurrency(metrics.cashSales)}
                        </span>
                      </div>

                      <div className="px-3.5 py-1.5 flex justify-between">
                        <span className="text-[#5e4330]">
                          Less: Cash Refunds
                        </span>
                        <span className="font-mono tabular-nums text-[#7b3122]">
                          {formatCurrency(-metrics.cashRefunds)}
                        </span>
                      </div>

                      <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                        <div>
                          <label
                            htmlFor="eod-cash-adjustments"
                            className="text-[#4a301f] block"
                          >
                            Cash Adjustments (+/-) ({currencySymbol})
                          </label>
                          <span className="text-[10.5px] text-[#7a5b44]">
                            Petty cash / safe drops
                          </span>
                        </div>
                        <input
                          id="eod-cash-adjustments"
                          type="number"
                          step="0.01"
                          value={cashAdjustmentsInput}
                          onChange={(e) => {
                            setCashAdjustmentsInput(e.target.value);
                            setValidationError(null);
                          }}
                          className="w-24 h-7 px-2 rounded border border-[#cbb49c] bg-white text-right font-mono text-[12px] tabular-nums text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                        />
                      </div>

                      <div className="px-3.5 py-1.5 flex justify-between font-semibold bg-[#f6eee4]">
                        <span>Expected Closing Cash</span>
                        <span className="font-mono tabular-nums text-[#2b180e]">
                          {formatCurrency(expectedCashInDrawer)}
                        </span>
                      </div>

                      <div className="px-3.5 py-1.5 flex justify-between font-semibold">
                        <span>Actual Counted Cash</span>
                        <span className="font-mono tabular-nums text-[#2b180e]">
                          {formatCurrency(cashCounted)}
                        </span>
                      </div>

                      <div className="px-3.5 py-1.5 flex justify-between text-[11.5px] text-[#5e4330]">
                        <span>Card EOD (Visa/Master)</span>
                        <span className="font-mono tabular-nums font-semibold text-[#1f572d]">
                          {formatCurrency(metrics.netCardTotal)} · Auto-Closed
                        </span>
                      </div>

                      <div className="px-3.5 py-1.5 flex justify-between text-[11.5px] text-[#5e4330]">
                        <span>Online EOD (Nets/QR/Other)</span>
                        <span className="font-mono tabular-nums font-semibold text-[#1f572d]">
                          {formatCurrency(metrics.netOnlineTotal)} · Auto-Closed
                        </span>
                      </div>

                      <div className="px-3.5 py-1.5 flex justify-between font-bold bg-[#f1e5d6] text-[#2b180e]">
                        <span>Total Revenue (Cash + Card + Online)</span>
                        <span className="font-mono tabular-nums">
                          {formatCurrency(metrics.totalRevenue)}
                        </span>
                      </div>
                    </div>

                    {/* Live Collection Summary Table (Exact Reference Format) */}
                    <div className="bg-white border border-[#c8bfb5] rounded-lg overflow-hidden shadow-xs">
                      <table className="w-full border-collapse text-[12px] text-[#1c1917]">
                        <thead>
                          <tr>
                            <th
                              colSpan={3}
                              className="py-2 px-3 text-center bg-[#fafafa] border-b border-[#d6d0c8]"
                            >
                              <div className="text-[15px] font-normal tracking-tight text-[#111111]">
                                Collection Summary
                              </div>
                            </th>
                          </tr>
                          <tr className="bg-[#f7f7f7] border-b border-[#d6d0c8]">
                            <th className="py-1.5 px-2.5 text-left font-bold text-[#18181b] border-r border-[#d6d0c8]">
                              Payment Mode
                            </th>
                            <th className="py-1.5 px-2.5 text-left font-bold text-[#18181b] border-r border-[#d6d0c8]">
                              Income
                            </th>
                            <th className="py-1.5 px-2.5 text-left font-bold text-[#18181b]">
                              Collected/Paid
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {liveCollectionRows.map((row, idx) => (
                            <tr
                              key={row.label}
                              className={`border-b border-[#e2dcd4] ${
                                idx % 2 === 1 ? 'bg-[#fcfbfa]' : 'bg-white'
                              }`}
                            >
                              <td className="py-1.5 px-2.5 font-bold text-[#18181b] border-r border-[#e2dcd4]">
                                {row.label}
                              </td>
                              <td className="py-1.5 px-2.5 font-mono tabular-nums text-[#27272a] border-r border-[#e2dcd4]">
                                {formatCurrency(row.income)}
                              </td>
                              <td className="py-1.5 px-2.5 font-mono tabular-nums text-[#27272a]">
                                {formatCurrency(row.collected)}
                              </td>
                            </tr>
                          ))}
                          <tr className="border-b border-[#d6d0c8] bg-[#f8f6f3] font-bold">
                            <td className="py-1.5 px-2.5 text-[#111111] border-r border-[#d6d0c8]">
                              Total Collection
                            </td>
                            <td className="py-1.5 px-2.5 font-mono tabular-nums text-[#111111] border-r border-[#d6d0c8]">
                              {formatCurrency(metrics.totalRevenue)}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono tabular-nums text-[#111111]">
                              {formatCurrency(totalEodCollected)}
                            </td>
                          </tr>
                          <tr className="bg-white font-bold">
                            <td className="py-1.5 px-2.5 text-[#111111] border-r border-[#d6d0c8]">
                              Excess/Shortage
                            </td>
                            <td
                              className={`py-1.5 px-2.5 font-mono tabular-nums border-r border-[#d6d0c8] ${
                                cashVariance < 0
                                  ? 'text-[#8c2519]'
                                  : cashVariance > 0
                                  ? 'text-[#1e5c2e]'
                                  : 'text-[#18181b]'
                              }`}
                            >
                              {formatSignedVariance(cashVariance)}
                            </td>
                            <td className="py-1.5 px-2.5 text-[10.5px] font-semibold text-[#5b4332]">
                              {cashVariance < 0
                                ? 'Shortage'
                                : cashVariance > 0
                                ? 'Excess'
                                : 'Balanced'}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Closing Notes */}
                    <div>
                      <label
                        htmlFor="eod-notes"
                        className="block text-[11.5px] font-semibold text-[#553520] mb-1"
                      >
                        Variance / Closing Notes{' '}
                        {cashVariance !== 0 ? '(Required for variance)' : '(Optional)'}
                      </label>
                      <input
                        id="eod-notes"
                        type="text"
                        value={notes}
                        onChange={(e) => {
                          setNotes(e.target.value.slice(0, 120));
                          setValidationError(null);
                        }}
                        placeholder="e.g., Extra ₹10 from tip jar, drawer verified"
                        className="w-full h-8.5 px-2.5 rounded-lg border border-[#bca38a] bg-white text-[12px] text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                      />
                    </div>
                  </div>
                </div>

                {(validationError || alreadyClosedShift) && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#d99d91] bg-[#fcedea] px-3.5 py-2 text-[12px] font-semibold text-[#7a2518] flex items-center gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      {validationError ??
                        `Shift ${activeShift.id} is already closed. Duplicate EOD closure is blocked.`}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div>
                    {hasPermission(normalizeRbacRole(activeShift.role), 'shift:manage') &&
                      onQuickClockOut && (
                      <button
                        type="button"
                        onClick={() => {
                          onQuickClockOut();
                          onClose();
                        }}
                        className="text-[11.5px] font-semibold text-[#75553e] hover:text-[#3d2415] underline underline-offset-2 cursor-pointer"
                      >
                        Quick Logout ({formatStaffRole(activeShift.role)} · skip
                        cash count)
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="pos-tile h-10 px-4 rounded-lg text-[12.5px] font-semibold text-[#442818] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={alreadyClosedShift}
                      className={`h-10 px-4 rounded-lg text-[12.5px] font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                        alreadyClosedShift
                          ? 'bg-[#c5b19c] text-[#7a6351] cursor-not-allowed'
                          : 'bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] cursor-pointer'
                      }`}
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Confirm EOD Check-Out</span>
                    </button>
                  </div>
                </div>
              </form>
            )
          ) : (
            /* EOD History Log */
            <div>
              {eodReports.length === 0 ? (
                <div className="py-12 px-4 text-center border border-dashed border-[#c5ad96] rounded-lg bg-[#fbf7f1]">
                  <p className="text-[14.5px] font-semibold text-[#472a18]">
                    No EOD check-outs recorded yet
                  </p>
                  <p className="text-[12.5px] text-[#75553e] mt-1">
                    Completed End-of-Day check-out times, denomination counts,
                    and cash variances will appear here.
                  </p>
                </div>
              ) : (
                <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-[#f1e5d6] border-b border-[#d4bea6] text-[#573823] font-semibold">
                        <th className="py-2 px-3">User ID</th>
                        <th className="py-2 px-3">EOD Check-Out</th>
                        <th className="py-2 px-3 text-right">Cash Sales</th>
                        <th className="py-2 px-3 text-right">Card / Online</th>
                        <th className="py-2 px-3 text-right">Cash Variance</th>
                        <th className="py-2 px-3 text-right">Total Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e9dac8]">
                      {eodReports.map((rep) => {
                        const repOnline =
                          rep.onlineTotal ?? rep.giftCardTotal ?? 0;
                        return (
                          <tr
                            key={rep.id}
                            onClick={() => setSelectedHistoryId(rep.id)}
                            className="hover:bg-[#f3e6d6] transition-colors cursor-pointer"
                          >
                            <td className="py-2 px-3 font-mono font-bold text-[#2b180e]">
                              <div>{rep.employeeId}</div>
                              <div className="font-sans text-[10px] font-normal text-[#75553e]">
                                {rep.branchId} · #{rep.registerNumber} · {formatShiftDuration(rep.durationMs)}
                              </div>
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-[#4a301f]">
                              {formatTimestampWithSeconds(
                                new Date(rep.checkOutAt)
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-[#2b180e]">
                              {formatCurrency(rep.cashSales ?? 0)}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <div className="font-mono tabular-nums text-[#2b180e]">
                                {formatCurrency(rep.cardTotal)} /{' '}
                                {formatCurrency(repOnline)}
                              </div>
                              <div className="text-[10px] font-bold text-[#1f572d]">
                                Auto-Closed
                              </div>
                            </td>
                            <td
                              className={`py-2 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                                rep.cashVariance > 0
                                  ? 'text-[#245c34]'
                                  : rep.cashVariance < 0
                                  ? 'text-[#7f2d1e]'
                                  : 'text-[#5c3e2a]'
                              }`}
                            >
                              {rep.cashVariance > 0
                                ? `Extra +${formatCurrency(rep.cashVariance)}`
                                : rep.cashVariance < 0
                                ? `Short ${formatCurrency(rep.cashVariance)}`
                                : `Balanced ${formatCurrency(0)}`}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-[#2b180e]">
                              {formatCurrency(rep.totalRevenue)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#d5bfa7] bg-[#efe3d4] flex items-center justify-between gap-3">
          <span className="text-[11.5px] text-[#6d4c35]">
            Counts INR notes (₹500–₹10) &amp; coins (₹5–₹1) and logs Extra / Short
            cash variance per shift EOD
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
