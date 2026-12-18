import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Lock,
  Printer,
  Receipt,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  DEFAULT_BRAND_SETTINGS,
  calculateLineTotal,
  calculateOrderTotals,
  formatCurrency,
  formatPaymentTypeLabel,
  formatSignedCurrency,
  formatTimestamp,
  parseOrderTimestampMs,
  roundCurrency,
} from '../data/menuData';
import {
  ActiveShift,
  BrandSettings,
  CategoryConfig,
  EodReport,
  Order,
  PaymentType,
  StaffRole,
} from '../types/pos';
import { formatStaffRole } from './EmployeeShiftControl';

export type ReportPeriod = 'today' | 'weekly' | 'monthly' | 'custom';

interface SalesSummaryModalProps {
  storageKey: string;
  categories?: CategoryConfig[];
  defaultTaxPercent: number;
  refreshToken: number;
  brand?: BrandSettings;
  activeShift: ActiveShift | null;
  eodReports: EodReport[];
  onQuickManagerLogin: (employeeId: string, role: 'manager' | 'admin') => void;
  onRefresh: () => void;
  onSelectOrder: (orderNumber: number) => void;
  onClose: () => void;
}

interface CollectionRow {
  key: string;
  label: string;
  income: number;
  collected: number;
}

interface UserSummaryRow {
  userId: string;
  role: StaffRole | 'unassigned';
  ordersCount: number;
  income: number;
  collected: number;
  variance: number;
  eodCount: number;
}

interface OrderMetricRow {
  order: Order;
  timestampMs: number;
  userId: string;
  role: StaffRole | 'unassigned';
  subtotal: number;
  tax: number;
  discountAmount: number;
  total: number;
  collected: number;
  itemCount: number;
}

function toLocalDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateInputStart(dateStr: string): number {
  const parts = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    const fallback = new Date();
    fallback.setHours(0, 0, 0, 0);
    return fallback.getTime();
  }
  return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0).getTime();
}

function parseDateInputEnd(dateStr: string): number {
  const parts = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    const fallback = new Date();
    fallback.setHours(23, 59, 59, 999);
    return fallback.getTime();
  }
  return new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999).getTime();
}

function formatReadableDate(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function readOrdersFromStorage(storageKey: string): Order[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Order[]) : [];
  } catch {
    return [];
  }
}

function mapPaymentModeKey(paymentType: PaymentType): string {
  switch (paymentType) {
    case 'Cash':
      return 'Cash';
    case 'Nets':
      return 'Nets';
    case 'Cheque':
      return 'Cheque';
    case 'Kiosk':
      return 'Kiosk';
    case 'Card':
      return 'Visa/Master';
    case 'QR':
      return 'QR';
    case 'Gift Card':
      return 'Gift Card';
    default:
      return 'Cash';
  }
}

export function SalesSummaryModal({
  storageKey,
  categories = CATEGORIES,
  defaultTaxPercent,
  refreshToken,
  brand = DEFAULT_BRAND_SETTINGS,
  activeShift,
  eodReports,
  onQuickManagerLogin,
  onRefresh,
  onSelectOrder,
  onClose,
}: SalesSummaryModalProps) {
  const [period, setPeriod] = useState<ReportPeriod>('today');
  const [customFromDate, setCustomFromDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(1);
    return toLocalDateInputValue(d);
  });
  const [customToDate, setCustomToDate] = useState<string>(() =>
    toLocalDateInputValue(new Date())
  );
  const [selectedUserId, setSelectedUserId] = useState<string>('ALL');

  // Inline Manager / Admin gate login state
  const [gateRole, setGateRole] = useState<'manager' | 'admin'>('manager');
  const [gateId, setGateId] = useState<string>('MGR-01');

  const isAuthorized =
    activeShift !== null &&
    (activeShift.role === 'manager' || activeShift.role === 'admin');

  // Close on Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const rawOrders = useMemo(
    () => readOrdersFromStorage(storageKey),
    [storageKey, refreshToken]
  );

  // Compute exact inclusive timestamp range for the active report period
  const dateRange = useMemo(() => {
    const now = new Date();
    const endOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999
    ).getTime();

    if (period === 'today') {
      const startOfToday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        0,
        0,
        0,
        0
      ).getTime();
      return {
        startMs: startOfToday,
        endMs: endOfToday,
        title: 'Today',
        label: formatReadableDate(startOfToday),
      };
    }

    if (period === 'weekly') {
      const weekStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - 6,
        0,
        0,
        0,
        0
      ).getTime();
      return {
        startMs: weekStart,
        endMs: endOfToday,
        title: 'Weekly (Last 7 Days)',
        label: `${formatReadableDate(weekStart)} – ${formatReadableDate(endOfToday)}`,
      };
    }

    if (period === 'monthly') {
      const monthStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        1,
        0,
        0,
        0,
        0
      ).getTime();
      return {
        startMs: monthStart,
        endMs: endOfToday,
        title: 'Monthly',
        label: `${formatReadableDate(monthStart)} – ${formatReadableDate(endOfToday)}`,
      };
    }

    const startMs = parseDateInputStart(customFromDate);
    const endMs = parseDateInputEnd(customToDate);
    const safeStart = Math.min(startMs, endMs);
    const safeEnd = Math.max(startMs, endMs);
    return {
      startMs: safeStart,
      endMs: safeEnd,
      title: 'Custom Range',
      label: `${formatReadableDate(safeStart)} – ${formatReadableDate(safeEnd)}`,
    };
  }, [period, customFromDate, customToDate]);

  // Pre-compute all completed orders with timestamps & user attribution
  const allCompletedRows = useMemo<OrderMetricRow[]>(() => {
    return rawOrders
      .filter((order) => order.status === 'completed' && order.items.length > 0)
      .map((order) => {
        const totals = calculateOrderTotals(
          order.items,
          order.paidInput,
          order.taxRatePercent ?? defaultTaxPercent,
          order.discountPercent ?? 0,
          order.serviceChargePercent ?? 0
        );
        const timestampMs = parseOrderTimestampMs(order);
        const userId = order.employeeId?.trim() || 'UNASSIGNED';
        const role: StaffRole | 'unassigned' = order.employeeRole ?? 'unassigned';
        // For cash orders, order-level collected matches order total (cash over/short is tracked via EOD counts);
        // for non-cash tenders, use explicitly entered paid amount if provided, otherwise exact order total.
        const collected =
          order.paymentType === 'Cash'
            ? totals.total
            : order.paidInput.trim() !== '' && totals.paid > 0
            ? totals.paid
            : totals.total;

        return {
          order,
          timestampMs,
          userId,
          role,
          subtotal: totals.subtotal,
          tax: totals.tax,
          discountAmount: totals.discountAmount,
          total: totals.total,
          collected,
          itemCount: order.items.length,
        };
      })
      .sort((a, b) => b.timestampMs - a.timestampMs);
  }, [rawOrders, defaultTaxPercent]);

  // Filter completed orders & EOD reports by selected date range
  const periodOrders = useMemo(
    () =>
      allCompletedRows.filter(
        (row) =>
          row.timestampMs >= dateRange.startMs &&
          row.timestampMs <= dateRange.endMs
      ),
    [allCompletedRows, dateRange.startMs, dateRange.endMs]
  );

  const periodEodReports = useMemo(
    () =>
      eodReports.filter(
        (rep) =>
          rep.checkOutAt >= dateRange.startMs &&
          rep.checkOutAt <= dateRange.endMs
      ),
    [eodReports, dateRange.startMs, dateRange.endMs]
  );

  // Build available user list across period orders, EOD reports, and active shift
  const userSummaryRows = useMemo<UserSummaryRow[]>(() => {
    const map = new Map<string, UserSummaryRow>();

    const ensureUser = (userId: string, role: StaffRole | 'unassigned') => {
      const existing = map.get(userId);
      if (existing) {
        if (existing.role === 'unassigned' && role !== 'unassigned') {
          existing.role = role;
        }
        return existing;
      }
      const created: UserSummaryRow = {
        userId,
        role,
        ordersCount: 0,
        income: 0,
        collected: 0,
        variance: 0,
        eodCount: 0,
      };
      map.set(userId, created);
      return created;
    };

    for (const row of periodOrders) {
      const entry = ensureUser(row.userId, row.role);
      entry.ordersCount += 1;
      entry.income = roundCurrency(entry.income + row.total);
      entry.collected = roundCurrency(entry.collected + row.collected);
    }

    for (const rep of periodEodReports) {
      const uid = rep.employeeId?.trim() || 'UNASSIGNED';
      const entry = ensureUser(uid, rep.role ?? 'staff');
      entry.eodCount += 1;
      entry.collected = roundCurrency(entry.collected + rep.cashVariance);
    }

    for (const entry of map.values()) {
      entry.variance = roundCurrency(entry.collected - entry.income);
    }

    return Array.from(map.values()).sort((a, b) => b.income - a.income);
  }, [periodOrders, periodEodReports]);

  // All selectable users across all time (so manager can also check a user with 0 sales in period)
  const availableUserIds = useMemo(() => {
    const set = new Set<string>();
    for (const row of userSummaryRows) set.add(row.userId);
    for (const row of allCompletedRows) set.add(row.userId);
    for (const rep of eodReports) {
      if (rep.employeeId?.trim()) set.add(rep.employeeId.trim());
    }
    if (activeShift?.employeeId) set.add(activeShift.employeeId);
    return Array.from(set).sort();
  }, [userSummaryRows, allCompletedRows, eodReports, activeShift]);

  // Filtered orders & EOD reports for the selected user (or All Users)
  const scopedOrders = useMemo(() => {
    if (selectedUserId === 'ALL') return periodOrders;
    return periodOrders.filter((row) => row.userId === selectedUserId);
  }, [periodOrders, selectedUserId]);

  const scopedEodReports = useMemo(() => {
    if (selectedUserId === 'ALL') return periodEodReports;
    return periodEodReports.filter(
      (rep) => (rep.employeeId?.trim() || 'UNASSIGNED') === selectedUserId
    );
  }, [periodEodReports, selectedUserId]);

  // Build Collection Summary rows matching the exact reference format
  const collectionSummary = useMemo(() => {
    const modeMap = new Map<string, { income: number; collected: number }>();
    const coreModes = [
      'Cash',
      'Nets',
      'Cheque',
      'Kiosk',
      'Visa/Master',
      'QR',
      'Gift Card',
      'Refund by Cheque',
    ];
    for (const m of coreModes) {
      modeMap.set(m, { income: 0, collected: 0 });
    }

    for (const row of scopedOrders) {
      const key = mapPaymentModeKey(row.order.paymentType);
      const current = modeMap.get(key) ?? { income: 0, collected: 0 };
      current.income = roundCurrency(current.income + row.total);
      current.collected = roundCurrency(current.collected + row.collected);
      modeMap.set(key, current);
    }

    // Apply EOD cash drawer over/short variance to Cash Collected/Paid
    const totalEodCashVariance = roundCurrency(
      scopedEodReports.reduce((sum, rep) => sum + rep.cashVariance, 0)
    );
    const cashBucket = modeMap.get('Cash')!;
    cashBucket.collected = roundCurrency(
      cashBucket.collected + totalEodCashVariance
    );

    const giftCardBucket = modeMap.get('Gift Card')!;
    const includeGiftCard =
      giftCardBucket.income > 0 || giftCardBucket.collected > 0;

    const orderedKeys = [
      'Cash',
      'Nets',
      'Cheque',
      'Kiosk',
      'Visa/Master',
      'QR',
      ...(includeGiftCard ? ['Gift Card'] : []),
      'Refund by Cheque',
    ];

    const rows: CollectionRow[] = orderedKeys.map((key) => {
      const bucket = modeMap.get(key) ?? { income: 0, collected: 0 };
      return {
        key,
        label: key,
        income: bucket.income,
        collected: bucket.collected,
      };
    });

    const totalIncome = roundCurrency(
      rows.reduce((sum, r) => sum + r.income, 0)
    );
    const totalCollected = roundCurrency(
      rows.reduce((sum, r) => sum + r.collected, 0)
    );
    const excessShortage = roundCurrency(totalCollected - totalIncome);

    const cashIncome = modeMap.get('Cash')?.income ?? 0;
    const cardIncome = modeMap.get('Visa/Master')?.income ?? 0;
    const onlineIncome = roundCurrency(
      (modeMap.get('Nets')?.income ?? 0) +
        (modeMap.get('Cheque')?.income ?? 0) +
        (modeMap.get('Kiosk')?.income ?? 0) +
        (modeMap.get('QR')?.income ?? 0) +
        (modeMap.get('Gift Card')?.income ?? 0)
    );

    return {
      rows,
      cashIncome,
      cardIncome,
      onlineIncome,
      totalIncome,
      totalCollected,
      excessShortage,
      eodCount: scopedEodReports.length,
    };
  }, [scopedOrders, scopedEodReports]);

  // Additional KPI & Category summary metrics for the filtered scope
  const kpiSummary = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    let discounts = 0;
    let itemsSold = 0;
    const categoryMap = new Map<
      string,
      { label: string; quantity: number; revenue: number }
    >();

    for (const row of scopedOrders) {
      subtotal = roundCurrency(subtotal + row.subtotal);
      tax = roundCurrency(tax + row.tax);
      discounts = roundCurrency(discounts + row.discountAmount);
      itemsSold += row.itemCount;

      for (const item of row.order.items) {
        const lineRev = calculateLineTotal(item);
        const catLabel =
          categories.find((c) => c.id === item.category)?.label ??
          item.category;
        const existing = categoryMap.get(item.category);
        if (existing) {
          existing.quantity += 1;
          existing.revenue = roundCurrency(existing.revenue + lineRev);
        } else {
          categoryMap.set(item.category, {
            label: catLabel,
            quantity: 1,
            revenue: lineRev,
          });
        }
      }
    }

    const avgOrder =
      scopedOrders.length > 0
        ? roundCurrency(collectionSummary.totalIncome / scopedOrders.length)
        : 0;

    const topCategories = Array.from(categoryMap.entries())
      .map(([id, data]) => ({ id, ...data }))
      .sort((a, b) => b.revenue - a.revenue);

    return {
      subtotal,
      tax,
      discounts,
      itemsSold,
      avgOrder,
      topCategories,
    };
  }, [scopedOrders, categories, collectionSummary.totalIncome]);

  const handleGateLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = gateId.trim().toUpperCase();
    if (!cleaned) return;
    onQuickManagerLogin(cleaned, gateRole);
  };

  const handlePrintReport = () => {
    window.print();
  };

  const openOrdersCount = rawOrders.filter(
    (o) => o.status === 'open' && o.items.length > 0
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#23140b]/55 backdrop-blur-[2px] p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sales-summary-title"
      onClick={onClose}
    >
      <div
        className="bg-[#f7f1e8] border border-[#b5977a] rounded-xl shadow-2xl w-full max-w-[960px] max-h-[92vh] flex flex-col overflow-hidden text-[#3d2415]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-3.5 border-b border-[#d5bfa7] bg-[#efe3d4]">
          <div className="flex items-center gap-2.5 min-w-0">
            <BarChart3
              className="w-5 h-5 text-[#5c3620] shrink-0"
              strokeWidth={2.2}
            />
            <div className="min-w-0">
              <h2
                id="sales-summary-title"
                className="text-[16px] sm:text-[17px] font-bold text-[#3c2314] leading-tight truncate"
              >
                Sales &amp; Collection Summary Report
              </h2>
              <p className="text-[11.5px] sm:text-[12px] text-[#6d4c35] mt-0.5 truncate">
                {brand.storeName} · Manager &amp; Super Admin Reporting
                {activeShift && (
                  <>
                    {' '}
                    · Signed in as{' '}
                    <span className="font-mono font-semibold text-[#3c2314]">
                      {activeShift.employeeId}
                    </span>{' '}
                    ({formatStaffRole(activeShift.role)})
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {isAuthorized && (
              <>
                <button
                  type="button"
                  onClick={handlePrintReport}
                  className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Print Report</span>
                  <span className="sm:hidden">Print</span>
                </button>
                <button
                  type="button"
                  onClick={onRefresh}
                  title="Reload latest sales from register storage"
                  className="pos-tile px-2.5 py-1.5 rounded-lg text-[12px] font-semibold text-[#472918] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sales summary"
              className="p-1.5 rounded-lg text-[#5c3a25] hover:bg-[#e2ceb7] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {!isAuthorized ? (
          /* Manager / Admin Access Gate */
          <div className="p-6 sm:p-10 flex-1 overflow-y-auto pos-scroll flex items-center justify-center">
            <div className="w-full max-w-[440px] bg-[#fbf7f1] border border-[#c3a688] rounded-xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#ead8c2] border border-[#c8ab8c] flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5 text-[#5c3620]" />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-[#3b2214]">
                    Manager or Super Admin Access Required
                  </h3>
                  <p className="text-[12.5px] text-[#6d4c35] mt-1 leading-relaxed">
                    {activeShift
                      ? `Currently signed in as ${activeShift.employeeId} (Staff). Only Manager and Super Admin accounts can access Today, Weekly, Monthly, Custom, and User-Wise Collection Summary reports.`
                      : 'Sign in with a Manager or Super Admin ID below to view Today, Weekly, Monthly, Custom Date, and User-Wise Collection Summary reports.'}
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleGateLoginSubmit}
                className="space-y-3 pt-2 border-t border-[#e3d3c0]"
              >
                <div>
                  <span className="block text-[11.5px] font-semibold text-[#5a3b26] mb-1.5">
                    Select Authorized Role
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setGateRole('manager');
                        if (!gateId.trim() || gateId === 'ADM-01') {
                          setGateId('MGR-01');
                        }
                      }}
                      className={`h-9 rounded-lg text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        gateRole === 'manager'
                          ? 'pos-tile-active text-[#3a2113]'
                          : 'pos-tile text-[#5c3a25]'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Manager</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGateRole('admin');
                        if (!gateId.trim() || gateId === 'MGR-01') {
                          setGateId('ADM-01');
                        }
                      }}
                      className={`h-9 rounded-lg text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        gateRole === 'admin'
                          ? 'pos-tile-active text-[#3a2113]'
                          : 'pos-tile text-[#5c3a25]'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Super Admin</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="report-gate-id"
                    className="block text-[11.5px] font-semibold text-[#5a3b26] mb-1"
                  >
                    {gateRole === 'admin' ? 'Super Admin ID' : 'Manager ID'}
                  </label>
                  <input
                    id="report-gate-id"
                    type="text"
                    value={gateId}
                    onChange={(e) => setGateId(e.target.value)}
                    placeholder={gateRole === 'admin' ? 'ADM-01' : 'MGR-01'}
                    className="w-full h-10 px-3 rounded-lg border border-[#c2a78b] bg-white font-mono text-[13.5px] font-semibold text-[#2b180e] uppercase focus:outline-none focus:border-[#6f4427]"
                    autoFocus
                  />
                  <p className="mt-1 text-[11px] text-[#7c5b43]">
                    No opening cash float required for Manager or Super Admin
                    login.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="pos-tile h-9 px-3.5 rounded-lg text-[12.5px] font-semibold text-[#472918] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12.5px] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>
                      Sign In as{' '}
                      {gateRole === 'admin' ? 'Super Admin' : 'Manager'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : (
          /* Authorized Manager & Admin Report Dashboard */
          <div className="p-4 sm:p-5 overflow-y-auto pos-scroll space-y-4 flex-1">
            {/* Filter Toolbar: Period Selector + Custom Date Pickers + User-Wise Filter */}
            <div className="bg-[#fbf7f1] border border-[#c5ab8e] rounded-xl p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                {/* Period Tabs */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-bold uppercase tracking-wider text-[#6d4c35] mr-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Period:</span>
                  </span>
                  {(
                    [
                      { id: 'today', label: 'Today' },
                      { id: 'weekly', label: 'Weekly' },
                      { id: 'monthly', label: 'Monthly' },
                      { id: 'custom', label: 'Custom Date' },
                    ] as const
                  ).map((tab) => {
                    const active = period === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPeriod(tab.id)}
                        aria-pressed={active}
                        className={`h-8 px-3 rounded-lg text-[12px] font-bold cursor-pointer whitespace-nowrap ${
                          active
                            ? 'pos-tile-active text-[#3a2113]'
                            : 'pos-tile text-[#5c3a25]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* User-Wise Filter Dropdown */}
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="sales-user-filter"
                    className="inline-flex items-center gap-1 text-[11.5px] font-bold uppercase tracking-wider text-[#6d4c35] whitespace-nowrap"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>User:</span>
                  </label>
                  <select
                    id="sales-user-filter"
                    value={selectedUserId}
                    onChange={(e) => setSelectedUserId(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-[#c2a78b] bg-white text-[12.5px] font-semibold text-[#2b180e] focus:outline-none focus:border-[#6f4427] cursor-pointer min-w-[140px]"
                  >
                    <option value="ALL">
                      All Users ({availableUserIds.length})
                    </option>
                    {availableUserIds.map((uid) => (
                      <option key={uid} value={uid}>
                        {uid === 'UNASSIGNED' ? 'Unassigned Orders' : uid}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Custom From -> To Date Inputs */}
              {period === 'custom' && (
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#e5d5c3]">
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="report-from-date"
                      className="text-[12px] font-semibold text-[#5a3b26]"
                    >
                      From Date
                    </label>
                    <input
                      id="report-from-date"
                      type="date"
                      value={customFromDate}
                      onChange={(e) => setCustomFromDate(e.target.value)}
                      className="h-8 px-2.5 rounded-lg border border-[#c2a78b] bg-white font-mono text-[12px] text-[#2b180e] focus:outline-none focus:border-[#6f4427]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="report-to-date"
                      className="text-[12px] font-semibold text-[#5a3b26]"
                    >
                      To Date
                    </label>
                    <input
                      id="report-to-date"
                      type="date"
                      value={customToDate}
                      onChange={(e) => setCustomToDate(e.target.value)}
                      className="h-8 px-2.5 rounded-lg border border-[#c2a78b] bg-white font-mono text-[12px] text-[#2b180e] focus:outline-none focus:border-[#6f4427]"
                    />
                  </div>
                </div>
              )}

              {/* Active Scope Summary Line */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#6d4c35] pt-1 border-t border-[#ece0d1]">
                <span>
                  Showing{' '}
                  <strong className="text-[#3a2113]">{dateRange.title}</strong>{' '}
                  ({dateRange.label}) ·{' '}
                  <strong className="text-[#3a2113]">
                    {selectedUserId === 'ALL'
                      ? 'All Users'
                      : `User ${selectedUserId}`}
                  </strong>
                </span>
                <span className="font-mono tabular-nums">
                  {scopedOrders.length} completed{' '}
                  {scopedOrders.length === 1 ? 'order' : 'orders'}
                  {collectionSummary.eodCount > 0 &&
                    ` · ${collectionSummary.eodCount} EOD count${
                      collectionSummary.eodCount === 1 ? '' : 's'
                    }`}
                </span>
              </div>
            </div>

            {/* Printable Report Core: Collection Summary (Exact Reference Layout) + User-Wise Breakdown */}
            <div
              id="printable-sales-report"
              className="space-y-4"
            >
              {/* Print-Only Header */}
              <div className="hidden print:block text-center border-b border-gray-300 pb-3 mb-3">
                <div className="text-[18px] font-bold text-black">
                  {brand.storeName}
                </div>
                <div className="text-[12px] text-gray-700">
                  Sales &amp; Collection Summary · {dateRange.title} (
                  {dateRange.label}) ·{' '}
                  {selectedUserId === 'ALL'
                    ? 'All Users'
                    : `User: ${selectedUserId}`}
                </div>
                <div className="text-[11px] text-gray-500 mt-0.5">
                  Generated {formatTimestamp(new Date())} by{' '}
                  {activeShift.employeeId} ({formatStaffRole(activeShift.role)})
                </div>
              </div>

              {/* Revenue Addition Formula Strip: Cash Sales + Card Sales + Online Sales = Total Revenue */}
              <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] overflow-hidden">
                <div className="px-3.5 py-2 bg-[#f1e5d6] border-b border-[#d4bea6] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-bold text-[#442818]">
                    Revenue Addition (Cash Sales + Card Sales + Online Sales)
                  </span>
                  <span className="text-[11px] font-semibold text-[#1f572d]">
                    Card &amp; Online EOD Auto-Closed · Cash Variance Reconciled
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#e2d2bf]">
                  <div className="px-3.5 py-2.5">
                    <p className="text-[11px] font-medium text-[#6f4f38]">
                      Cash Sales
                    </p>
                    <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-[#2b180e]">
                      {formatCurrency(collectionSummary.cashIncome)}
                    </p>
                  </div>
                  <div className="px-3.5 py-2.5">
                    <p className="text-[11px] font-medium text-[#6f4f38]">
                      + Card Sales (Visa/Master)
                    </p>
                    <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-[#2b180e]">
                      {formatCurrency(collectionSummary.cardIncome)}
                    </p>
                  </div>
                  <div className="px-3.5 py-2.5">
                    <p className="text-[11px] font-medium text-[#6f4f38]">
                      + Online Sales (Nets/QR/Other)
                    </p>
                    <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-[#2b180e]">
                      {formatCurrency(collectionSummary.onlineIncome)}
                    </p>
                  </div>
                  <div className="px-3.5 py-2.5 bg-[#f5ece0]">
                    <p className="text-[11px] font-bold text-[#442818]">
                      = Total Revenue
                    </p>
                    <p className="mt-0.5 font-mono text-[17px] font-extrabold tabular-nums text-[#2b180e]">
                      {formatCurrency(collectionSummary.totalIncome)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Two-Column Core: Reference Collection Summary Table + User-Wise Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1.15fr] gap-4 items-start">
                {/* LEFT: Exact Collection Summary Ledger Table (matches reference attachment) */}
                <div className="bg-white border border-[#c8bfb5] rounded-lg overflow-hidden shadow-xs">
                  <table className="w-full border-collapse text-[13px] text-[#1c1917]">
                    <thead>
                      <tr>
                        <th
                          colSpan={3}
                          className="py-3.5 px-4 text-center bg-[#fafafa] border-b border-[#d6d0c8]"
                        >
                          <div className="text-[20px] font-normal tracking-tight text-[#111111]">
                            Collection Summary
                          </div>
                          <div className="text-[11px] font-medium text-[#6d5949] mt-0.5">
                            {dateRange.title} ·{' '}
                            {selectedUserId === 'ALL'
                              ? 'All Users'
                              : `User: ${selectedUserId}`}
                          </div>
                        </th>
                      </tr>
                      <tr className="bg-[#f7f7f7] border-b border-[#d6d0c8]">
                        <th className="py-2.5 px-3.5 text-left font-bold text-[#18181b] border-r border-[#d6d0c8]">
                          Payment Mode
                        </th>
                        <th className="py-2.5 px-3.5 text-left font-bold text-[#18181b] border-r border-[#d6d0c8]">
                          Income
                        </th>
                        <th className="py-2.5 px-3.5 text-left font-bold text-[#18181b]">
                          Collected/Paid
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {collectionSummary.rows.map((row, idx) => (
                        <tr
                          key={row.key}
                          className={`border-b border-[#e2dcd4] ${
                            idx % 2 === 1 ? 'bg-[#fcfbfa]' : 'bg-white'
                          }`}
                        >
                          <td className="py-2.5 px-3.5 font-bold text-[#18181b] border-r border-[#e2dcd4]">
                            {row.label}
                          </td>
                          <td className="py-2.5 px-3.5 font-mono tabular-nums text-[#27272a] border-r border-[#e2dcd4]">
                            {formatCurrency(row.income)}
                          </td>
                          <td className="py-2.5 px-3.5 font-mono tabular-nums text-[#27272a]">
                            {formatCurrency(row.collected)}
                          </td>
                        </tr>
                      ))}

                      {/* Total Collection Row */}
                      <tr className="border-b border-[#d6d0c8] bg-[#f8f6f3]">
                        <td className="py-2.5 px-3.5 font-bold text-[#111111] border-r border-[#d6d0c8]">
                          Total Collection
                        </td>
                        <td className="py-2.5 px-3.5 font-mono font-semibold tabular-nums text-[#111111] border-r border-[#d6d0c8]">
                          {formatCurrency(collectionSummary.totalIncome)}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono font-semibold tabular-nums text-[#111111]">
                          {formatCurrency(collectionSummary.totalCollected)}
                        </td>
                      </tr>

                      {/* Excess / Shortage Row */}
                      <tr className="bg-white">
                        <td className="py-2.5 px-3.5 font-bold text-[#111111] border-r border-[#d6d0c8]">
                          Excess/Shortage
                        </td>
                        <td
                          className={`py-2.5 px-3.5 font-mono font-bold tabular-nums border-r border-[#d6d0c8] ${
                            collectionSummary.excessShortage < 0
                              ? 'text-[#8c2519]'
                              : collectionSummary.excessShortage > 0
                              ? 'text-[#1e5c2e]'
                              : 'text-[#18181b]'
                          }`}
                        >
                          {formatSignedCurrency(
                            collectionSummary.excessShortage
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 text-[11.5px] font-semibold">
                          {collectionSummary.excessShortage < 0 ? (
                            <span className="inline-flex items-center gap-1 text-[#8c2519]">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>Shortage</span>
                            </span>
                          ) : collectionSummary.excessShortage > 0 ? (
                            <span className="inline-flex items-center gap-1 text-[#1e5c2e]">
                              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                              <span>Excess</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#3f5c3e]">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Balanced</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* RIGHT: User-Wise Report Breakdown + Period KPI Strip */}
                <div className="space-y-4">
                  {/* Compact KPI Summary Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 border border-[#bca38a] rounded-lg bg-[#fbf7f1] divide-y sm:divide-y-0 sm:divide-x divide-[#d6c2ac]">
                    <div className="px-3 py-2.5">
                      <p className="text-[11px] font-medium text-[#6f4f38]">
                        Total Income
                      </p>
                      <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-[#2b180e]">
                        {formatCurrency(collectionSummary.totalIncome)}
                      </p>
                    </div>
                    <div className="px-3 py-2.5">
                      <p className="text-[11px] font-medium text-[#6f4f38]">
                        Orders
                      </p>
                      <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-[#2b180e]">
                        {scopedOrders.length}
                      </p>
                    </div>
                    <div className="px-3 py-2.5">
                      <p className="text-[11px] font-medium text-[#6f4f38]">
                        Avg Ticket
                      </p>
                      <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-[#2b180e]">
                        {formatCurrency(kpiSummary.avgOrder)}
                      </p>
                    </div>
                    <div className="px-3 py-2.5">
                      <p className="text-[11px] font-medium text-[#6f4f38]">
                        Items Sold
                      </p>
                      <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-[#2b180e]">
                        {kpiSummary.itemsSold}
                      </p>
                    </div>
                  </div>

                  {/* User-Wise Sales & Collection Table */}
                  <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-[#f1e5d6] border-b border-[#d4bea6] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-[#5c3620]" />
                        <h3 className="text-[12.5px] font-bold text-[#442818]">
                          User-Wise Sales &amp; Collection
                        </h3>
                      </div>
                      {selectedUserId !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => setSelectedUserId('ALL')}
                          className="text-[11px] font-bold text-[#6c3f21] underline underline-offset-2 hover:text-[#3b2010] cursor-pointer"
                        >
                          Show All Users
                        </button>
                      )}
                    </div>

                    {userSummaryRows.length === 0 ? (
                      <div className="p-5 text-center text-[12.5px] text-[#7c5d46]">
                        No completed user sales recorded in{' '}
                        <strong>{dateRange.title}</strong>.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-[12px]">
                          <thead>
                            <tr className="bg-[#f5ece0] border-b border-[#dcc7b0] text-[#5c3e2a]">
                              <th className="py-2 px-3 text-left font-bold">
                                User
                              </th>
                              <th className="py-2 px-2.5 text-right font-bold">
                                Orders
                              </th>
                              <th className="py-2 px-2.5 text-right font-bold">
                                Income
                              </th>
                              <th className="py-2 px-2.5 text-right font-bold">
                                Collected
                              </th>
                              <th className="py-2 px-3 text-right font-bold">
                                Variance
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#e8d9c7]">
                            {userSummaryRows.map((u) => {
                              const isSelected = selectedUserId === u.userId;
                              return (
                                <tr
                                  key={u.userId}
                                  onClick={() =>
                                    setSelectedUserId(
                                      isSelected ? 'ALL' : u.userId
                                    )
                                  }
                                  className={`cursor-pointer transition-colors ${
                                    isSelected
                                      ? 'bg-[#ebd7be]'
                                      : 'hover:bg-[#f4e8d9]'
                                  }`}
                                >
                                  <td className="py-2 px-3">
                                    <div className="font-mono font-bold text-[#2b180e]">
                                      {u.userId === 'UNASSIGNED'
                                        ? 'Unassigned'
                                        : u.userId}
                                    </div>
                                    <div className="text-[10.5px] text-[#75553e]">
                                      {u.role === 'unassigned'
                                        ? 'Register'
                                        : formatStaffRole(u.role)}
                                      {u.eodCount > 0 &&
                                        ` · ${u.eodCount} EOD`}
                                    </div>
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#3d2415]">
                                    {u.ordersCount}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#2b180e]">
                                    {formatCurrency(u.income)}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#2b180e]">
                                    {formatCurrency(u.collected)}
                                  </td>
                                  <td
                                    className={`py-2 px-3 text-right font-mono font-semibold tabular-nums ${
                                      u.variance < 0
                                        ? 'text-[#8c2519]'
                                        : u.variance > 0
                                        ? 'text-[#1e5c2e]'
                                        : 'text-[#5b4332]'
                                    }`}
                                  >
                                    {formatSignedCurrency(u.variance)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                    <div className="px-3 py-1.5 bg-[#f4eadc] border-t border-[#e0ccb6] text-[11px] text-[#6f4f38]">
                      Click any user row to filter the Collection Summary table
                      by that user.
                    </div>
                  </div>

                  {/* Top-Selling Categories */}
                  {kpiSummary.topCategories.length > 0 && (
                    <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] p-3.5">
                      <h3 className="text-[12.5px] font-bold text-[#442818] mb-2.5">
                        Top-Selling Categories
                      </h3>
                      <div className="space-y-2">
                        {kpiSummary.topCategories.slice(0, 5).map((cat) => {
                          const maxRev = kpiSummary.topCategories[0].revenue || 1;
                          const pct = Math.max(
                            4,
                            Math.round((cat.revenue / maxRev) * 100)
                          );
                          return (
                            <div key={cat.id} className="space-y-1">
                              <div className="flex items-center justify-between text-[12px]">
                                <span className="font-medium text-[#3d2415]">
                                  {cat.label}
                                  <span className="text-[#7c5c44] font-normal ml-1.5">
                                    ({cat.quantity})
                                  </span>
                                </span>
                                <span className="font-mono font-semibold tabular-nums text-[#2b180e]">
                                  {formatCurrency(cat.revenue)}
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-[#e9dccb] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#6f4328]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Completed Orders Log for Current Filter Scope */}
            <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] overflow-hidden">
              <div className="px-4 py-2.5 bg-[#f1e5d6] border-b border-[#d4bea6] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-[#5c3620]" />
                  <h3 className="text-[13px] font-bold text-[#442818]">
                    Completed Orders ({scopedOrders.length})
                  </h3>
                </div>
                <span className="text-[11.5px] text-[#6d4c35]">
                  Subtotal {formatCurrency(kpiSummary.subtotal)} · Tax{' '}
                  {formatCurrency(kpiSummary.tax)}
                  {kpiSummary.discounts > 0 &&
                    ` · Discounts -${formatCurrency(kpiSummary.discounts)}`}
                  {openOrdersCount > 0 && ` · ${openOrdersCount} open`}
                </span>
              </div>

              {scopedOrders.length === 0 ? (
                <div className="p-6 text-center text-[13px] text-[#7c5d46] space-y-2">
                  <p>
                    No completed orders match{' '}
                    <strong>{dateRange.title}</strong>
                    {selectedUserId !== 'ALL'
                      ? ` for user ${selectedUserId}`
                      : ''}
                    .
                  </p>
                  {period !== 'monthly' && allCompletedRows.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPeriod('monthly');
                        setSelectedUserId('ALL');
                      }}
                      className="pos-tile px-3 py-1.5 rounded-lg text-[12px] font-semibold text-[#472918] cursor-pointer"
                    >
                      View Monthly Report ({allCompletedRows.length} total orders)
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[12px]">
                    <thead>
                      <tr className="bg-[#f5ece0] border-b border-[#dcc7b0] text-[#5c3e2a]">
                        <th className="py-2 px-3 text-left font-bold">Order</th>
                        <th className="py-2 px-3 text-left font-bold">Date/Time</th>
                        <th className="py-2 px-3 text-left font-bold">User</th>
                        <th className="py-2 px-3 text-left font-bold">
                          Payment Mode
                        </th>
                        <th className="py-2 px-3 text-right font-bold">Items</th>
                        <th className="py-2 px-3 text-right font-bold">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e8d9c7]">
                      {scopedOrders.map((row) => (
                        <tr
                          key={row.order.orderNumber}
                          onClick={() => {
                            onSelectOrder(row.order.orderNumber);
                            onClose();
                          }}
                          className="hover:bg-[#f2e6d8] transition-colors cursor-pointer"
                        >
                          <td className="py-2 px-3 font-mono font-bold text-[#2b180e]">
                            #{row.order.orderNumber}
                            {row.order.customerName && (
                              <span className="block font-sans text-[10.5px] font-normal text-[#75553e]">
                                {row.order.customerName}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-[#5b4332]">
                            {row.order.createdAt}
                          </td>
                          <td className="py-2 px-3 font-mono font-semibold text-[#3d2415]">
                            {row.userId === 'UNASSIGNED'
                              ? 'Unassigned'
                              : row.userId}
                          </td>
                          <td className="py-2 px-3 text-[#3d2415]">
                            {formatPaymentTypeLabel(row.order.paymentType)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[#5b4332]">
                            {row.itemCount}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-[#2b180e]">
                            {formatCurrency(row.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#d5bfa7] bg-[#efe3d4] flex items-center justify-between gap-2 text-[12px] text-[#6d4c35]">
          <span>
            {isAuthorized
              ? 'Click any completed order row to inspect its receipt on the register.'
              : 'Manager & Admin login required to view financial summaries.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="pos-tile px-4 py-1.5 rounded-lg font-semibold text-[#442818] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
