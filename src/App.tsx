import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Coffee,
  Coins,
  CreditCard,
  Pencil,
  Plus,
  Receipt,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ADD_INS,
  CATEGORIES,
  DEFAULT_ACTIVE_CURRENCY,
  DEFAULT_BRAND_SETTINGS,
  DEFAULT_CURRENCIES,
  DEFAULT_CURRENCY_ID,
  DEFAULT_REGISTER_NUMBER,
  DEFAULT_TAX_PERCENT,
  INITIAL_CUSTOMERS,
  INITIAL_ORDERS,
  MENU_ITEMS,
  calculateOrderTotals,
  formatCurrency,
  formatTimestamp,
  formatTimestampWithSeconds,
  roundCurrency,
  setActiveCurrencyConfig,
} from './data/menuData';
import {
  addMoney,
  clampPrecision,
  multiplyMoney,
  subtractMoney,
} from './domain/finance';
import {
  completeOrderWithPayment,
  createOrderAuditEntry,
  derivePaymentStatus,
  isOrderLocked,
  recordReceiptPrint,
  refundCompletedOrder,
  voidOrCancelOrder,
} from './domain/orders';
import {
  DEFAULT_BRANCH_ID,
  closeShiftEod,
  isShiftClosed,
  normalizeBranchId,
  normalizeRegisterNumber,
  startShiftRecord,
  validateShiftTransactionAccess,
} from './domain/eod';
import {
  AuthSession,
  EmployeeRecord,
  Permission,
  RbacRole,
  SecurityAuditAction,
  SecurityAuditEntry,
  authenticateEmployee,
  authorizeOperation,
  createDefaultEmployees,
  createSecurityAuditEntry,
  hasPermission,
  manageEmployeeAccount,
  roleRequiresOpeningFloat,
  verifyAuthSession,
} from './domain/auth';
import {
  ActiveShift,
  AddInOption,
  BrandAnimationStyle,
  BrandSettings,
  CategoryConfig,
  CategoryId,
  CompletedShift,
  CurrencyConfig,
  CustomerOrderRecord,
  CustomerProfile,
  EodReport,
  HomeScreenTheme,
  MenuItem,
  ModifierType,
  Order,
  OrderAuditEntry,
  OrderLineItem,
  OrderLocation,
  PaymentType,
  ProductSize,
  StaffRole,
} from './types/pos';
import {
  AddInArtwork,
  CategoryIcon,
  FreddersEmblem,
  ProductArtwork,
} from './components/PosIcons';
import { AnimatedBrandTitle } from './components/AnimatedBrandTitle';
import { ThermalReceipt } from './components/ThermalReceipt';
import { OrderSummaryPanel } from './components/OrderSummaryPanel';
import { PrintReceiptModal } from './components/PrintReceiptModal';
import { SalesSummaryModal } from './components/SalesSummaryModal';
import {
  EmployeeShiftControl,
  formatShiftDuration,
  formatStaffRole,
} from './components/EmployeeShiftControl';
import {
  CategoryDraft,
  MenuItemDraft,
  MenuManagerModal,
} from './components/MenuManagerModal';
import {
  CompleteEodPayload,
  EodCheckoutModal,
} from './components/EodCheckoutModal';
import { BrandSettingsModal } from './components/BrandSettingsModal';
import {
  CurrencyDraft,
  CurrencySettingsModal,
} from './components/CurrencySettingsModal';
import { OpeningFloatModal } from './components/OpeningFloatModal';
import { AuthorizationOverrideModal } from './components/AuthorizationOverrideModal';
import { StaffSecurityModal } from './components/StaffSecurityModal';
import { playPrintReceiptSound } from './utils/posSound';

const STORAGE_KEY = 'fredders_coffee_pos_orders_v1';
const TAX_STORAGE_KEY = 'fredders_coffee_pos_tax_percent_v1';
const CATEGORIES_STORAGE_KEY = 'fredders_coffee_pos_categories_v1';
const MENU_ITEMS_STORAGE_KEY = 'fredders_coffee_pos_menu_items_v1';
const ACTIVE_SHIFT_KEY = 'fredders_coffee_pos_active_shift_v1';
const SHIFT_LOG_KEY = 'fredders_coffee_pos_shift_log_v1';
const EOD_REPORTS_KEY = 'fredders_coffee_pos_eod_reports_v1';
const BRAND_STORAGE_KEY = 'thangam_coffee_pos_brand_v1';
const CUSTOMERS_STORAGE_KEY = 'thangam_coffee_pos_customers_v1';
const CURRENCIES_STORAGE_KEY = 'thangam_coffee_pos_currencies_v1';
const ACTIVE_CURRENCY_STORAGE_KEY = 'thangam_coffee_pos_active_currency_v1';
const ORDER_AUDIT_STORAGE_KEY = 'thangam_pos_v2_order_audit_v1';
const EMPLOYEES_STORAGE_KEY = 'thangam_pos_v2_employees_v1';
const AUTH_SESSION_STORAGE_KEY = 'thangam_pos_v2_auth_session_v1';
const SECURITY_AUDIT_STORAGE_KEY = 'thangam_pos_v2_security_audit_v1';
const MODIFIERS: ModifierType[] = ['No', 'Add', 'Lite', 'Extra'];
const SIZES: ProductSize[] = ['Small', 'Medium', 'Large'];
type MobilePosTab = 'menu' | 'customize' | 'receipt' | 'checkout';

const HOME_THEME_BACKGROUNDS: Record<HomeScreenTheme, string> = {
  'warm-latte': 'from-[#f8f2e9] via-[#f4ece0] to-[#ece1d1]',
  'espresso-cream': 'from-[#efe0cc] via-[#e6d1b6] to-[#dcc2a2]',
  'matcha-sage': 'from-[#f2f5ed] via-[#e7eee0] to-[#dce6d3]',
  'clean-ivory': 'from-[#ffffff] via-[#faf8f5] to-[#f2eee8]',
  'cocoa-roast': 'from-[#e7d6c5] via-[#dec6b0] to-[#d2b59b]',
};

function loadSavedTaxPercent(): number {
  try {
    const raw = localStorage.getItem(TAX_STORAGE_KEY);
    if (raw === null) return DEFAULT_TAX_PERCENT;
    const parsed = Number.parseFloat(raw);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
      return parsed;
    }
  } catch {
    // Fallback to default tax rate
  }
  return DEFAULT_TAX_PERCENT;
}

function loadSavedOrders(): Order[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_ORDERS;
    const parsed = JSON.parse(raw) as Order[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      // Upgrade untouched legacy 2023 seed orders so Today/Weekly/Monthly user-wise reports show live data
      const allLegacySeed = parsed.every(
        (o) =>
          typeof o.createdAt === 'string' &&
          o.createdAt.startsWith('7/4/2023') &&
          !o.employeeId
      );
      if (allLegacySeed) {
        return INITIAL_ORDERS;
      }
      return parsed.map((o) =>
        o.status === 'open' &&
        o.paymentStatus === 'paid' &&
        !(o.paymentTransactions?.some((tx) => tx.status === 'captured'))
          ? { ...o, paymentStatus: undefined }
          : o
      );
    }
  } catch {
    // Fallback to initial seeded orders if storage is unavailable
  }
  return INITIAL_ORDERS;
}

function loadSavedCategories(): CategoryConfig[] {
  try {
    const raw = localStorage.getItem(CATEGORIES_STORAGE_KEY);
    if (!raw) return CATEGORIES;
    const parsed = JSON.parse(raw) as CategoryConfig[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Fallback to built-in categories
  }
  return CATEGORIES;
}

function loadSavedMenuItems(): MenuItem[] {
  try {
    const raw = localStorage.getItem(MENU_ITEMS_STORAGE_KEY);
    if (!raw) return MENU_ITEMS;
    const parsed = JSON.parse(raw) as MenuItem[];
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fallback to built-in menu catalog
  }
  return MENU_ITEMS;
}

function slugifyId(label: string): string {
  const base = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'item';
}

function loadActiveShift(): ActiveShift | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SHIFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveShift>;
    if (
      parsed &&
      typeof parsed.employeeId === 'string' &&
      parsed.employeeId.trim() !== '' &&
      typeof parsed.clockInAt === 'number' &&
      Number.isFinite(parsed.clockInAt)
    ) {
      if (parsed.status === 'closed') return null;
      const role: StaffRole =
        parsed.role === 'admin' ||
        parsed.role === 'manager' ||
        parsed.role === 'staff'
          ? parsed.role
          : 'staff';
      const openingFloat =
        typeof parsed.openingFloat === 'number' &&
        Number.isFinite(parsed.openingFloat) &&
        parsed.openingFloat >= 0
          ? parsed.openingFloat
          : undefined;
      return {
        id:
          typeof parsed.id === 'string' && parsed.id.trim()
            ? parsed.id
            : `shift-${parsed.clockInAt}`,
        branchId: normalizeBranchId(parsed.branchId ?? DEFAULT_BRANCH_ID),
        registerNumber: normalizeRegisterNumber(
          parsed.registerNumber ?? DEFAULT_REGISTER_NUMBER
        ),
        employeeId: parsed.employeeId,
        role,
        clockInAt: parsed.clockInAt,
        openingFloat,
        status: 'open',
      };
    }
  } catch {
    // Ignore storage read issues
  }
  return null;
}

function loadShiftLog(): CompletedShift[] {
  try {
    const raw = localStorage.getItem(SHIFT_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Partial<CompletedShift>[]).map((s, idx) => ({
      id: typeof s.id === 'string' && s.id ? s.id : `shift-legacy-${idx}`,
      branchId: normalizeBranchId(s.branchId ?? DEFAULT_BRANCH_ID),
      registerNumber: normalizeRegisterNumber(
        s.registerNumber ?? DEFAULT_REGISTER_NUMBER
      ),
      employeeId: s.employeeId ?? 'UNKNOWN',
      role: s.role,
      clockInAt: typeof s.clockInAt === 'number' ? s.clockInAt : 0,
      clockOutAt: typeof s.clockOutAt === 'number' ? s.clockOutAt : 0,
      durationMs: typeof s.durationMs === 'number' ? s.durationMs : 0,
      openingFloat: s.openingFloat,
      status: s.status ?? 'closed',
      eodClosed: s.eodClosed,
      eodReportId: s.eodReportId,
    }));
  } catch {
    return [];
  }
}

function loadEodReports(): EodReport[] {
  try {
    const raw = localStorage.getItem(EOD_REPORTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Partial<EodReport>[]).map((r, idx) => ({
      ...(r as EodReport),
      id: typeof r.id === 'string' && r.id ? r.id : `eod-legacy-${idx}`,
      branchId: normalizeBranchId(r.branchId ?? DEFAULT_BRANCH_ID),
      shiftId:
        typeof r.shiftId === 'string' && r.shiftId
          ? r.shiftId
          : `shift-legacy-${r.checkOutAt ?? idx}`,
      registerNumber: normalizeRegisterNumber(
        r.registerNumber ?? DEFAULT_REGISTER_NUMBER
      ),
    }));
  } catch {
    return [];
  }
}

function loadBrandSettings(): BrandSettings {
  try {
    const raw = localStorage.getItem(BRAND_STORAGE_KEY);
    if (!raw) return DEFAULT_BRAND_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<BrandSettings>;
    if (parsed && typeof parsed === 'object') {
      const rawTop =
        typeof parsed.logoTopText === 'string' && parsed.logoTopText.trim()
          ? parsed.logoTopText.trim()
          : DEFAULT_BRAND_SETTINGS.logoTopText;
      const rawStoreName =
        typeof parsed.storeName === 'string' && parsed.storeName.trim()
          ? parsed.storeName.trim()
          : DEFAULT_BRAND_SETTINGS.storeName;

      return {
        logoTopText: /^fredders$/i.test(rawTop)
          ? DEFAULT_BRAND_SETTINGS.logoTopText
          : rawTop,
        logoBottomText:
          typeof parsed.logoBottomText === 'string'
            ? parsed.logoBottomText
            : DEFAULT_BRAND_SETTINGS.logoBottomText,
        posTitle:
          typeof parsed.posTitle === 'string' && parsed.posTitle.trim()
            ? parsed.posTitle
            : DEFAULT_BRAND_SETTINGS.posTitle,
        storeName: /fredders/i.test(rawStoreName)
          ? rawStoreName.replace(/fredders/gi, 'Thangam')
          : rawStoreName,
        storeBranch:
          typeof parsed.storeBranch === 'string'
            ? parsed.storeBranch
            : DEFAULT_BRAND_SETTINGS.storeBranch,
        logoImageUrl:
          typeof parsed.logoImageUrl === 'string' && parsed.logoImageUrl.trim()
            ? parsed.logoImageUrl
            : undefined,
        emblemColor:
          typeof parsed.emblemColor === 'string' && parsed.emblemColor.trim()
            ? parsed.emblemColor
            : DEFAULT_BRAND_SETTINGS.emblemColor,
        titleAnimation:
          typeof parsed.titleAnimation === 'string' &&
          ['shimmer', 'float', 'wave', 'typewriter', 'pulse', 'marquee', 'none'].includes(
            parsed.titleAnimation
          )
            ? (parsed.titleAnimation as BrandAnimationStyle)
            : DEFAULT_BRAND_SETTINGS.titleAnimation,
        homeTheme:
          typeof parsed.homeTheme === 'string' &&
          [
            'warm-latte',
            'espresso-cream',
            'matcha-sage',
            'clean-ivory',
            'cocoa-roast',
          ].includes(parsed.homeTheme)
            ? (parsed.homeTheme as HomeScreenTheme)
            : DEFAULT_BRAND_SETTINGS.homeTheme,
        headerStyle:
          parsed.headerStyle === 'showcase' || parsed.headerStyle === 'classic'
            ? parsed.headerStyle
            : DEFAULT_BRAND_SETTINGS.headerStyle,
        showHomeBanner:
          typeof parsed.showHomeBanner === 'boolean'
            ? parsed.showHomeBanner
            : DEFAULT_BRAND_SETTINGS.showHomeBanner,
        homeBannerText:
          typeof parsed.homeBannerText === 'string'
            ? parsed.homeBannerText
            : DEFAULT_BRAND_SETTINGS.homeBannerText,
      };
    }
  } catch {
    // Fallback to default brand settings
  }
  return DEFAULT_BRAND_SETTINGS;
}

function loadSavedCurrencies(): CurrencyConfig[] {
  try {
    const raw = localStorage.getItem(CURRENCIES_STORAGE_KEY);
    if (!raw) return DEFAULT_CURRENCIES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const valid = parsed.filter(
        (c): c is CurrencyConfig =>
          c &&
          typeof c.id === 'string' &&
          typeof c.code === 'string' &&
          typeof c.name === 'string' &&
          typeof c.symbol === 'string'
      );
      if (valid.length > 0) {
        // Ensure at least one currency is active
        if (!valid.some((c) => c.isActive)) {
          valid[0] = { ...valid[0], isActive: true };
        }
        return valid;
      }
    }
  } catch {
    // Fallback to built-in currencies
  }
  return DEFAULT_CURRENCIES;
}

function loadActiveCurrencyId(currencies: CurrencyConfig[]): string {
  try {
    const saved = localStorage.getItem(ACTIVE_CURRENCY_STORAGE_KEY);
    if (saved && currencies.some((c) => c.id === saved && c.isActive)) {
      return saved;
    }
  } catch {
    // Ignore storage read issues
  }
  return (
    currencies.find((c) => c.id === DEFAULT_CURRENCY_ID && c.isActive)?.id ??
    currencies.find((c) => c.isActive)?.id ??
    currencies[0]?.id ??
    DEFAULT_CURRENCY_ID
  );
}

function loadSavedCustomers(): CustomerProfile[] {
  try {
    const raw = localStorage.getItem(CUSTOMERS_STORAGE_KEY);
    if (!raw) return INITIAL_CUSTOMERS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as CustomerProfile[];
    }
  } catch {
    // Fallback to initial customers
  }
  return INITIAL_CUSTOMERS;
}

function loadSavedEmployees(): EmployeeRecord[] {
  try {
    const raw = localStorage.getItem(EMPLOYEES_STORAGE_KEY);
    if (!raw) return createDefaultEmployees();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as EmployeeRecord[];
    }
  } catch {
    // Fallback to seeded directory
  }
  return createDefaultEmployees();
}

function loadRawAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      parsed &&
      typeof parsed.sessionId === 'string' &&
      typeof parsed.employeeId === 'string' &&
      typeof parsed.integrityHash === 'string'
    ) {
      return parsed as AuthSession;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function loadSecurityAuditLog(): SecurityAuditEntry[] {
  try {
    const raw = localStorage.getItem(SECURITY_AUDIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SecurityAuditEntry[]) : [];
  } catch {
    return [];
  }
}

function loadOrderAuditLog(): OrderAuditEntry[] {
  try {
    const raw = localStorage.getItem(ORDER_AUDIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OrderAuditEntry[]) : [];
  } catch {
    return [];
  }
}

function createUid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [categories, setCategories] = useState<CategoryConfig[]>(() =>
    loadSavedCategories()
  );
  const [menuItems, setMenuItems] = useState<MenuItem[]>(() =>
    loadSavedMenuItems()
  );
  const [orders, setOrders] = useState<Order[]>(() => loadSavedOrders());
  const [employees, setEmployees] = useState<EmployeeRecord[]>(() =>
    loadSavedEmployees()
  );
  const [rawInitialShift] = useState<ActiveShift | null>(() => loadActiveShift());
  const [initialAuthSession] = useState<AuthSession | null>(() =>
    loadRawAuthSession()
  );
  const initialVerification = useMemo(
    () =>
      verifyAuthSession({
        session: initialAuthSession,
        activeShift: rawInitialShift,
        employees: loadSavedEmployees(),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [activeShift, setActiveShift] = useState<ActiveShift | null>(() =>
    initialVerification.ok ? rawInitialShift : null
  );
  const [authSession, setAuthSession] = useState<AuthSession | null>(() =>
    initialVerification.ok ? initialVerification.session ?? null : null
  );
  const [shiftLog, setShiftLog] = useState<CompletedShift[]>(() =>
    loadShiftLog()
  );
  const [eodReports, setEodReports] = useState<EodReport[]>(() =>
    loadEodReports()
  );
  const [brandSettings, setBrandSettings] = useState<BrandSettings>(() =>
    loadBrandSettings()
  );
  const [customers, setCustomers] = useState<CustomerProfile[]>(() =>
    loadSavedCustomers()
  );
  const [currencies, setCurrencies] = useState<CurrencyConfig[]>(() =>
    loadSavedCurrencies()
  );
  const [activeCurrencyId, setActiveCurrencyId] = useState<string>(() =>
    loadActiveCurrencyId(loadSavedCurrencies())
  );
  const [orderAuditLog, setOrderAuditLog] = useState<OrderAuditEntry[]>(() =>
    loadOrderAuditLog()
  );
  const [securityAuditLog, setSecurityAuditLog] = useState<SecurityAuditEntry[]>(
    () => {
      const existing = loadSecurityAuditLog();
      if (!initialVerification.ok && (rawInitialShift || initialAuthSession)) {
        const tamperEntry = createSecurityAuditEntry({
          action: 'session_tampering_detected',
          outcome: 'blocked',
          actorEmployeeId:
            initialAuthSession?.employeeId ?? rawInitialShift?.employeeId,
          actorRole: initialAuthSession?.role ?? rawInitialShift?.role,
          branchId: rawInitialShift?.branchId,
          registerNumber: rawInitialShift?.registerNumber,
          shiftId: rawInitialShift?.id,
          details:
            initialVerification.message ??
            'Unverified or tampered client role/session stripped on startup.',
        });
        return [tamperEntry, ...existing].slice(0, 500);
      }
      return existing;
    }
  );
  const [mobileTab, setMobileTab] = useState<MobilePosTab>('menu');
  const [activeOrderNumber, setActiveOrderNumber] = useState<number>(() => {
    const saved = loadSavedOrders();
    const orderEight = saved.find((o) => o.orderNumber === 8);
    if (orderEight) return 8;
    return saved[saved.length - 1]?.orderNumber ?? 8;
  });

  const [activeCategory, setActiveCategory] = useState<CategoryId>(() => {
    const initialCats = loadSavedCategories();
    return initialCats.some((c) => c.id === 'roasted-beans')
      ? 'roasted-beans'
      : initialCats[0]?.id ?? 'coffee';
  });
  const [selectedLineId, setSelectedLineId] = useState<string | null>('ord8-5');
  const [activeModifier, setActiveModifier] = useState<ModifierType>('Add');
  const [preferredSize, setPreferredSize] = useState<ProductSize>('Medium');
  const [taxPercent, setTaxPercent] = useState<number>(() => loadSavedTaxPercent());
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [isPrintingReceipt, setIsPrintingReceipt] = useState(false);
  const [showSalesSummary, setShowSalesSummary] = useState(false);
  const [showMenuManager, setShowMenuManager] = useState(false);
  const [showEodModal, setShowEodModal] = useState(false);
  const [eodOpenedByCheckout, setEodOpenedByCheckout] = useState(false);
  const [showBrandModal, setShowBrandModal] = useState(false);
  const [showCurrencyModal, setShowCurrencyModal] = useState(false);
  const [showStaffSecurityModal, setShowStaffSecurityModal] = useState(false);
  const [pendingStaffCheckIn, setPendingStaffCheckIn] = useState<{
    session: AuthSession;
    employee: EmployeeRecord;
  } | null>(null);
  const [pendingOverride, setPendingOverride] = useState<{
    actionLabel: string;
    permission: Permission;
    discountPercent?: number;
    onApproved: (authorizer: {
      employeeId: string;
      displayName: string;
      role: RbacRole;
    }) => void;
  } | null>(null);
  const [summaryRefreshToken, setSummaryRefreshToken] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [liveTimestamp, setLiveTimestamp] = useState<string>(() =>
    formatTimestampWithSeconds()
  );
  const printTimerRef = useRef<number | null>(null);

  // Resolve and synchronize the active POS currency synchronously before rendering children
  const activeCurrency = useMemo<CurrencyConfig>(() => {
    return (
      currencies.find((c) => c.id === activeCurrencyId && c.isActive) ??
      currencies.find((c) => c.id === DEFAULT_CURRENCY_ID && c.isActive) ??
      currencies.find((c) => c.isActive) ??
      currencies[0] ??
      DEFAULT_ACTIVE_CURRENCY
    );
  }, [currencies, activeCurrencyId]);
  setActiveCurrencyConfig(activeCurrency);

  // Centralized RBAC session verification: never trust client-supplied role strings alone
  const verifiedSessionResult = useMemo(
    () =>
      verifyAuthSession({
        session: authSession,
        activeShift,
        employees,
      }),
    [authSession, activeShift, employees]
  );

  const verifiedRole: RbacRole | null = verifiedSessionResult.ok
    ? verifiedSessionResult.role ?? null
    : null;

  const can = useCallback(
    (permission: Permission): boolean =>
      verifiedRole !== null && hasPermission(verifiedRole, permission),
    [verifiedRole]
  );

  const canManageCurrency = can('settings:currency');
  const canManageBrand = can('settings:brand');
  const canManageMenu = can('menu:manage');
  const canResetMenuDefaults = can('menu:reset_defaults');
  const canViewSalesSummary = can('reports:sales_summary');
  const canManageEmployees = can('employee:manage');
  const canManageAdmins = can('employee:manage_admins');
  const canViewSecurityAudit = can('security:audit_view');

  // Auto-close any protected modal whenever verified permission is absent or revoked
  useEffect(() => {
    if (!canManageCurrency) setShowCurrencyModal(false);
    if (!canManageBrand) setShowBrandModal(false);
    if (!canManageMenu) setShowMenuManager(false);
    if (!canViewSalesSummary) setShowSalesSummary(false);
    if (!canManageEmployees && !canViewSecurityAudit) {
      setShowStaffSecurityModal(false);
    }
  }, [
    canManageBrand,
    canManageCurrency,
    canManageEmployees,
    canManageMenu,
    canViewSalesSummary,
    canViewSecurityAudit,
  ]);

  // Real-time 1-second clock sync for active receipts and printing
  useEffect(() => {
    const interval = window.setInterval(() => {
      setLiveTimestamp(formatTimestampWithSeconds());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    return () => {
      if (printTimerRef.current !== null) {
        window.clearTimeout(printTimerRef.current);
      }
    };
  }, []);

  // Persist order history cleanly in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
    } catch {
      // Ignore quota errors
    }
  }, [orders]);

  // Persist configured sales tax percentage
  useEffect(() => {
    try {
      localStorage.setItem(TAX_STORAGE_KEY, String(taxPercent));
    } catch {
      // Ignore quota errors
    }
  }, [taxPercent]);

  // Persist custom categories and menu items
  useEffect(() => {
    try {
      localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
    } catch {
      // Ignore quota errors
    }
  }, [categories]);

  useEffect(() => {
    try {
      localStorage.setItem(MENU_ITEMS_STORAGE_KEY, JSON.stringify(menuItems));
    } catch {
      // Ignore quota errors
    }
  }, [menuItems]);

  // Persist employee shift and EOD reports
  useEffect(() => {
    try {
      if (activeShift) {
        localStorage.setItem(ACTIVE_SHIFT_KEY, JSON.stringify(activeShift));
      } else {
        localStorage.removeItem(ACTIVE_SHIFT_KEY);
      }
    } catch {
      // Ignore quota errors
    }
  }, [activeShift]);

  useEffect(() => {
    try {
      localStorage.setItem(SHIFT_LOG_KEY, JSON.stringify(shiftLog));
    } catch {
      // Ignore quota errors
    }
  }, [shiftLog]);

  useEffect(() => {
    try {
      localStorage.setItem(EOD_REPORTS_KEY, JSON.stringify(eodReports));
    } catch {
      // Ignore quota errors
    }
  }, [eodReports]);

  // Persist customizable store logo & brand identity and sync document title
  useEffect(() => {
    try {
      localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brandSettings));
    } catch {
      // Ignore quota errors
    }
    const cleanTitle = `${brandSettings.storeName} · ${brandSettings.posTitle}`;
    document.title = cleanTitle;
  }, [brandSettings]);

  // Persist customer list & tracked order history in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(customers));
    } catch {
      // Ignore quota errors
    }
  }, [customers]);

  // Persist configured currencies & selected active POS currency
  useEffect(() => {
    try {
      localStorage.setItem(CURRENCIES_STORAGE_KEY, JSON.stringify(currencies));
    } catch {
      // Ignore quota errors
    }
  }, [currencies]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_CURRENCY_STORAGE_KEY, activeCurrency.id);
    } catch {
      // Ignore quota errors
    }
  }, [activeCurrency.id]);

  useEffect(() => {
    try {
      localStorage.setItem(ORDER_AUDIT_STORAGE_KEY, JSON.stringify(orderAuditLog));
    } catch {
      // Ignore quota errors
    }
  }, [orderAuditLog]);

  useEffect(() => {
    try {
      localStorage.setItem(EMPLOYEES_STORAGE_KEY, JSON.stringify(employees));
    } catch {
      // Ignore quota errors
    }
  }, [employees]);

  useEffect(() => {
    try {
      if (authSession) {
        localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(authSession));
      } else {
        localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore quota errors
    }
  }, [authSession]);

  useEffect(() => {
    try {
      localStorage.setItem(
        SECURITY_AUDIT_STORAGE_KEY,
        JSON.stringify(securityAuditLog)
      );
    } catch {
      // Ignore quota errors
    }
  }, [securityAuditLog]);

  const appendOrderAuditEntries = useCallback((entries: OrderAuditEntry[]) => {
    if (entries.length === 0) return;
    setOrderAuditLog((prev) => [...entries, ...prev].slice(0, 500));
  }, []);

  const appendSecurityAudit = useCallback(
    (entry: Omit<SecurityAuditEntry, 'id' | 'timestamp' | 'timestampMs'>) => {
      const nowDate = new Date();
      const created = createSecurityAuditEntry({
        ...entry,
        nowMs: nowDate.getTime(),
        timestamp: formatTimestampWithSeconds(nowDate),
      });
      setSecurityAuditLog((prev) => [created, ...prev].slice(0, 500));
    },
    []
  );

  const showNotice = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!initialVerification.ok && (rawInitialShift || initialAuthSession)) {
      setToastMessage(
        'Security alert: unverified or tampered session detected and revoked.'
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Runtime tampering monitor: if activeShift & authSession diverge after load, revoke privileges
  useEffect(() => {
    if (!verifiedSessionResult.ok && (authSession || activeShift)) {
      appendSecurityAudit({
        action: 'session_tampering_detected',
        outcome: 'blocked',
        actorEmployeeId: authSession?.employeeId ?? activeShift?.employeeId,
        actorRole: authSession?.role ?? activeShift?.role,
        branchId: activeShift?.branchId,
        registerNumber: activeShift?.registerNumber,
        shiftId: activeShift?.id,
        details:
          verifiedSessionResult.message ??
          'Runtime session verification failed; session cleared.',
      });
      setAuthSession(null);
      setActiveShift(null);
      showNotice('Security alert: tampered or expired session revoked.');
    }
  }, [
    activeShift,
    appendSecurityAudit,
    authSession,
    showNotice,
    verifiedSessionResult,
  ]);

  const requirePermission = useCallback(
    (
      permission: Permission,
      details: string,
      options?: {
        auditAction?: SecurityAuditAction;
        discountPercent?: number;
        orderNumber?: number;
      }
    ): boolean => {
      const auth = authorizeOperation({
        session: authSession,
        activeShift,
        employees,
        permission,
        discountPercent: options?.discountPercent,
      });

      if (!auth.ok) {
        appendSecurityAudit({
          action:
            auth.reason === 'tampered_role'
              ? 'role_escalation_blocked'
              : 'permission_denied',
          outcome: 'denied',
          actorEmployeeId: authSession?.employeeId ?? activeShift?.employeeId,
          actorRole: authSession?.role ?? activeShift?.role,
          permission,
          branchId:
            activeShift?.branchId ?? normalizeBranchId(brandSettings.storeBranch),
          registerNumber: activeShift?.registerNumber,
          shiftId: activeShift?.id,
          orderNumber: options?.orderNumber,
          details: auth.message ?? `Denied "${permission}" for ${details}`,
        });
        showNotice(auth.message ?? 'Permission denied.');
        return false;
      }

      if (options?.auditAction) {
        appendSecurityAudit({
          action: options.auditAction,
          outcome: 'allowed',
          actorEmployeeId: auth.employee?.id,
          actorRole: auth.role,
          permission,
          branchId:
            activeShift?.branchId ?? normalizeBranchId(brandSettings.storeBranch),
          registerNumber: activeShift?.registerNumber,
          shiftId: activeShift?.id,
          orderNumber: options?.orderNumber,
          details,
        });
      }
      return true;
    },
    [
      activeShift,
      appendSecurityAudit,
      authSession,
      brandSettings.storeBranch,
      employees,
      showNotice,
    ]
  );

  const authorizeWithOptionalOverride = useCallback(
    (params: {
      permission: Permission;
      actionLabel: string;
      discountPercent?: number;
      orderNumber?: number;
      auditAction: SecurityAuditAction;
      execute: (authorizerId?: string) => void;
    }): boolean => {
      const auth = authorizeOperation({
        session: authSession,
        activeShift,
        employees,
        permission: params.permission,
        discountPercent: params.discountPercent,
      });

      if (auth.ok) {
        appendSecurityAudit({
          action: params.auditAction,
          outcome: 'allowed',
          actorEmployeeId: auth.employee?.id,
          actorRole: auth.role,
          permission: params.permission,
          branchId:
            activeShift?.branchId ?? normalizeBranchId(brandSettings.storeBranch),
          registerNumber: activeShift?.registerNumber,
          shiftId: activeShift?.id,
          orderNumber: params.orderNumber,
          details: params.actionLabel,
        });
        params.execute();
        return true;
      }

      appendSecurityAudit({
        action:
          auth.reason === 'tampered_role'
            ? 'role_escalation_blocked'
            : 'permission_denied',
        outcome: 'denied',
        actorEmployeeId: authSession?.employeeId ?? activeShift?.employeeId,
        actorRole: authSession?.role ?? activeShift?.role,
        permission: params.permission,
        branchId:
          activeShift?.branchId ?? normalizeBranchId(brandSettings.storeBranch),
        registerNumber: activeShift?.registerNumber,
        shiftId: activeShift?.id,
        orderNumber: params.orderNumber,
        details: auth.message ?? `Denied: ${params.actionLabel}`,
      });

      // If unauthenticated or tampered, reject strictly without prompting override
      if (!authSession || !verifiedSessionResult.ok || auth.reason === 'tampered_role') {
        showNotice(
          auth.message ??
            'Authentication required. Sign in with your Employee ID and PIN.'
        );
        return false;
      }

      // Authenticated operator lacks permission: prompt inline Supervisor/Manager PIN override
      setPendingOverride({
        actionLabel: params.actionLabel,
        permission: params.permission,
        discountPercent: params.discountPercent,
        onApproved: (authorizer) => {
          appendSecurityAudit({
            action: 'override_granted',
            outcome: 'allowed',
            actorEmployeeId: authSession.employeeId,
            actorRole: verifiedRole ?? authSession.role,
            authorizerEmployeeId: authorizer.employeeId,
            authorizerRole: authorizer.role,
            permission: params.permission,
            branchId:
              activeShift?.branchId ??
              normalizeBranchId(brandSettings.storeBranch),
            registerNumber: activeShift?.registerNumber,
            shiftId: activeShift?.id,
            orderNumber: params.orderNumber,
            details: `${params.actionLabel} authorized by ${authorizer.employeeId} (${authorizer.role})`,
          });
          setPendingOverride(null);
          params.execute(authorizer.employeeId);
        },
      });
      return false;
    },
    [
      activeShift,
      appendSecurityAudit,
      authSession,
      brandSettings.storeBranch,
      employees,
      showNotice,
      verifiedRole,
      verifiedSessionResult.ok,
    ]
  );

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const currentOrder = useMemo<Order>(() => {
    const found = orders.find((o) => o.orderNumber === activeOrderNumber);
    if (found) return found;
    return {
      orderNumber: activeOrderNumber,
      registerNumber: DEFAULT_REGISTER_NUMBER,
      location: 'Take Away',
      paymentType: 'Cash',
      items: [],
      paidInput: '',
      createdAt: formatTimestamp(),
      status: 'open',
    };
  }, [orders, activeOrderNumber]);

  const effectiveTaxPercent = currentOrder.taxRatePercent ?? taxPercent;
  const effectiveDiscountPercent = currentOrder.discountPercent ?? 0;
  const effectiveServiceChargePercent = currentOrder.serviceChargePercent ?? 0;
  const activePrecision = clampPrecision(activeCurrency.decimals);

  const totals = useMemo(
    () =>
      calculateOrderTotals(
        currentOrder.items,
        currentOrder.paidInput,
        effectiveTaxPercent,
        effectiveDiscountPercent,
        effectiveServiceChargePercent,
        activePrecision
      ),
    [
      currentOrder.items,
      currentOrder.paidInput,
      effectiveTaxPercent,
      effectiveDiscountPercent,
      effectiveServiceChargePercent,
      activePrecision,
    ]
  );

  const currentOrderLocked = isOrderLocked(currentOrder);

  const ensureCurrentOrderMutable = useCallback((): boolean => {
    if (isOrderLocked(currentOrder)) {
      showNotice(
        `Order #${currentOrder.orderNumber} is ${currentOrder.status} and locked. Start a Next Order or issue a Refund.`
      );
      return false;
    }
    const shiftGuard = validateShiftTransactionAccess(
      currentOrder,
      activeShift,
      eodReports,
      shiftLog
    );
    if (!shiftGuard.ok) {
      showNotice(shiftGuard.message ?? 'Order cannot be modified in this shift.');
      return false;
    }
    return true;
  }, [activeShift, currentOrder, eodReports, shiftLog, showNotice]);

  const updateCurrentOrder = useCallback(
    (updater: (order: Order) => Order) => {
      setOrders((prev) => {
        const exists = prev.some((o) => o.orderNumber === activeOrderNumber);
        if (!exists) {
          return [...prev, updater(currentOrder)];
        }
        return prev.map((o) =>
          o.orderNumber === activeOrderNumber ? updater(o) : o
        );
      });
    },
    [activeOrderNumber, currentOrder]
  );

  const selectedLine = useMemo<OrderLineItem | null>(() => {
    if (!selectedLineId) return null;
    return currentOrder.items.find((item) => item.id === selectedLineId) ?? null;
  }, [currentOrder.items, selectedLineId]);

  const selectedMenuItem = useMemo<MenuItem | null>(() => {
    if (!selectedLine) return null;
    return menuItems.find((m) => m.id === selectedLine.menuItemId) ?? null;
  }, [menuItems, selectedLine]);

  const activeCategoryConfig = useMemo<CategoryConfig>(
    () =>
      categories.find((c) => c.id === activeCategory) ??
      categories[0] ??
      CATEGORIES[0],
    [activeCategory, categories]
  );

  const categoryMenuItems = useMemo(
    () => menuItems.filter((item) => item.category === activeCategoryConfig.id),
    [activeCategoryConfig.id, menuItems]
  );

  const categoryAddIns = useMemo(() => {
    const direct = ADD_INS.filter((a) =>
      a.categories.includes(activeCategoryConfig.id)
    );
    if (direct.length > 0) return direct;
    // Sensible defaults for newly created custom categories
    const fallbackCategory = activeCategoryConfig.hasSizes ? 'coffee' : 'bakery';
    return ADD_INS.filter((a) => a.categories.includes(fallbackCategory));
  }, [activeCategoryConfig.hasSizes, activeCategoryConfig.id]);

  // Add item to receipt when clicking a product tile
  const handleAddMenuItem = useCallback(
    (item: MenuItem) => {
      if (!ensureCurrentOrderMutable()) return;
      const size = item.sizePrices
        ? preferredSize ?? item.defaultSize ?? 'Medium'
        : undefined;
      const unitPrice =
        size && item.sizePrices ? item.sizePrices[size] : item.basePrice;

      const newLine: OrderLineItem = {
        id: createUid('line'),
        menuItemId: item.id,
        category: item.category,
        name: item.name,
        size,
        unitPrice,
        addIns: [],
      };

      updateCurrentOrder((order) => ({
        ...order,
        shiftId: order.shiftId ?? activeShift?.id,
        branchId:
          order.branchId ??
          activeShift?.branchId ??
          normalizeBranchId(brandSettings.storeBranch),
        registerNumber:
          activeShift?.registerNumber ?? order.registerNumber ?? DEFAULT_REGISTER_NUMBER,
        employeeId: order.employeeId ?? activeShift?.employeeId,
        employeeRole: order.employeeRole ?? activeShift?.role,
        items: [...order.items, newLine],
      }));
      setSelectedLineId(newLine.id);
    },
    [
      activeShift,
      brandSettings.storeBranch,
      ensureCurrentOrderMutable,
      preferredSize,
      updateCurrentOrder,
    ]
  );

  // Select size: update selected line if it supports sizes, else update preferred default size
  const handleSelectSize = useCallback(
    (size: ProductSize) => {
      setPreferredSize(size);
      if (selectedLine && selectedMenuItem?.sizePrices) {
        if (!ensureCurrentOrderMutable()) return;
        const nextPrice = selectedMenuItem.sizePrices[size];
        updateCurrentOrder((order) => ({
          ...order,
          items: order.items.map((line) =>
            line.id === selectedLine.id
              ? { ...line, size, unitPrice: nextPrice }
              : line
          ),
        }));
      }
    },
    [ensureCurrentOrderMutable, selectedLine, selectedMenuItem, updateCurrentOrder]
  );

  // Toggle or update add-in on the selected receipt line
  const handleToggleAddIn = useCallback(
    (addIn: AddInOption) => {
      if (!ensureCurrentOrderMutable()) return;
      // Find target line: prefer selectedLine if it matches category, else latest item in active category
      let targetLine: OrderLineItem | undefined =
        selectedLine && selectedLine.category === activeCategory
          ? selectedLine
          : undefined;

      if (!targetLine) {
        for (let i = currentOrder.items.length - 1; i >= 0; i -= 1) {
          if (currentOrder.items[i].category === activeCategory) {
            targetLine = currentOrder.items[i];
            break;
          }
        }
      }

      if (!targetLine) {
        showNotice(`Tap a ${activeCategoryConfig.label} item first to customize it.`);
        return;
      }

      setSelectedLineId(targetLine.id);
      const effectivePrice = activeModifier === 'No' ? 0 : addIn.price;

      updateCurrentOrder((order) => ({
        ...order,
        items: order.items.map((line) => {
          if (line.id !== targetLine!.id) return line;
          const existingIdx = line.addIns.findIndex(
            (entry) => entry.addInId === addIn.id
          );
          if (existingIdx >= 0) {
            const existing = line.addIns[existingIdx];
            // Clicking same modifier toggles it off; different modifier updates it
            if (existing.modifier === activeModifier) {
              return {
                ...line,
                addIns: line.addIns.filter((_, idx) => idx !== existingIdx),
              };
            }
            return {
              ...line,
              addIns: line.addIns.map((entry, idx) =>
                idx === existingIdx
                  ? { ...entry, modifier: activeModifier, price: effectivePrice }
                  : entry
              ),
            };
          }
          return {
            ...line,
            addIns: [
              ...line.addIns,
              {
                id: createUid('mod'),
                addInId: addIn.id,
                name: addIn.name,
                modifier: activeModifier,
                price: effectivePrice,
              },
            ],
          };
        }),
      }));
    },
    [
      activeCategory,
      activeCategoryConfig.label,
      activeModifier,
      currentOrder.items,
      ensureCurrentOrderMutable,
      selectedLine,
      showNotice,
      updateCurrentOrder,
    ]
  );

  // Select a line item directly on the receipt
  const handleSelectReceiptLine = useCallback(
    (lineId: string) => {
      setSelectedLineId(lineId);
      const line = currentOrder.items.find((l) => l.id === lineId);
      if (line) {
        setActiveCategory(line.category);
        if (line.size) {
          setPreferredSize(line.size);
        }
      }
    },
    [currentOrder.items]
  );

  const handleRemoveLine = useCallback(
    (lineId: string) => {
      if (!ensureCurrentOrderMutable()) return;
      updateCurrentOrder((order) => ({
        ...order,
        items: order.items.filter((l) => l.id !== lineId),
      }));
      if (selectedLineId === lineId) {
        setSelectedLineId(null);
      }
    },
    [ensureCurrentOrderMutable, selectedLineId, updateCurrentOrder]
  );

  const handleRemoveAddIn = useCallback(
    (lineId: string, addInInstanceId: string) => {
      if (!ensureCurrentOrderMutable()) return;
      updateCurrentOrder((order) => ({
        ...order,
        items: order.items.map((line) =>
          line.id === lineId
            ? {
                ...line,
                addIns: line.addIns.filter((a) => a.id !== addInInstanceId),
              }
            : line
        ),
      }));
    },
    [ensureCurrentOrderMutable, updateCurrentOrder]
  );

  const handleClearReceipt = useCallback(() => {
    if (!ensureCurrentOrderMutable()) return;
    if (currentOrder.items.length === 0) return;
    if (
      !requirePermission(
        'pos:operate',
        `Clear ${currentOrder.items.length} draft items on Order #${currentOrder.orderNumber}`,
        { orderNumber: currentOrder.orderNumber }
      )
    ) {
      return;
    }
    const cancelEntry = createOrderAuditEntry({
      orderNumber: currentOrder.orderNumber,
      action: 'cancelled',
      context: {
        employeeId: activeShift?.employeeId,
        employeeRole: activeShift?.role,
        shiftId: activeShift?.id,
        branchId: activeShift?.branchId,
        registerNumber: currentOrder.registerNumber,
        timestamp: formatTimestampWithSeconds(),
      },
      previousStatus: currentOrder.status,
      nextStatus: 'open',
      details: `Cleared ${currentOrder.items.length} items from Order #${currentOrder.orderNumber}`,
    });
    appendOrderAuditEntries([cancelEntry]);
    updateCurrentOrder((order) => ({
      ...order,
      items: [],
      paidInput: '',
      discountPercent: 0,
      printedAt: undefined,
      paymentStatus: 'unpaid',
      status: 'open',
      auditLog: [...(order.auditLog ?? []), cancelEntry],
    }));
    setSelectedLineId(null);
    showNotice(`Cleared all items from Order #${currentOrder.orderNumber}`);
  }, [
    activeShift,
    appendOrderAuditEntries,
    currentOrder.items.length,
    currentOrder.orderNumber,
    currentOrder.registerNumber,
    currentOrder.status,
    ensureCurrentOrderMutable,
    showNotice,
    updateCurrentOrder,
  ]);

  const handleChangeLocation = useCallback(
    (location: OrderLocation) => {
      if (!ensureCurrentOrderMutable()) return;
      updateCurrentOrder((order) => ({ ...order, location }));
    },
    [ensureCurrentOrderMutable, updateCurrentOrder]
  );

  const handleChangePaymentType = useCallback(
    (paymentType: PaymentType) => {
      if (!ensureCurrentOrderMutable()) return;
      updateCurrentOrder((order) => {
        const currentTotals = calculateOrderTotals(
          order.items,
          order.paidInput,
          order.taxRatePercent ?? taxPercent,
          order.discountPercent ?? 0,
          order.serviceChargePercent ?? 0,
          activePrecision
        );
        // One-tap exact tender for non-cash tenders (Visa/Master, Nets, QR, Cheque, Gift Card, Kiosk)
        const shouldAutoFill =
          paymentType !== 'Cash' &&
          order.paidInput === '' &&
          currentTotals.total > 0;
        const nextPaidInput = shouldAutoFill
          ? currentTotals.total.toFixed(activePrecision)
          : order.paidInput;
        return {
          ...order,
          paymentType,
          paidInput: nextPaidInput,
        };
      });
    },
    [activePrecision, ensureCurrentOrderMutable, taxPercent, updateCurrentOrder]
  );

  const handleChangeTaxPercent = useCallback(
    (nextTaxPercent: number) => {
      if (!ensureCurrentOrderMutable()) return;
      const clamped = Number.isFinite(nextTaxPercent)
        ? Math.min(100, Math.max(0, nextTaxPercent))
        : 0;
      const prevTax = currentOrder.taxRatePercent ?? taxPercent;
      if (clamped === prevTax) return;

      authorizeWithOptionalOverride({
        permission: 'order:tax_override',
        actionLabel: `Adjust tax rate from ${prevTax}% to ${clamped}% on Order #${currentOrder.orderNumber}`,
        orderNumber: currentOrder.orderNumber,
        auditAction: 'tax_changed',
        execute: (authorizerId) => {
          setTaxPercent(clamped);
          const entry = createOrderAuditEntry({
            orderNumber: currentOrder.orderNumber,
            action: 'tax_adjusted',
            context: {
              employeeId: activeShift?.employeeId,
              employeeRole: verifiedRole ?? activeShift?.role,
              shiftId: activeShift?.id,
              registerNumber: currentOrder.registerNumber,
              timestamp: formatTimestampWithSeconds(),
            },
            details: `Tax rate adjusted from ${prevTax}% to ${clamped}%${
              authorizerId ? ` (approved by ${authorizerId})` : ''
            }`,
          });
          appendOrderAuditEntries([entry]);
          updateCurrentOrder((order) => ({
            ...order,
            taxRatePercent: clamped,
            auditLog: [...(order.auditLog ?? []), entry],
          }));
        },
      });
    },
    [
      activeShift,
      appendOrderAuditEntries,
      authorizeWithOptionalOverride,
      currentOrder.orderNumber,
      currentOrder.registerNumber,
      currentOrder.taxRatePercent,
      ensureCurrentOrderMutable,
      taxPercent,
      updateCurrentOrder,
      verifiedRole,
    ]
  );

  const handleChangeDiscountPercent = useCallback(
    (nextDiscountPercent: number) => {
      if (!ensureCurrentOrderMutable()) return;
      const clamped = Number.isFinite(nextDiscountPercent)
        ? Math.min(100, Math.max(0, nextDiscountPercent))
        : 0;
      const prevDisc = currentOrder.discountPercent ?? 0;
      if (clamped === prevDisc) return;

      authorizeWithOptionalOverride({
        permission: 'order:discount',
        actionLabel: `Apply ${clamped}% discount on Order #${currentOrder.orderNumber} (was ${prevDisc}%)`,
        discountPercent: clamped,
        orderNumber: currentOrder.orderNumber,
        auditAction: 'discount_applied',
        execute: (authorizerId) => {
          const entry = createOrderAuditEntry({
            orderNumber: currentOrder.orderNumber,
            action: 'discount_adjusted',
            context: {
              employeeId: activeShift?.employeeId,
              employeeRole: verifiedRole ?? activeShift?.role,
              shiftId: activeShift?.id,
              registerNumber: currentOrder.registerNumber,
              timestamp: formatTimestampWithSeconds(),
            },
            details: `Discount adjusted from ${prevDisc}% to ${clamped}%${
              authorizerId ? ` (approved by ${authorizerId})` : ''
            }`,
          });
          appendOrderAuditEntries([entry]);
          updateCurrentOrder((order) => ({
            ...order,
            discountPercent: clamped,
            auditLog: [...(order.auditLog ?? []), entry],
          }));
        },
      });
    },
    [
      activeShift,
      appendOrderAuditEntries,
      authorizeWithOptionalOverride,
      currentOrder.discountPercent,
      currentOrder.orderNumber,
      currentOrder.registerNumber,
      ensureCurrentOrderMutable,
      updateCurrentOrder,
      verifiedRole,
    ]
  );

  const handleChangeRegister = useCallback(
    (registerNumber: string) => {
      if (!ensureCurrentOrderMutable()) return;
      if (
        activeShift &&
        normalizeRegisterNumber(registerNumber) !==
          normalizeRegisterNumber(activeShift.registerNumber)
      ) {
        showNotice(
          `Register # is locked to active shift (${activeShift.id} · #${activeShift.registerNumber}). Close EOD before switching registers.`
        );
        return;
      }
      updateCurrentOrder((order) => ({ ...order, registerNumber }));
    },
    [activeShift, ensureCurrentOrderMutable, showNotice, updateCurrentOrder]
  );

  const handleKeypadPress = useCallback(
    (key: string) => {
      if (!ensureCurrentOrderMutable()) return;
      updateCurrentOrder((order) => {
        let nextPaidInput = order.paidInput;
        if (key === 'C') {
          nextPaidInput = '';
        } else if (key === 'BACKSPACE') {
          nextPaidInput = order.paidInput.slice(0, -1);
        } else if (key === '.') {
          if (activePrecision === 0 || order.paidInput.includes('.')) {
            return order;
          }
          nextPaidInput =
            order.paidInput === '' ? '0.' : `${order.paidInput}.`;
        } else {
          // Digit 0-9
          const candidate =
            order.paidInput === '0' ? key : `${order.paidInput}${key}`;
          const decimalParts = candidate.split('.');
          if (decimalParts[1] && decimalParts[1].length > activePrecision) {
            return order;
          }
          if (decimalParts[0].length > 6) return order;
          nextPaidInput = candidate;
        }
        return {
          ...order,
          paidInput: nextPaidInput,
        };
      });
    },
    [activePrecision, ensureCurrentOrderMutable, updateCurrentOrder]
  );

  const handleFillExactAmount = useCallback(() => {
    if (!ensureCurrentOrderMutable()) return;
    if (totals.total <= 0) return;
    updateCurrentOrder((order) => ({
      ...order,
      paidInput: totals.total.toFixed(activePrecision),
    }));
  }, [activePrecision, ensureCurrentOrderMutable, totals.total, updateCurrentOrder]);

  // Support physical keyboard numeric input for fast cashier workflow
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (showPrintModal) {
        if (e.key === 'Escape') setShowPrintModal(false);
        return;
      }
      if (
        showSalesSummary ||
        showMenuManager ||
        showEodModal ||
        showBrandModal ||
        showCurrencyModal ||
        showStaffSecurityModal ||
        pendingOverride !== null ||
        pendingStaffCheckIn !== null
      ) {
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        handleKeypadPress(e.key);
      } else if (e.key === '.') {
        handleKeypadPress('.');
      } else if (e.key === 'Backspace') {
        handleKeypadPress('BACKSPACE');
      } else if (e.key === 'Escape' || e.key.toLowerCase() === 'c') {
        handleKeypadPress('C');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleKeypadPress,
    pendingStaffCheckIn,
    showBrandModal,
    showCurrencyModal,
    showEodModal,
    showMenuManager,
    showPrintModal,
    showSalesSummary,
    showStaffSecurityModal,
    pendingOverride,
  ]);

  // --- Employee Shift & EOD Check-Out Handlers ---
  const bindOrAdvanceOrderForShift = useCallback(
    (shift: ActiveShift) => {
      if (currentOrder.status === 'open' && !currentOrder.shiftId && currentOrder.items.length === 0) {
        updateCurrentOrder((order) => ({
          ...order,
          shiftId: shift.id,
          branchId: shift.branchId,
          registerNumber: shift.registerNumber,
          employeeId: shift.employeeId,
          employeeRole: shift.role,
        }));
        return;
      }

      // If current order is locked or already belongs to another shift/closed shift, start a fresh shift order
      if (
        isOrderLocked(currentOrder) ||
        (currentOrder.shiftId && currentOrder.shiftId !== shift.id)
      ) {
        const nextNum =
          orders.reduce((max, o) => Math.max(max, o.orderNumber), activeOrderNumber) + 1;
        const freshOrder: Order = {
          orderNumber: nextNum,
          registerNumber: shift.registerNumber,
          branchId: shift.branchId,
          shiftId: shift.id,
          location: currentOrder.location,
          paymentType: 'Cash',
          items: [],
          paidInput: '',
          taxRatePercent: taxPercent,
          discountPercent: 0,
          serviceChargePercent: 0,
          currencyCode: activeCurrency.code,
          employeeId: shift.employeeId,
          employeeRole: shift.role,
          createdAt: formatTimestampWithSeconds(),
          status: 'open',
          paymentStatus: 'unpaid',
        };
        setOrders((prev) => [...prev, freshOrder]);
        setActiveOrderNumber(nextNum);
        setSelectedLineId(null);
      }
    },
    [
      activeCurrency.code,
      activeOrderNumber,
      currentOrder,
      orders,
      taxPercent,
      updateCurrentOrder,
    ]
  );

  const handleRequestClockIn = useCallback(
    (employeeId: string, pin: string): boolean => {
      if (activeShift && activeShift.status !== 'closed') {
        showNotice(
          `${activeShift.employeeId} already has an open shift (${activeShift.id}). Complete EOD or clock out first.`
        );
        return false;
      }

      const branchId = normalizeBranchId(brandSettings.storeBranch);
      const auth = authenticateEmployee({
        employeeId,
        pin,
        branchId,
        employees,
      });

      if (!auth.ok || !auth.session || !auth.employee) {
        appendSecurityAudit({
          action: 'login_failed',
          outcome: 'denied',
          actorEmployeeId: employeeId.trim().toUpperCase() || undefined,
          branchId,
          registerNumber: currentOrder.registerNumber || DEFAULT_REGISTER_NUMBER,
          details: auth.message ?? 'Authentication failed.',
        });
        showNotice(auth.message ?? 'Invalid Employee ID or PIN.');
        return false;
      }

      // Cashier and Senior Cashier MUST enter an opening cash float before starting shift
      if (roleRequiresOpeningFloat(auth.employee.role)) {
        setPendingStaffCheckIn({
          session: auth.session,
          employee: auth.employee,
        });
        return true;
      }

      // Supervisor, Manager, and Super Admin log in directly using verified role
      const shift = startShiftRecord({
        employeeId: auth.employee.id,
        role: auth.employee.role,
        branchId,
        registerNumber: normalizeRegisterNumber(
          currentOrder.registerNumber || DEFAULT_REGISTER_NUMBER
        ),
      });
      setAuthSession(auth.session);
      setActiveShift(shift);
      bindOrAdvanceOrderForShift(shift);
      appendSecurityAudit({
        action: 'login_success',
        outcome: 'allowed',
        actorEmployeeId: auth.employee.id,
        actorRole: auth.employee.role,
        branchId,
        registerNumber: shift.registerNumber,
        shiftId: shift.id,
        details: `${auth.employee.displayName} (${formatStaffRole(auth.employee.role)}) authenticated cleanly`,
      });
      showNotice(
        `${shift.employeeId} (${formatStaffRole(auth.employee.role)}) signed in · ${shift.id} · Reg #${shift.registerNumber}`
      );
      return true;
    },
    [
      activeShift,
      appendSecurityAudit,
      bindOrAdvanceOrderForShift,
      brandSettings.storeBranch,
      currentOrder.registerNumber,
      employees,
      showNotice,
    ]
  );

  const handleConfirmStaffOpeningFloat = useCallback(
    (openingFloat: number) => {
      if (!pendingStaffCheckIn) return;
      const { session, employee } = pendingStaffCheckIn;
      const shift = startShiftRecord({
        employeeId: employee.id,
        role: employee.role,
        branchId: normalizeBranchId(brandSettings.storeBranch),
        registerNumber: normalizeRegisterNumber(
          currentOrder.registerNumber || DEFAULT_REGISTER_NUMBER
        ),
        openingFloat,
      });
      setAuthSession(session);
      setActiveShift(shift);
      bindOrAdvanceOrderForShift(shift);
      setPendingStaffCheckIn(null);
      appendSecurityAudit({
        action: 'login_success',
        outcome: 'allowed',
        actorEmployeeId: employee.id,
        actorRole: employee.role,
        branchId: shift.branchId,
        registerNumber: shift.registerNumber,
        shiftId: shift.id,
        details: `${employee.displayName} (${formatStaffRole(employee.role)}) checked in with Opening Float ${formatCurrency(openingFloat)}`,
      });
      showNotice(
        `${shift.employeeId} (${formatStaffRole(employee.role)}) checked in · Float ${formatCurrency(openingFloat)} · Reg #${shift.registerNumber}`
      );
    },
    [
      appendSecurityAudit,
      bindOrAdvanceOrderForShift,
      brandSettings.storeBranch,
      currentOrder.registerNumber,
      pendingStaffCheckIn,
      showNotice,
    ]
  );

  const handleCheckoutToEod = useCallback(() => {
    if (!activeShift) return;
    setEodOpenedByCheckout(true);
    setShowEodModal(true);
  }, [activeShift]);

  const handleClockOut = useCallback(() => {
    if (!activeShift) return;
    if (
      !requirePermission(
        'shift:manage',
        `Quick logout without cash count for ${activeShift.employeeId} (${activeShift.id})`,
        { auditAction: 'logout' }
      )
    ) {
      return;
    }
    const clockOutAt = Date.now();
    const durationMs = Math.max(0, clockOutAt - activeShift.clockInAt);
    const completed: CompletedShift = {
      id: activeShift.id,
      branchId: activeShift.branchId,
      registerNumber: activeShift.registerNumber,
      employeeId: activeShift.employeeId,
      role: verifiedRole ?? activeShift.role,
      clockInAt: activeShift.clockInAt,
      clockOutAt,
      durationMs,
      openingFloat: activeShift.openingFloat,
      status: 'closed',
      eodClosed: false,
    };
    setShiftLog((prev) => [completed, ...prev].slice(0, 100));
    setActiveShift(null);
    setAuthSession(null);
    showNotice(
      `${activeShift.employeeId} (${formatStaffRole(verifiedRole ?? activeShift.role)}) clocked out (${formatShiftDuration(durationMs)})`
    );
  }, [activeShift, requirePermission, showNotice, verifiedRole]);

  const handleCompleteEodCheckout = useCallback(
    (
      params: CompleteEodPayload
    ): { ok: boolean; report?: EodReport; message?: string } => {
      if (
        !requirePermission(
          'shift:eod_own',
          `Close EOD for shift ${activeShift?.id ?? 'none'}`,
          { auditAction: 'eod_closed' }
        )
      ) {
        return {
          ok: false,
          message: 'Authenticated shift permission required to close EOD.',
        };
      }

      const closure = closeShiftEod({
        activeShift,
        registerNumber: params.registerNumber,
        branchId: params.branchId,
        orders,
        eodReports,
        shiftLog,
        defaultTaxPercent: taxPercent,
        openingFloat: params.openingFloat,
        cashAdjustments: params.cashAdjustments,
        denominations: params.denominations,
        cashCounted: params.cashCounted,
        notes: params.notes,
        checkOutAt: params.checkOutAt,
        currencyCode: activeCurrency.code,
        precision: activePrecision,
      });

      if (!closure.ok || !closure.report || !closure.closedShift) {
        showNotice(closure.message ?? 'Unable to complete EOD check-out.');
        return { ok: false, message: closure.message };
      }

      const { report, closedShift, stampedOrders } = closure;
      if (stampedOrders) {
        setOrders(stampedOrders);
      }
      setEodReports((prev) => [report, ...prev].slice(0, 200));
      setShiftLog((prev) => [closedShift, ...prev].slice(0, 100));
      setActiveShift(null);
      setAuthSession(null);
      playPrintReceiptSound();

      const varianceLabel =
        report.varianceStatus === 'extra'
          ? `Cash Extra +${formatCurrency(report.cashVariance)}`
          : report.varianceStatus === 'short'
          ? `Cash Short ${formatCurrency(report.cashVariance)}`
          : 'Cash Balanced';
      showNotice(
        `EOD closed for ${report.employeeId} (${report.shiftId}) · ${varianceLabel}`
      );
      return { ok: true, report };
    },
    [
      activeCurrency.code,
      activePrecision,
      activeShift,
      eodReports,
      orders,
      requirePermission,
      shiftLog,
      showNotice,
      taxPercent,
    ]
  );

  // --- Category Menu CRUD Handlers ---
  const handleAddCategory = useCallback(
    (draft: CategoryDraft) => {
      if (
        !requirePermission('menu:manage', `Add category "${draft.label}"`, {
          auditAction: 'menu_changed',
        })
      ) {
        return;
      }
      const baseSlug = slugifyId(draft.label);
      const uniqueId = categories.some((c) => c.id === baseSlug)
        ? `${baseSlug}-${Date.now().toString(36).slice(-4)}`
        : baseSlug;

      const created: CategoryConfig = {
        id: uniqueId,
        label: draft.label,
        hasSizes: draft.hasSizes,
        iconKey: draft.iconKey,
        imageUrl: draft.imageUrl,
      };
      setCategories((prev) => [...prev, created]);
      setActiveCategory(created.id);
      showNotice(`Added category "${created.label}"`);
    },
    [categories, requirePermission, showNotice]
  );

  const handleUpdateCategory = useCallback(
    (id: CategoryId, draft: CategoryDraft) => {
      if (
        !requirePermission('menu:manage', `Update category "${draft.label}"`, {
          auditAction: 'menu_changed',
        })
      ) {
        return;
      }
      setCategories((prev) =>
        prev.map((cat) =>
          cat.id === id
            ? {
                ...cat,
                label: draft.label,
                hasSizes: draft.hasSizes,
                iconKey: draft.iconKey,
                imageUrl: draft.imageUrl,
              }
            : cat
        )
      );

      // Keep item pricing structures synchronized if sizing mode changed
      setMenuItems((prev) =>
        prev.map((item) => {
          if (item.category !== id) return item;
          if (draft.hasSizes && !item.sizePrices) {
            const med = roundCurrency(item.basePrice, activePrecision);
            return {
              ...item,
              sizePrices: {
                Small: roundCurrency(
                  Math.max(0.5, multiplyMoney(med, 0.85, activePrecision)),
                  activePrecision
                ),
                Medium: med,
                Large: multiplyMoney(med, 1.15, activePrecision),
              },
              defaultSize: 'Medium',
            };
          }
          if (!draft.hasSizes && item.sizePrices) {
            const { sizePrices: _removed, defaultSize: _def, ...rest } = item;
            return {
              ...rest,
              basePrice: roundCurrency(
                item.sizePrices.Medium ?? item.basePrice,
                activePrecision
              ),
            };
          }
          return item;
        })
      );

      showNotice(`Updated category "${draft.label}"`);
    },
    [activePrecision, requirePermission, showNotice]
  );

  const handleDeleteCategory = useCallback(
    (id: CategoryId) => {
      if (
        !requirePermission('menu:manage', `Delete category "${id}"`, {
          auditAction: 'menu_changed',
        })
      ) {
        return;
      }
      if (categories.length <= 1) {
        showNotice('At least one category must remain.');
        return;
      }
      const target = categories.find((c) => c.id === id);
      const remaining = categories.filter((c) => c.id !== id);
      setCategories(remaining);
      setMenuItems((prev) => prev.filter((item) => item.category !== id));
      if (activeCategory === id && remaining[0]) {
        setActiveCategory(remaining[0].id);
      }
      if (target) {
        showNotice(`Deleted category "${target.label}"`);
      }
    },
    [activeCategory, categories, requirePermission, showNotice]
  );

  // --- Menu Item CRUD Handlers ---
  const handleAddMenuItemToCatalog = useCallback(
    (draft: MenuItemDraft) => {
      if (
        !requirePermission(
          'menu:manage',
          `Add menu item "${draft.name}" (${draft.basePrice})`,
          { auditAction: 'menu_changed' }
        )
      ) {
        return;
      }
      const baseSlug = slugifyId(draft.name);
      const uniqueId = menuItems.some((m) => m.id === baseSlug)
        ? `${baseSlug}-${Date.now().toString(36).slice(-4)}`
        : baseSlug;

      const created: MenuItem = {
        id: uniqueId,
        category: draft.category,
        name: draft.name,
        basePrice: draft.basePrice,
        sizePrices: draft.sizePrices,
        defaultSize: draft.defaultSize,
        imageUrl: draft.imageUrl,
        artVariant: draft.artVariant,
      };
      setMenuItems((prev) => [...prev, created]);
      setActiveCategory(created.category);
      showNotice(`Added "${created.name}" to menu`);
    },
    [menuItems, requirePermission, showNotice]
  );

  const handleUpdateMenuItemInCatalog = useCallback(
    (id: string, draft: MenuItemDraft) => {
      if (
        !requirePermission(
          'price:modify',
          `Update menu item/price "${draft.name}" (base ${draft.basePrice})`,
          { auditAction: 'price_changed' }
        )
      ) {
        return;
      }
      setMenuItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                category: draft.category,
                name: draft.name,
                basePrice: draft.basePrice,
                sizePrices: draft.sizePrices,
                defaultSize: draft.defaultSize,
                imageUrl: draft.imageUrl,
                artVariant: draft.artVariant,
              }
            : item
        )
      );

      // Sync open-order receipt lines in real time while preserving completed historical receipts
      setOrders((prev) =>
        prev.map((order) => {
          if (order.status !== 'open') return order;
          let changed = false;
          const updatedItems = order.items.map((line) => {
            if (line.menuItemId !== id) return line;
            changed = true;
            const nextSize = draft.sizePrices
              ? line.size ?? draft.defaultSize ?? 'Medium'
              : undefined;
            const nextPrice =
              nextSize && draft.sizePrices
                ? draft.sizePrices[nextSize]
                : draft.basePrice;
            return {
              ...line,
              category: draft.category,
              name: draft.name,
              size: nextSize,
              unitPrice: nextPrice,
            };
          });
          return changed ? { ...order, items: updatedItems } : order;
        })
      );

      showNotice(`Updated "${draft.name}"`);
    },
    [requirePermission, showNotice]
  );

  const handleDeleteMenuItemFromCatalog = useCallback(
    (id: string) => {
      if (
        !requirePermission('menu:manage', `Delete menu item "${id}"`, {
          auditAction: 'menu_changed',
        })
      ) {
        return;
      }
      const target = menuItems.find((item) => item.id === id);
      setMenuItems((prev) => prev.filter((item) => item.id !== id));
      if (target) {
        showNotice(`Deleted "${target.name}" from menu`);
      }
    },
    [menuItems, requirePermission, showNotice]
  );

  const handleResetDefaultMenu = useCallback(() => {
    if (
      !requirePermission('menu:reset_defaults', 'Restore default menu catalog', {
        auditAction: 'menu_changed',
      })
    ) {
      return;
    }
    setCategories(CATEGORIES);
    setMenuItems(MENU_ITEMS);
    setActiveCategory('roasted-beans');
    showNotice('Restored default Thangam menu');
  }, [requirePermission, showNotice]);

  const handleSaveBrand = useCallback(
    (nextBrand: BrandSettings) => {
      if (
        !requirePermission(
          'settings:brand',
          `Update brand settings (${nextBrand.storeName})`,
          { auditAction: 'settings_changed' }
        )
      ) {
        return;
      }
      setBrandSettings(nextBrand);
      showNotice(`Updated brand, animation & home screen (${nextBrand.storeName})`);
    },
    [requirePermission, showNotice]
  );

  const handleResetBrand = useCallback(() => {
    if (
      !requirePermission('settings:brand', 'Reset brand settings to defaults', {
        auditAction: 'settings_changed',
      })
    ) {
      return;
    }
    setBrandSettings(DEFAULT_BRAND_SETTINGS);
    showNotice('Restored default Thangam Coffee logo & home screen');
  }, [requirePermission, showNotice]);

  const handleSaveEmployee = useCallback(
    (draft: {
      id: string;
      displayName: string;
      role: RbacRole;
      pin?: string;
      isActive: boolean;
    }): { ok: boolean; message?: string } => {
      const res = manageEmployeeAccount({
        session: authSession,
        activeShift,
        employees,
        draft,
      });
      if (!res.ok || !res.employees) {
        appendSecurityAudit({
          action: res.auditAction ?? 'permission_denied',
          outcome: 'denied',
          actorEmployeeId: authSession?.employeeId ?? activeShift?.employeeId,
          actorRole: verifiedRole ?? activeShift?.role,
          permission:
            draft.role === 'manager' || draft.role === 'super_admin'
              ? 'employee:manage_admins'
              : 'employee:manage',
          details:
            res.message ??
            `Rejected employee change for ${draft.id} (${draft.role})`,
        });
        showNotice(res.message ?? 'Not authorized.');
        return { ok: false, message: res.message };
      }

      setEmployees(res.employees);
      appendSecurityAudit({
        action: res.auditAction ?? 'employee_updated',
        outcome: 'allowed',
        actorEmployeeId: authSession?.employeeId,
        actorRole: verifiedRole ?? authSession?.role,
        permission:
          draft.role === 'manager' || draft.role === 'super_admin'
            ? 'employee:manage_admins'
            : 'employee:manage',
        details: `${res.auditAction === 'employee_created' ? 'Created' : 'Updated'} ${res.updatedEmployee?.id} as ${res.updatedEmployee?.role} (active=${res.updatedEmployee?.isActive})`,
      });
      showNotice(
        `Saved ${res.updatedEmployee?.id} (${res.updatedEmployee?.displayName})`
      );
      return { ok: true };
    },
    [
      activeShift,
      appendSecurityAudit,
      authSession,
      employees,
      showNotice,
      verifiedRole,
    ]
  );

  // --- Currency CRUD & Active/Deactive Handlers (Super Admin Only) ---
  const handleSelectActiveCurrency = useCallback(
    (id: string) => {
      if (
        !requirePermission('settings:currency', `Switch active currency to ${id}`, {
          auditAction: 'settings_changed',
        })
      ) {
        return;
      }
      const target = currencies.find((c) => c.id === id);
      if (!target) return;
      if (!target.isActive) {
        showNotice(`Activate ${target.code} before using it on the register.`);
        return;
      }
      setActiveCurrencyId(target.id);
      showNotice(`Switched POS currency to ${target.symbol} ${target.code}`);
    },
    [currencies, requirePermission, showNotice]
  );

  const handleAddCurrency = useCallback(
    (draft: CurrencyDraft) => {
      if (
        !requirePermission('settings:currency', `Add currency ${draft.code}`, {
          auditAction: 'settings_changed',
        })
      ) {
        return;
      }
      const baseSlug = slugifyId(draft.code || draft.name);
      const uniqueId = currencies.some((c) => c.id === baseSlug)
        ? `${baseSlug}-${Date.now().toString(36).slice(-4)}`
        : baseSlug;
      const created: CurrencyConfig = {
        id: uniqueId,
        code: draft.code,
        name: draft.name,
        symbol: draft.symbol,
        decimals: draft.decimals,
        symbolPosition: draft.symbolPosition,
        isActive: draft.isActive,
      };
      setCurrencies((prev) => [...prev, created]);
      showNotice(`Added currency ${created.symbol} ${created.code}`);
    },
    [currencies, requirePermission, showNotice]
  );

  const handleUpdateCurrency = useCallback(
    (id: string, draft: CurrencyDraft) => {
      if (
        !requirePermission('settings:currency', `Update currency ${draft.code}`, {
          auditAction: 'settings_changed',
        })
      ) {
        return;
      }
      const nextList = currencies.map((c) =>
        c.id === id
          ? {
              ...c,
              code: draft.code,
              name: draft.name,
              symbol: draft.symbol,
              decimals: draft.decimals,
              symbolPosition: draft.symbolPosition,
              isActive: draft.isActive,
            }
          : c
      );
      setCurrencies(nextList);
      if (id === activeCurrency.id && !draft.isActive) {
        const fallback = nextList.find((c) => c.isActive);
        if (fallback) {
          setActiveCurrencyId(fallback.id);
        }
      }
      showNotice(`Updated currency ${draft.symbol} ${draft.code}`);
    },
    [activeCurrency.id, currencies, requirePermission, showNotice]
  );

  const handleToggleCurrencyActive = useCallback(
    (id: string) => {
      if (
        !requirePermission('settings:currency', `Toggle currency ${id}`, {
          auditAction: 'settings_changed',
        })
      ) {
        return;
      }
      const target = currencies.find((c) => c.id === id);
      if (!target) return;
      const activeList = currencies.filter((c) => c.isActive);
      if (target.isActive && activeList.length <= 1) {
        showNotice('At least one currency must remain Active.');
        return;
      }

      const nextActive = !target.isActive;
      const updated = currencies.map((c) =>
        c.id === id ? { ...c, isActive: nextActive } : c
      );
      setCurrencies(updated);

      if (!nextActive && id === activeCurrency.id) {
        const fallback = updated.find((c) => c.isActive);
        if (fallback) {
          setActiveCurrencyId(fallback.id);
          showNotice(
            `Deactivated ${target.code} · Switched active currency to ${fallback.symbol} ${fallback.code}`
          );
          return;
        }
      }
      showNotice(
        nextActive
          ? `Activated currency ${target.symbol} ${target.code}`
          : `Deactivated currency ${target.symbol} ${target.code}`
      );
    },
    [activeCurrency.id, currencies, requirePermission, showNotice]
  );

  const handleDeleteCurrency = useCallback(
    (id: string) => {
      if (
        !requirePermission('settings:currency', `Delete currency ${id}`, {
          auditAction: 'settings_changed',
        })
      ) {
        return;
      }
      const target = currencies.find((c) => c.id === id);
      if (!target) return;
      const remaining = currencies.filter((c) => c.id !== id);
      if (!remaining.some((c) => c.isActive)) {
        showNotice('Cannot delete the last remaining active currency.');
        return;
      }
      setCurrencies(remaining);
      if (id === activeCurrency.id) {
        const fallback = remaining.find((c) => c.isActive);
        if (fallback) {
          setActiveCurrencyId(fallback.id);
        }
      }
      showNotice(`Deleted currency ${target.symbol} ${target.code}`);
    },
    [activeCurrency.id, currencies, requirePermission, showNotice]
  );

  const handleResetDefaultCurrencies = useCallback(() => {
    if (
      !requirePermission(
        'settings:currency',
        'Reset currencies to defaults',
        { auditAction: 'settings_changed' }
      )
    ) {
      return;
    }
    setCurrencies(DEFAULT_CURRENCIES);
    setActiveCurrencyId(DEFAULT_ACTIVE_CURRENCY.id);
    showNotice('Restored default currencies');
  }, [requirePermission, showNotice]);

  const recordOrderInCustomerHistory = useCallback(
    (orderToRecord: Order, timestamp: string) => {
      if (!orderToRecord.customerId || orderToRecord.items.length === 0) return;
      const orderTotals = calculateOrderTotals(
        orderToRecord.items,
        orderToRecord.paidInput,
        orderToRecord.taxRatePercent ?? taxPercent,
        orderToRecord.discountPercent ?? 0,
        orderToRecord.serviceChargePercent ?? 0,
        activePrecision
      );
      const summaryNames = orderToRecord.items.map((item) => item.name);
      const summary =
        summaryNames.length <= 2
          ? summaryNames.join(', ')
          : `${summaryNames.slice(0, 2).join(', ')} +${summaryNames.length - 2}`;

      const record: CustomerOrderRecord = {
        orderNumber: orderToRecord.orderNumber,
        total: orderTotals.total,
        itemCount: orderToRecord.items.length,
        timestamp,
        summary,
      };

      setCustomers((prev) =>
        prev.map((customer) => {
          if (customer.id !== orderToRecord.customerId) return customer;
          const filtered = customer.orderHistory.filter(
            (r) => r.orderNumber !== record.orderNumber
          );
          return {
            ...customer,
            orderHistory: [record, ...filtered].slice(0, 30),
          };
        })
      );
    },
    [activePrecision, taxPercent]
  );

  const handleSelectCustomer = useCallback(
    (customer: CustomerProfile | null) => {
      if (!ensureCurrentOrderMutable()) return;
      updateCurrentOrder((order) => ({
        ...order,
        customerId: customer?.id,
        customerName: customer?.name,
        customerPhone: customer?.phone,
      }));
      if (customer) {
        showNotice(`Assigned ${customer.name} to Order #${currentOrder.orderNumber}`);
      } else {
        showNotice(`Removed customer from Order #${currentOrder.orderNumber}`);
      }
    },
    [currentOrder.orderNumber, ensureCurrentOrderMutable, showNotice, updateCurrentOrder]
  );

  const handleAddCustomer = useCallback(
    (rawName: string, rawPhone: string): CustomerProfile | null => {
      if (!ensureCurrentOrderMutable()) return null;
      const name = rawName.trim();
      const phone = rawPhone.trim();
      if (!name && !phone) {
        showNotice('Enter a customer name or phone number.');
        return null;
      }

      const normalizedDigits = phone.replace(/\D/g, '');
      const existing = customers.find(
        (c) =>
          (normalizedDigits.length >= 4 &&
            c.phone.replace(/\D/g, '') === normalizedDigits) ||
          (name !== '' && c.name.toLowerCase() === name.toLowerCase())
      );

      if (existing) {
        handleSelectCustomer(existing);
        return existing;
      }

      const created: CustomerProfile = {
        id: createUid('cust'),
        name: name || phone,
        phone,
        createdAt: formatTimestampWithSeconds(),
        orderHistory: [],
      };
      setCustomers((prev) => [created, ...prev]);
      updateCurrentOrder((order) => ({
        ...order,
        customerId: created.id,
        customerName: created.name,
        customerPhone: created.phone,
      }));
      showNotice(`Added customer "${created.name}"`);
      return created;
    },
    [
      customers,
      ensureCurrentOrderMutable,
      handleSelectCustomer,
      showNotice,
      updateCurrentOrder,
    ]
  );

  const handleLoadOrder = useCallback(
    (orderNumber: number) => {
      const target = orders.find((o) => o.orderNumber === orderNumber);
      if (!target) return;
      setActiveOrderNumber(target.orderNumber);
      const lastItem = target.items[target.items.length - 1] ?? null;
      setSelectedLineId(lastItem ? lastItem.id : null);
      if (lastItem) {
        setActiveCategory(lastItem.category);
      }
      showNotice(`Loaded Order #${target.orderNumber}`);
    },
    [orders, showNotice]
  );

  const buildActorContext = useCallback(
    (nowDate: Date = new Date()) => ({
      employeeId: activeShift?.employeeId,
      employeeRole: activeShift?.role,
      shiftId: activeShift?.id,
      branchId:
        activeShift?.branchId ?? normalizeBranchId(brandSettings.storeBranch),
      registerNumber:
        activeShift?.registerNumber ??
        (currentOrder.registerNumber || DEFAULT_REGISTER_NUMBER),
      currencyCode: activeCurrency.code,
      nowMs: nowDate.getTime(),
      timestamp: formatTimestampWithSeconds(nowDate),
    }),
    [
      activeCurrency.code,
      activeShift,
      brandSettings.storeBranch,
      currentOrder.registerNumber,
    ]
  );

  const handleCompleteOrder = useCallback(() => {
    if (
      !requirePermission(
        'pos:operate',
        `Complete payment on Order #${currentOrder.orderNumber}`,
        { orderNumber: currentOrder.orderNumber }
      )
    ) {
      return false;
    }

    const shiftGuard = validateShiftTransactionAccess(
      currentOrder,
      activeShift,
      eodReports,
      shiftLog
    );
    if (!shiftGuard.ok) {
      showNotice(shiftGuard.message ?? 'Transaction blocked for this shift.');
      return false;
    }

    const nowDate = new Date();
    const actorCtx = buildActorContext(nowDate);
    const result = completeOrderWithPayment(currentOrder, totals, actorCtx);
    appendOrderAuditEntries(result.auditEntries);

    if (!result.ok) {
      if (result.reason === 'duplicate_payment') {
        updateCurrentOrder(() => result.order);
        showNotice(
          `Duplicate payment blocked: Order #${currentOrder.orderNumber} is already settled.`
        );
      } else if (result.reason === 'insufficient_payment') {
        showNotice(
          `Collect remaining balance ${formatCurrency(result.balanceDue ?? 0)} before completing Order #${currentOrder.orderNumber}.`
        );
      } else if (result.reason === 'empty_order') {
        showNotice('Add at least one item before completing the order.');
      } else {
        showNotice(
          `Order #${currentOrder.orderNumber} is ${currentOrder.status} and cannot be modified.`
        );
      }
      return false;
    }

    if (currentOrder.customerId) {
      recordOrderInCustomerHistory(result.order, actorCtx.timestamp!);
    }
    updateCurrentOrder(() => result.order);
    showNotice(
      `Order #${currentOrder.orderNumber} paid (${formatCurrency(totals.total)}) & completed`
    );
    return true;
  }, [
    activeShift,
    appendOrderAuditEntries,
    buildActorContext,
    currentOrder,
    eodReports,
    recordOrderInCustomerHistory,
    requirePermission,
    shiftLog,
    showNotice,
    totals,
    updateCurrentOrder,
  ]);

  const handleNextOrder = useCallback(() => {
    const nowDate = new Date();
    const nowStamp = formatTimestampWithSeconds(nowDate);
    const actorCtx = buildActorContext(nowDate);

    let finalizedCurrentOrder: Order = currentOrder;
    let noticeMsg: string | null = null;

    if (currentOrder.status === 'open' && currentOrder.items.length > 0) {
      const transition = completeOrderWithPayment(currentOrder, totals, actorCtx);
      appendOrderAuditEntries(transition.auditEntries);
      if (transition.ok) {
        finalizedCurrentOrder = transition.order;
        if (currentOrder.customerId) {
          recordOrderInCustomerHistory(transition.order, nowStamp);
        }
      } else {
        // Prevent unpaid order completion: keep unpaid/partial open ticket parked as 'open'
        finalizedCurrentOrder = {
          ...transition.order,
          paymentStatus: derivePaymentStatus(transition.order, totals),
        };
        if (transition.reason === 'insufficient_payment') {
          noticeMsg = `Order #${currentOrder.orderNumber} has balance due ${formatCurrency(
            transition.balanceDue ?? 0
          )} — kept Open`;
        }
      }
    }

    const maxOrderNum = orders.reduce(
      (max, o) => Math.max(max, o.orderNumber),
      activeOrderNumber
    );
    const nextOrderNumber = maxOrderNum + 1;

    const newOrder: Order = {
      orderNumber: nextOrderNumber,
      registerNumber:
        activeShift?.registerNumber ??
        (currentOrder.registerNumber || DEFAULT_REGISTER_NUMBER),
      branchId:
        activeShift?.branchId ?? normalizeBranchId(brandSettings.storeBranch),
      shiftId: activeShift?.id,
      location: currentOrder.location,
      paymentType: 'Cash',
      items: [],
      paidInput: '',
      taxRatePercent: taxPercent,
      discountPercent: 0,
      serviceChargePercent: 0,
      currencyCode: activeCurrency.code,
      employeeId: activeShift?.employeeId,
      employeeRole: activeShift?.role,
      createdAt: nowStamp,
      status: 'open',
      paymentStatus: 'unpaid',
    };

    setOrders((prev) => {
      const hasCurrent = prev.some((o) => o.orderNumber === activeOrderNumber);
      const updatedPrev = hasCurrent
        ? prev.map((o) =>
            o.orderNumber === activeOrderNumber ? finalizedCurrentOrder : o
          )
        : currentOrder.items.length > 0
        ? [...prev, finalizedCurrentOrder]
        : prev;
      return [...updatedPrev, newOrder];
    });
    setActiveOrderNumber(nextOrderNumber);
    setSelectedLineId(null);
    setShowPrintModal(false);
    showNotice(
      noticeMsg
        ? `${noticeMsg} · Started Order #${nextOrderNumber}`
        : `Started Order #${nextOrderNumber}`
    );
  }, [
    activeCurrency.code,
    activeOrderNumber,
    activeShift,
    appendOrderAuditEntries,
    buildActorContext,
    currentOrder,
    orders,
    recordOrderInCustomerHistory,
    showNotice,
    taxPercent,
    totals,
  ]);

  const handleVoidOrder = useCallback(
    (reason?: string) => {
      if (currentOrder.status !== 'open') {
        showNotice(
          `Order #${currentOrder.orderNumber} is ${currentOrder.status} and cannot be voided.`
        );
        return;
      }

      const executeVoid = (authorizerId?: string) => {
        if (printTimerRef.current !== null) {
          window.clearTimeout(printTimerRef.current);
          printTimerRef.current = null;
        }

        const voidedOrderNumber = currentOrder.orderNumber;
        const actorCtx = buildActorContext(new Date());
        const combinedReason = authorizerId
          ? `${reason?.trim() || 'Cashier voided open order'} (Authorized by ${authorizerId})`
          : reason;
        const transition = voidOrCancelOrder(currentOrder, {
          reason: combinedReason,
          context: actorCtx,
        });
        appendOrderAuditEntries(transition.auditEntries);

        const updatedOrders = orders.some(
          (o) => o.orderNumber === voidedOrderNumber
        )
          ? orders.map((o) =>
              o.orderNumber === voidedOrderNumber ? transition.order : o
            )
          : [...orders, transition.order];

        const remainingOpenOrders = updatedOrders
          .filter((o) => o.status === 'open')
          .sort((a, b) => b.orderNumber - a.orderNumber);

        setShowPrintModal(false);
        setIsPrintingReceipt(false);

        if (remainingOpenOrders.length > 0) {
          const nextActive = remainingOpenOrders[0];
          setOrders(updatedOrders);
          setActiveOrderNumber(nextActive.orderNumber);
          const lastLine = nextActive.items[nextActive.items.length - 1] ?? null;
          setSelectedLineId(lastLine ? lastLine.id : null);
          if (lastLine) {
            setActiveCategory(lastLine.category);
          }
          showNotice(
            `Order #${voidedOrderNumber} ${transition.order.status} (audit logged) · Active: Order #${nextActive.orderNumber}`
          );
          return;
        }

        const maxOrderNum = updatedOrders.reduce(
          (max, o) => Math.max(max, o.orderNumber),
          voidedOrderNumber
        );
        const freshOrderNumber = maxOrderNum + 1;
        const freshOrder: Order = {
          orderNumber: freshOrderNumber,
          registerNumber:
            activeShift?.registerNumber ??
            (currentOrder.registerNumber || DEFAULT_REGISTER_NUMBER),
          branchId:
            activeShift?.branchId ?? normalizeBranchId(brandSettings.storeBranch),
          shiftId: activeShift?.id,
          location: currentOrder.location,
          paymentType: 'Cash',
          items: [],
          paidInput: '',
          taxRatePercent: taxPercent,
          discountPercent: 0,
          serviceChargePercent: 0,
          currencyCode: activeCurrency.code,
          employeeId: activeShift?.employeeId,
          employeeRole: activeShift?.role,
          createdAt: formatTimestampWithSeconds(),
          status: 'open',
          paymentStatus: 'unpaid',
        };

        setOrders([...updatedOrders, freshOrder]);
        setActiveOrderNumber(freshOrderNumber);
        setSelectedLineId(null);
        showNotice(`Order #${voidedOrderNumber} ${transition.order.status} (audit logged)`);
      };

      authorizeWithOptionalOverride({
        permission: 'order:void',
        actionLabel: `Void Order #${currentOrder.orderNumber}${
          reason?.trim() ? ` (${reason.trim()})` : ''
        }`,
        orderNumber: currentOrder.orderNumber,
        auditAction: 'void_executed',
        execute: executeVoid,
      });
    },
    [
      activeCurrency.code,
      activeShift,
      appendOrderAuditEntries,
      authorizeWithOptionalOverride,
      brandSettings.storeBranch,
      buildActorContext,
      currentOrder,
      orders,
      showNotice,
      taxPercent,
    ]
  );

  const handleRefundOrder = useCallback(
    (reason: string) => {
      if (
        currentOrder.shiftId &&
        isShiftClosed(currentOrder.shiftId, eodReports, shiftLog) &&
        !activeShift
      ) {
        showNotice(
          `Shift ${currentOrder.shiftId} is closed. Clock in to an open shift before issuing a post-close refund.`
        );
        return false;
      }
      if (activeShift && isShiftClosed(activeShift.id, eodReports, shiftLog)) {
        showNotice(`Active shift ${activeShift.id} is closed.`);
        return false;
      }
      if (!reason.trim()) {
        showNotice('Enter a refund reason before issuing a refund.');
        return false;
      }

      const executeRefund = (authorizerId?: string) => {
        const actorCtx = buildActorContext(new Date());
        const combinedReason = authorizerId
          ? `${reason.trim()} (Authorized by ${authorizerId})`
          : reason.trim();
        const transition = refundCompletedOrder(currentOrder, totals, {
          reason: combinedReason,
          context: actorCtx,
        });
        if (!transition.ok) {
          showNotice(
            `Order #${currentOrder.orderNumber} cannot be refunded (${transition.reason}).`
          );
          return;
        }
        appendOrderAuditEntries(transition.auditEntries);
        updateCurrentOrder(() => transition.order);
        showNotice(
          `Refunded Order #${currentOrder.orderNumber} (${formatCurrency(totals.total)}) · Audit logged`
        );
      };

      const ranImmediately = authorizeWithOptionalOverride({
        permission: 'order:refund',
        actionLabel: `Refund Order #${currentOrder.orderNumber} (${formatCurrency(totals.total)}): ${reason.trim()}`,
        orderNumber: currentOrder.orderNumber,
        auditAction: 'refund_executed',
        execute: executeRefund,
      });
      // Close inline refund form if immediately authorized or handed off to Supervisor override modal
      return ranImmediately || Boolean(authSession && verifiedSessionResult.ok);
    },
    [
      activeShift,
      appendOrderAuditEntries,
      authSession,
      authorizeWithOptionalOverride,
      buildActorContext,
      currentOrder,
      eodReports,
      shiftLog,
      showNotice,
      totals,
      updateCurrentOrder,
      verifiedSessionResult.ok,
    ]
  );

  const handlePrintOrder = useCallback(() => {
    if (currentOrder.items.length === 0) {
      showNotice('Add at least one item before printing the order.');
      return;
    }
    const nowDate = new Date();
    const actorCtx = buildActorContext(nowDate);
    setLiveTimestamp(actorCtx.timestamp!);

    // Receipt printing strictly logs print timestamp & audit entry; never alters payment/order status
    const printResult = recordReceiptPrint(currentOrder, actorCtx);
    appendOrderAuditEntries(printResult.auditEntries);
    updateCurrentOrder(() => printResult.order);

    playPrintReceiptSound();
    setIsPrintingReceipt(true);
    showNotice(`Printing Order #${currentOrder.orderNumber}...`);

    if (printTimerRef.current !== null) {
      window.clearTimeout(printTimerRef.current);
    }
    printTimerRef.current = window.setTimeout(() => {
      setIsPrintingReceipt(false);
      setShowPrintModal(true);
      printTimerRef.current = null;
    }, 680);
  }, [
    appendOrderAuditEntries,
    buildActorContext,
    currentOrder,
    showNotice,
    updateCurrentOrder,
  ]);

  const handleConfirmBrowserPrint = useCallback(() => {
    const nowDate = new Date();
    const actorCtx = buildActorContext(nowDate);
    const printedOrderNumber = currentOrder.orderNumber;
    setLiveTimestamp(actorCtx.timestamp!);

    // Receipt printing NEVER mutates paymentStatus or marks unpaid orders completed
    const printResult = recordReceiptPrint(currentOrder, actorCtx);
    appendOrderAuditEntries(printResult.auditEntries);
    updateCurrentOrder(() => printResult.order);
    playPrintReceiptSound();

    const handleAfterPrint = () => {
      setShowPrintModal(false);
      showNotice(`Receipt printed for Order #${printedOrderNumber}`);
    };

    window.addEventListener('afterprint', handleAfterPrint, { once: true });
    window.requestAnimationFrame(() => {
      window.print();
    });
  }, [
    appendOrderAuditEntries,
    buildActorContext,
    currentOrder,
    showNotice,
    updateCurrentOrder,
  ]);

  // Determine which add-ins are active on the currently selected line
  const activeAddInMap = useMemo(() => {
    const map = new Map<string, ModifierType>();
    if (selectedLine) {
      for (const entry of selectedLine.addIns) {
        map.set(entry.addInId, entry.modifier);
      }
    }
    return map;
  }, [selectedLine]);

  // Item info bar displays selected line item if present, else nothing/dash
  const infoItemName = selectedLine?.name ?? '—';
  const infoSize = selectedLine?.size ?? '';
  const infoPrice = selectedLine ? formatCurrency(selectedLine.unitPrice) : '—';
  const isTabletOrderView = mobileTab === 'menu' || mobileTab === 'customize';
  const isTabletPayView = mobileTab === 'receipt' || mobileTab === 'checkout';

  const homeThemeClass =
    HOME_THEME_BACKGROUNDS[brandSettings.homeTheme ?? 'warm-latte'] ??
    HOME_THEME_BACKGROUNDS['warm-latte'];
  const isShowcaseHeader = brandSettings.headerStyle === 'showcase';

  return (
    <div
      className={`min-h-screen w-full bg-gradient-to-b ${homeThemeClass} text-[#3d2415] flex flex-col transition-colors duration-300`}
    >
      {/* Main POS Terminal Board */}
      <div className="w-full max-w-[1440px] mx-auto px-2.5 sm:px-5 pt-2.5 sm:pt-3 pb-24 xl:pb-3 flex-1 flex flex-col">
        {/* Optional Customizable Home Screen Welcome Banner */}
        {brandSettings.showHomeBanner && brandSettings.homeBannerText?.trim() && (
          <div className="mb-2 px-3.5 py-1.5 rounded-lg bg-[#4a2b1a] text-[#fdf6ee] text-[12px] font-semibold tracking-wide text-center shadow-xs">
            {brandSettings.homeBannerText.trim()}
          </div>
        )}

        {/* Top Brand Header — Responsive across Phone, Tablet & Desktop */}
        <header
          className={`flex flex-col ${
            isShowcaseHeader ? 'gap-2.5' : 'xl:flex-row xl:items-center xl:justify-between gap-2.5'
          } pb-2.5 sm:pb-3 pt-0.5`}
        >
          {/* Center Brand Logo & Animated POS Title */}
          <div
            className={`${
              isShowcaseHeader
                ? 'order-1 w-full rounded-xl bg-white/45 border border-[#ccb49a] py-2 px-3 shadow-2xs'
                : 'order-1 xl:order-2'
            } flex items-center justify-center`}
          >
            {canManageBrand ? (
              <button
                type="button"
                onClick={() => setShowBrandModal(true)}
                title="Click to customize logo, brand title animation & home screen"
                aria-label="Customize store logo, animation, and home screen"
                className="group inline-flex items-center gap-2.5 sm:gap-3.5 px-2.5 py-1 rounded-xl hover:bg-[#eadcc9]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8f6545] transition-colors cursor-pointer max-w-full"
              >
                <span className="relative shrink-0">
                  <FreddersEmblem
                    brand={brandSettings}
                    className={`${
                      isShowcaseHeader
                        ? 'w-12 h-12 sm:w-14 sm:h-14'
                        : 'w-10 h-10 sm:w-11 sm:h-11'
                    } drop-shadow-xs`}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#4a2b1a] text-[#fdf6ee] border border-[#f6efe6] flex items-center justify-center shadow-xs group-hover:scale-110 transition-transform"
                  >
                    <Pencil className="w-2.5 h-2.5" />
                  </span>
                </span>
                <h1 className="sr-only">
                  {brandSettings.storeName} — {brandSettings.posTitle}
                </h1>
                <AnimatedBrandTitle
                  storeName={brandSettings.storeName}
                  posTitle={brandSettings.posTitle}
                  animation={brandSettings.titleAnimation ?? 'shimmer'}
                />
              </button>
            ) : (
              <div className="inline-flex items-center gap-2.5 sm:gap-3.5 px-2.5 py-1 max-w-full">
                <span className="relative shrink-0">
                  <FreddersEmblem
                    brand={brandSettings}
                    className={`${
                      isShowcaseHeader
                        ? 'w-12 h-12 sm:w-14 sm:h-14'
                        : 'w-10 h-10 sm:w-11 sm:h-11'
                    } drop-shadow-xs`}
                  />
                </span>
                <h1 className="sr-only">
                  {brandSettings.storeName} — {brandSettings.posTitle}
                </h1>
                <AnimatedBrandTitle
                  storeName={brandSettings.storeName}
                  posTitle={brandSettings.posTitle}
                  animation={brandSettings.titleAnimation ?? 'shimmer'}
                />
              </div>
            )}
          </div>

          {/* Left Shift Controls & Right Management Actions (Manager & Super Admin Only) */}
          <div
            className={`order-2 ${
              isShowcaseHeader
                ? 'flex flex-wrap items-center justify-between gap-2'
                : 'xl:order-1 flex flex-wrap items-center justify-between gap-2 xl:contents'
            }`}
          >
            <div className="flex items-center shrink-0 xl:order-1">
              <EmployeeShiftControl
                activeShift={activeShift}
                shiftLog={shiftLog}
                eodCount={eodReports.length}
                onRequestClockIn={handleRequestClockIn}
                onCheckoutToEod={handleCheckoutToEod}
                onOpenEod={() => {
                  setEodOpenedByCheckout(false);
                  setShowEodModal(true);
                }}
                onNotify={showNotice}
              />
            </div>

            {(canManageCurrency ||
              canManageBrand ||
              canManageMenu ||
              canViewSalesSummary ||
              canManageEmployees ||
              canViewSecurityAudit) ? (
              <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 xl:order-3 flex-wrap">
                {canManageCurrency && (
                  <button
                    type="button"
                    onClick={() => setShowCurrencyModal(true)}
                    title="Super Admin: Add, edit, activate/deactivate, delete or switch currency"
                    className="pos-tile h-9 px-2.5 sm:px-3 rounded-lg flex items-center gap-1.5 text-[12px] sm:text-[12.5px] font-bold text-[#442818] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Coins
                      className="w-3.5 h-3.5 text-[#5c3620] shrink-0"
                      strokeWidth={2.2}
                    />
                    <span className="font-mono">
                      {activeCurrency.symbol} {activeCurrency.code}
                    </span>
                  </button>
                )}

                {canManageBrand && (
                  <button
                    type="button"
                    onClick={() => setShowBrandModal(true)}
                    title="Change store logo, title animation & home screen"
                    className="pos-tile h-9 px-2.5 sm:px-3 rounded-lg flex items-center gap-1.5 text-[12px] sm:text-[12.5px] font-bold text-[#442818] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Pencil
                      className="w-3.5 h-3.5 text-[#5c3620] shrink-0"
                      strokeWidth={2.3}
                    />
                    <span className="hidden sm:inline">Home &amp; Logo</span>
                    <span className="sm:hidden">Logo</span>
                  </button>
                )}

                {canManageMenu && (
                  <button
                    type="button"
                    onClick={() => setShowMenuManager(true)}
                    className="pos-tile h-9 px-2.5 sm:px-3 rounded-lg flex items-center gap-1.5 text-[12px] sm:text-[12.5px] font-bold text-[#442818] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <SlidersHorizontal
                      className="w-4 h-4 text-[#5c3620] shrink-0"
                      strokeWidth={2.2}
                    />
                    <span className="hidden sm:inline">Manage Menu</span>
                    <span className="sm:hidden">Menu</span>
                  </button>
                )}

                {canViewSalesSummary && (
                  <button
                    type="button"
                    onClick={() => {
                      setSummaryRefreshToken((n) => n + 1);
                      setShowSalesSummary(true);
                    }}
                    className="pos-tile h-9 px-2.5 sm:px-3 rounded-lg flex items-center gap-1.5 text-[12px] sm:text-[12.5px] font-bold text-[#442818] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <BarChart3
                      className="w-4 h-4 text-[#5c3620] shrink-0"
                      strokeWidth={2.2}
                    />
                    <span className="hidden sm:inline">Sales Summary</span>
                    <span className="sm:hidden">Sales</span>
                  </button>
                )}

                {(canManageEmployees || canViewSecurityAudit) && (
                  <button
                    type="button"
                    onClick={() => setShowStaffSecurityModal(true)}
                    className="pos-tile h-9 px-2.5 sm:px-3 rounded-lg flex items-center gap-1.5 text-[12px] sm:text-[12.5px] font-bold text-[#442818] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ShieldCheck
                      className="w-4 h-4 text-[#2d5a3b] shrink-0"
                      strokeWidth={2.2}
                    />
                    <span className="hidden sm:inline">Staff &amp; Security</span>
                    <span className="sm:hidden">Security</span>
                  </button>
                )}
              </div>
            ) : (
              <div
                aria-hidden="true"
                className="hidden xl:block xl:order-3 xl:min-w-[260px]"
              />
            )}
          </div>
        </header>

        {/* 5-Column POS Operational Grid — Adapts cleanly to Mobile Tabs, Tablet Split, and Full Desktop */}
        <main className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[126px_minmax(240px,1.08fr)_minmax(235px,0.96fr)_minmax(290px,1.18fr)_206px] gap-3 sm:gap-3.5 flex-1 items-stretch">
          {/* COLUMN 1: Category Rail */}
          <nav
            aria-label="Menu categories"
            className={`${
              mobileTab === 'menu' ? 'flex' : 'hidden'
            } ${
              isTabletOrderView ? 'md:grid' : 'md:hidden'
            } xl:grid overflow-x-auto md:overflow-x-visible md:col-span-2 xl:col-span-1 md:grid-cols-6 xl:grid-cols-1 gap-2 sm:gap-2.5 content-start pb-1 md:pb-0 xl:max-h-[690px] xl:overflow-y-auto pos-scroll pr-0.5`}
          >
            {categories.map((category) => {
              const isActive = category.id === activeCategoryConfig.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setActiveCategory(category.id)}
                  aria-pressed={isActive}
                  className={`rounded-xl px-2.5 py-2 sm:py-2.5 min-w-[82px] md:min-w-0 min-h-[76px] md:min-h-[88px] xl:min-h-[104px] shrink-0 flex flex-col items-center justify-center gap-1 sm:gap-1.5 cursor-pointer ${
                    isActive ? 'pos-tile-active' : 'pos-tile'
                  }`}
                >
                  <CategoryIcon
                    category={category.id}
                    iconKey={category.iconKey}
                    imageUrl={category.imageUrl}
                    label={category.label}
                    className="w-8 h-8 sm:w-10 sm:h-10 shrink-0"
                  />
                  <span className="text-[12px] sm:text-[13px] font-semibold text-[#472918] leading-tight text-center">
                    {category.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* COLUMN 2: 2x5 Menu Product Grid */}
          <section
            aria-label={`${activeCategoryConfig.label} menu items`}
            className={`${
              mobileTab === 'menu' ? 'grid' : 'hidden'
            } ${
              isTabletOrderView ? 'md:grid' : 'md:hidden'
            } xl:grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 gap-2.5 content-start xl:max-h-[690px] xl:overflow-y-auto pos-scroll pr-0.5`}
          >
            {/* Mobile quick-jump bar for customizing the most recently tapped item */}
            {selectedLine && (
              <div className="col-span-2 sm:col-span-3 md:hidden pos-panel rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#75553e]">
                    Active Item
                  </div>
                  <div className="text-[13px] font-bold text-[#3d2415] truncate">
                    {selectedLine.name}
                    {selectedLine.size ? ` · ${selectedLine.size}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileTab('customize')}
                  className="px-3 py-1.5 rounded-lg bg-[#4a2b1a] text-[#fdf6ee] text-[12px] font-semibold shrink-0 cursor-pointer"
                >
                  Size &amp; Add-Ins
                </button>
              </div>
            )}

            {categoryMenuItems.length === 0 ? (
              <div className="col-span-2 sm:col-span-3 md:col-span-2 pos-panel rounded-xl py-14 px-4 flex flex-col items-center justify-center text-center gap-2.5">
                <p className="text-[14px] font-semibold text-[#472918]">
                  No items in {activeCategoryConfig.label} yet
                </p>
                <p className="text-[12px] text-[#75553e] max-w-[220px]">
                  {canManageMenu
                    ? 'Add your first product to start ringing up orders in this category.'
                    : 'Ask a Manager or Super Admin to add products to this category.'}
                </p>
                {canManageMenu && (
                  <button
                    type="button"
                    onClick={() => setShowMenuManager(true)}
                    className="mt-1 px-3.5 py-2 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Menu Item</span>
                  </button>
                )}
              </div>
            ) : (
              categoryMenuItems.map((item) => {
                const isSelected = selectedLine?.menuItemId === item.id;
                const displayPrice = item.sizePrices
                  ? item.sizePrices[preferredSize]
                  : item.basePrice;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleAddMenuItem(item)}
                    className={`group rounded-xl px-2.5 py-2.5 min-h-[112px] sm:min-h-[118px] xl:min-h-[127px] flex flex-col items-center justify-between text-center cursor-pointer relative ${
                      isSelected ? 'pos-tile-active' : 'pos-tile'
                    }`}
                  >
                    <span className="absolute top-1.5 right-2 text-[10.5px] font-mono font-semibold tabular-nums text-[#7b583e] opacity-80 group-hover:opacity-100">
                      {formatCurrency(displayPrice)}
                    </span>
                    <div className="flex-1 flex items-center justify-center pt-2">
                      <ProductArtwork item={item} />
                    </div>
                    <span className="text-[13px] font-medium text-[#3e2415] leading-snug line-clamp-2 w-full pt-1">
                      {item.name}
                    </span>
                  </button>
                );
              })
            )}
          </section>

          {/* COLUMN 3: SIZE, Selected Item Details & ADD-INS */}
          <section
            aria-label="Item customization"
            className={`${
              mobileTab === 'customize' ? 'flex' : 'hidden'
            } ${
              isTabletOrderView ? 'md:flex' : 'md:hidden'
            } xl:flex flex-col gap-2.5`}
          >
            {/* SIZE Panel */}
            <div className="pos-panel rounded-xl p-2.5 min-h-[118px] flex flex-col">
              <h2 className="text-center text-[12px] font-bold tracking-[0.06em] text-[#55341f] mb-2">
                SIZE
              </h2>

              {activeCategoryConfig.hasSizes ? (
                <div className="grid grid-cols-3 gap-2 flex-1 items-center">
                  {SIZES.map((size) => {
                    const currentSize =
                      selectedLine && selectedLine.category === activeCategory
                        ? selectedLine.size
                        : preferredSize;
                    const isSizeActive = currentSize === size;
                    const priceForSize =
                      selectedMenuItem &&
                      selectedMenuItem.category === activeCategory &&
                      selectedMenuItem.sizePrices
                        ? selectedMenuItem.sizePrices[size]
                        : null;

                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => handleSelectSize(size)}
                        aria-pressed={isSizeActive}
                        className={`rounded-lg py-2.5 px-1.5 flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          isSizeActive ? 'pos-tile-active' : 'pos-tile'
                        }`}
                      >
                        <span className="text-[12.5px] font-bold text-[#422616]">
                          {size}
                        </span>
                        {priceForSize !== null && (
                          <span className="text-[11px] font-mono tabular-nums text-[#6d4a32]">
                            {formatCurrency(priceForSize)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center">
                  <span className="text-[11.5px] text-[#9b826d] italic">
                    Standard single size
                  </span>
                </div>
              )}
            </div>

            {/* Selected Item Summary Box */}
            <div className="pos-panel rounded-lg px-3 py-2 text-[12.5px] leading-snug text-[#3d2415]">
              <div className="flex items-center gap-1.5 truncate">
                <span className="font-semibold text-[#5a3924]">Item:</span>
                <span className="font-medium truncate">{infoItemName}</span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#5a3924]">Size:</span>
                  <span>{infoSize}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#5a3924]">Price:</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {infoPrice}
                  </span>
                </div>
              </div>
            </div>

            {/* ADD-INS Panel */}
            <div className="pos-panel rounded-xl p-2.5 flex-1 flex flex-col">
              <h2 className="text-center text-[12px] font-bold tracking-[0.06em] text-[#55341f] mb-2">
                ADD-INS
              </h2>

              {/* Modifier Prefix Bar: No | Add | Lite | Extra */}
              <div className="grid grid-cols-4 gap-1.5 mb-2.5">
                {MODIFIERS.map((modifier) => {
                  const isActive = activeModifier === modifier;
                  return (
                    <button
                      key={modifier}
                      type="button"
                      onClick={() => setActiveModifier(modifier)}
                      aria-pressed={isActive}
                      className={`h-8 rounded-md text-[12px] font-semibold text-[#422616] cursor-pointer whitespace-nowrap ${
                        isActive ? 'pos-tile-active' : 'pos-tile'
                      }`}
                    >
                      {modifier}
                    </button>
                  );
                })}
              </div>

              {/* Add-In Options 2-Column Grid */}
              <div className="grid grid-cols-2 gap-2 content-start overflow-y-auto pos-scroll pr-0.5 flex-1">
                {categoryAddIns.map((addIn) => {
                  const appliedModifier = activeAddInMap.get(addIn.id);
                  const isApplied = Boolean(appliedModifier);

                  return (
                    <button
                      key={addIn.id}
                      type="button"
                      onClick={() => handleToggleAddIn(addIn)}
                      className={`rounded-xl px-2 py-2 min-h-[78px] flex flex-col items-center justify-between text-center cursor-pointer relative ${
                        isApplied ? 'pos-tile-active' : 'pos-tile'
                      }`}
                    >
                      {addIn.price > 0 && (
                        <span className="absolute top-1 right-1.5 text-[10px] font-mono tabular-nums text-[#7a563c]">
                          +{formatCurrency(addIn.price)}
                        </span>
                      )}
                      {appliedModifier && (
                        <span className="absolute top-1 left-1.5 text-[9.5px] font-bold uppercase tracking-wide text-[#5a2f18]">
                          {appliedModifier}
                        </span>
                      )}
                      <div className="flex-1 flex items-center justify-center pt-1">
                        <AddInArtwork artKey={addIn.artKey} />
                      </div>
                      <span className="text-[12px] font-medium text-[#3e2415] leading-tight mt-0.5">
                        {addIn.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* COLUMN 4: Live Thermal Paper Receipt */}
          <section
            aria-label="Order receipt"
            className={`${
              mobileTab === 'receipt' ? 'flex' : 'hidden'
            } ${
              isTabletPayView ? 'md:flex' : 'md:hidden'
            } xl:flex flex-col min-h-[480px] sm:min-h-[540px] xl:min-h-[650px]`}
          >
            <ThermalReceipt
              order={currentOrder}
              totals={totals}
              selectedLineId={selectedLineId}
              onSelectLine={handleSelectReceiptLine}
              onRemoveLine={handleRemoveLine}
              onRemoveAddIn={handleRemoveAddIn}
              onClearAll={handleClearReceipt}
              liveTimestamp={liveTimestamp}
              isPrinting={isPrintingReceipt}
              brand={brandSettings}
            />
          </section>

          {/* COLUMN 5: Search Order, Order Summary & Cash Register Keypad */}
          <div
            className={`${
              mobileTab === 'checkout' ? 'block' : 'hidden'
            } ${isTabletPayView ? 'md:block' : 'md:hidden'} xl:block w-full`}
          >
            <OrderSummaryPanel
              order={currentOrder}
              totals={totals}
              allOrders={orders}
              customers={customers}
              taxPercent={effectiveTaxPercent}
              isLocked={currentOrderLocked}
              onChangeTaxPercent={handleChangeTaxPercent}
              onChangeDiscountPercent={handleChangeDiscountPercent}
              onLoadOrder={handleLoadOrder}
              onSelectCustomer={handleSelectCustomer}
              onAddCustomer={handleAddCustomer}
              onChangeRegister={handleChangeRegister}
              onChangeLocation={handleChangeLocation}
              onChangePaymentType={handleChangePaymentType}
              onKeypadPress={handleKeypadPress}
              onFillExactAmount={handleFillExactAmount}
              onCompleteOrder={handleCompleteOrder}
              onPrintOrder={handlePrintOrder}
              onNextOrder={handleNextOrder}
              onVoidOrder={handleVoidOrder}
              onRefundOrder={handleRefundOrder}
            />
          </div>
        </main>
      </div>

      {/* Responsive Bottom Navigation Dock for Phones (< md) & Tablets (md..lg) */}
      <nav
        aria-label="POS workspace switcher"
        className="fixed bottom-0 inset-x-0 z-30 xl:hidden bg-[#f6efe6]/95 backdrop-blur-md border-t border-[#c4a88c] shadow-[0_-4px_14px_rgba(54,32,18,0.12)] px-2 pt-1.5 safe-area-pb"
      >
        {/* Phone 4-Tab Bar */}
        <div className="grid grid-cols-4 gap-1.5 md:hidden max-w-xl mx-auto">
          <button
            type="button"
            onClick={() => setMobileTab('menu')}
            aria-current={mobileTab === 'menu' ? 'page' : undefined}
            className={`min-h-[48px] rounded-lg px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              mobileTab === 'menu' ? 'pos-tile-active text-[#3a2113]' : 'pos-tile text-[#5a3924]'
            }`}
          >
            <Coffee className="w-4 h-4 shrink-0" />
            <span>Menu</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('customize')}
            aria-current={mobileTab === 'customize' ? 'page' : undefined}
            className={`min-h-[48px] rounded-lg px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              mobileTab === 'customize' ? 'pos-tile-active text-[#3a2113]' : 'pos-tile text-[#5a3924]'
            }`}
          >
            <Sliders className="w-4 h-4 shrink-0" />
            <span>Add-Ins</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('receipt')}
            aria-current={mobileTab === 'receipt' ? 'page' : undefined}
            className={`min-h-[48px] rounded-lg px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              mobileTab === 'receipt' ? 'pos-tile-active text-[#3a2113]' : 'pos-tile text-[#5a3924]'
            }`}
          >
            <Receipt className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">
              Receipt ({currentOrder.items.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('checkout')}
            aria-current={mobileTab === 'checkout' ? 'page' : undefined}
            className={`min-h-[48px] rounded-lg px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              mobileTab === 'checkout' ? 'pos-tile-active text-[#3a2113]' : 'pos-tile text-[#5a3924]'
            }`}
          >
            <CreditCard className="w-4 h-4 shrink-0" />
            <span className="font-mono tabular-nums">
              {formatCurrency(totals.total)}
            </span>
          </button>
        </div>

        {/* Tablet 2-View Bar (md..lg) */}
        <div className="hidden md:grid grid-cols-2 gap-2.5 max-w-2xl mx-auto">
          <button
            type="button"
            onClick={() => setMobileTab('menu')}
            aria-current={isTabletOrderView ? 'page' : undefined}
            className={`h-11 rounded-lg px-4 flex items-center justify-center gap-2 text-[13px] font-bold cursor-pointer ${
              isTabletOrderView ? 'pos-tile-active text-[#3a2113]' : 'pos-tile text-[#5a3924]'
            }`}
          >
            <Coffee className="w-4 h-4 shrink-0" />
            <span>Order &amp; Customize ({activeCategoryConfig.label})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('checkout')}
            aria-current={isTabletPayView ? 'page' : undefined}
            className={`h-11 rounded-lg px-4 flex items-center justify-center gap-2 text-[13px] font-bold cursor-pointer ${
              isTabletPayView ? 'pos-tile-active text-[#3a2113]' : 'pos-tile text-[#5a3924]'
            }`}
          >
            <Receipt className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">
              Receipt &amp; Checkout ({currentOrder.items.length} ·{' '}
              {formatCurrency(totals.total)})
            </span>
          </button>
        </div>
      </nav>

      {/* Print Preview & Confirmation Modal */}
      {showPrintModal && (
        <PrintReceiptModal
          order={currentOrder}
          totals={totals}
          liveTimestamp={liveTimestamp}
          brand={brandSettings}
          onChangePaymentType={
            currentOrderLocked ? undefined : handleChangePaymentType
          }
          onClose={() => setShowPrintModal(false)}
          onConfirmPrint={handleConfirmBrowserPrint}
          onStartNextOrder={handleNextOrder}
        />
      )}

      {/* Manager & Super Admin Sales & Collection Summary Modal */}
      {canViewSalesSummary && showSalesSummary && (
        <SalesSummaryModal
          storageKey={STORAGE_KEY}
          categories={categories}
          defaultTaxPercent={taxPercent}
          refreshToken={summaryRefreshToken}
          brand={brandSettings}
          activeShift={activeShift}
          eodReports={eodReports}
          onQuickManagerLogin={handleRequestClockIn}
          onRefresh={() => setSummaryRefreshToken((n) => n + 1)}
          onSelectOrder={handleLoadOrder}
          onClose={() => setShowSalesSummary(false)}
        />
      )}

      {/* Category & Item Menu Manager Modal (Manager & Super Admin Only) */}
      {canManageMenu && showMenuManager && (
        <MenuManagerModal
          categories={categories}
          menuItems={menuItems}
          initialCategoryId={activeCategoryConfig.id}
          canResetDefaults={canResetMenuDefaults}
          onAddCategory={handleAddCategory}
          onUpdateCategory={handleUpdateCategory}
          onDeleteCategory={handleDeleteCategory}
          onAddMenuItem={handleAddMenuItemToCatalog}
          onUpdateMenuItem={handleUpdateMenuItemInCatalog}
          onDeleteMenuItem={handleDeleteMenuItemFromCatalog}
          onResetDefaults={handleResetDefaultMenu}
          onClose={() => setShowMenuManager(false)}
        />
      )}

      {/* End-of-Day (EOD) Check-Out Modal */}
      {showEodModal && (
        <EodCheckoutModal
          activeShift={activeShift}
          registerNumber={
            activeShift?.registerNumber ??
            (currentOrder.registerNumber || DEFAULT_REGISTER_NUMBER)
          }
          branchId={
            activeShift?.branchId ?? normalizeBranchId(brandSettings.storeBranch)
          }
          orders={orders}
          defaultTaxPercent={taxPercent}
          eodReports={eodReports}
          shiftLog={shiftLog}
          brand={brandSettings}
          triggeredByCheckout={eodOpenedByCheckout}
          onCompleteEod={handleCompleteEodCheckout}
          onQuickClockOut={handleClockOut}
          onClose={() => {
            setShowEodModal(false);
            setEodOpenedByCheckout(false);
          }}
        />
      )}

      {/* Customizable Store Logo, Title Animation & Home Screen Modal (Manager & Super Admin Only) */}
      {canManageBrand && showBrandModal && (
        <BrandSettingsModal
          brand={brandSettings}
          onSave={handleSaveBrand}
          onReset={handleResetBrand}
          onClose={() => setShowBrandModal(false)}
        />
      )}

      {/* Currency Manager (Super Admin Only) */}
      {canManageCurrency && showCurrencyModal && (
        <CurrencySettingsModal
          currencies={currencies}
          activeCurrencyId={activeCurrency.id}
          onSelectActiveCurrency={handleSelectActiveCurrency}
          onAddCurrency={handleAddCurrency}
          onUpdateCurrency={handleUpdateCurrency}
          onToggleCurrencyActive={handleToggleCurrencyActive}
          onDeleteCurrency={handleDeleteCurrency}
          onResetDefaults={handleResetDefaultCurrencies}
          onClose={() => setShowCurrencyModal(false)}
        />
      )}

      {/* Staff Accounts & Security Audit Modal (Manager & Super Admin Only) */}
      {(canManageEmployees || canViewSecurityAudit) &&
        showStaffSecurityModal &&
        authSession &&
        verifiedRole && (
          <StaffSecurityModal
            currentRole={verifiedRole}
            currentEmployeeId={authSession.employeeId}
            employees={employees}
            securityAuditLog={securityAuditLog}
            canManageEmployees={canManageEmployees}
            canManageAdmins={canManageAdmins}
            canViewAudit={canViewSecurityAudit}
            onSaveEmployee={handleSaveEmployee}
            onClose={() => setShowStaffSecurityModal(false)}
          />
        )}

      {/* Supervisor / Manager PIN Override Modal (Preserves Cashier Active Session) */}
      {pendingOverride && (
        <AuthorizationOverrideModal
          actionLabel={pendingOverride.actionLabel}
          requiredPermission={pendingOverride.permission}
          discountPercent={pendingOverride.discountPercent}
          actorLabel={
            authSession
              ? `${authSession.employeeId} (${formatStaffRole(verifiedRole ?? authSession.role)})`
              : 'Unauthenticated'
          }
          branchId={
            activeShift?.branchId ?? normalizeBranchId(brandSettings.storeBranch)
          }
          employees={employees}
          onApproved={pendingOverride.onApproved}
          onDeniedAttempt={(details) => {
            appendSecurityAudit({
              action: 'override_denied',
              outcome: 'denied',
              actorEmployeeId: authSession?.employeeId,
              actorRole: verifiedRole ?? authSession?.role,
              permission: pendingOverride.permission,
              branchId:
                activeShift?.branchId ??
                normalizeBranchId(brandSettings.storeBranch),
              registerNumber: activeShift?.registerNumber,
              shiftId: activeShift?.id,
              details,
            });
          }}
          onCancel={() => setPendingOverride(null)}
        />
      )}

      {/* Mandatory Opening Cash Float Modal for Cashier & Senior Cashier Check-In */}
      {pendingStaffCheckIn && (
        <OpeningFloatModal
          employeeId={pendingStaffCheckIn.employee.id}
          roleLabel={formatStaffRole(pendingStaffCheckIn.employee.role)}
          registerNumber={currentOrder.registerNumber || DEFAULT_REGISTER_NUMBER}
          branchId={normalizeBranchId(brandSettings.storeBranch)}
          onConfirm={handleConfirmStaffOpeningFloat}
          onCancel={() => setPendingStaffCheckIn(null)}
        />
      )}

      {/* Non-shifting toast notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 xl:bottom-4 left-1/2 -translate-x-1/2 z-40 pointer-events-none bg-[#4a2b1a] text-[#fbf4ea] text-[12.5px] font-medium px-4 py-2 rounded-lg shadow-lg max-w-[92vw] text-center"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
