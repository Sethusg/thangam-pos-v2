export type CategoryId = string;

export type CategoryIconKey =
  | 'coffee'
  | 'tea'
  | 'juice'
  | 'smoothie'
  | 'bakery'
  | 'roasted-beans'
  | 'snack'
  | 'merch';

export type ProductArtStyle =
  | 'coffee-bag'
  | 'hot-cup'
  | 'iced-cup'
  | 'tea-cup'
  | 'juice-glass'
  | 'smoothie-cup'
  | 'pastry';

export type ProductSize = 'Small' | 'Medium' | 'Large';

export type ModifierType = 'No' | 'Add' | 'Lite' | 'Extra';

export type OrderLocation = 'Dining In' | 'Take Away';

export type PaymentType =
  | 'Cash'
  | 'Nets'
  | 'Cheque'
  | 'Kiosk'
  | 'Card'
  | 'QR'
  | 'Gift Card';

export interface CategoryConfig {
  id: CategoryId;
  label: string;
  hasSizes: boolean;
  iconKey?: CategoryIconKey;
  imageUrl?: string;
}

export interface AddInOption {
  id: string;
  name: string;
  price: number;
  categories: CategoryId[];
  artKey: string;
}

export interface MenuItem {
  id: string;
  category: CategoryId;
  name: string;
  basePrice: number;
  sizePrices?: Record<ProductSize, number>;
  defaultSize?: ProductSize;
  imageUrl?: string;
  artVariant: {
    primary: string;
    secondary: string;
    accent: string;
    label?: string;
    style: ProductArtStyle;
  };
}

export interface OrderLineAddIn {
  id: string;
  addInId: string;
  name: string;
  modifier: ModifierType;
  price: number;
}

export interface OrderLineItem {
  id: string;
  menuItemId: string;
  category: CategoryId;
  name: string;
  size?: ProductSize;
  unitPrice: number;
  quantity?: number;
  addIns: OrderLineAddIn[];
}

export type OrderStatus = 'open' | 'completed' | 'voided' | 'cancelled' | 'refunded';

export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'refunded';

export type OrderAuditAction =
  | 'created'
  | 'payment_recorded'
  | 'duplicate_payment_blocked'
  | 'completed'
  | 'printed'
  | 'discount_adjusted'
  | 'tax_adjusted'
  | 'voided'
  | 'cancelled'
  | 'refunded';

export interface OrderAuditEntry {
  id: string;
  orderNumber: number;
  action: OrderAuditAction;
  timestamp: string;
  timestampMs: number;
  actorEmployeeId?: string;
  actorRole?: StaffRole;
  branchId?: string;
  registerNumber?: string;
  shiftId?: string;
  previousStatus?: OrderStatus;
  nextStatus?: OrderStatus;
  amountDelta?: number;
  reason?: string;
  details?: string;
}

export interface PaymentTransaction {
  id: string;
  idempotencyKey: string;
  orderNumber: number;
  paymentType: PaymentType;
  amount: number;
  tendered: number;
  change: number;
  currencyCode?: string;
  processedAt: number;
  processedBy?: string;
  shiftId?: string;
  branchId?: string;
  registerNumber?: string;
  status: 'captured' | 'refunded';
}

export interface Order {
  orderNumber: number;
  registerNumber: string;
  branchId?: string;
  shiftId?: string;
  eodReportId?: string;
  location: OrderLocation;
  paymentType: PaymentType;
  items: OrderLineItem[];
  paidInput: string;
  taxRatePercent?: number;
  discountPercent?: number;
  serviceChargePercent?: number;
  currencyCode?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  employeeId?: string;
  employeeRole?: StaffRole;
  createdAt: string;
  completedAt?: number;
  printedAt?: string;
  lockedAt?: number;
  status: OrderStatus;
  paymentStatus?: PaymentStatus;
  paymentTransactions?: PaymentTransaction[];
  voidReason?: string;
  voidedAt?: number;
  voidedBy?: string;
  refundReason?: string;
  refundedAt?: number;
  refundedBy?: string;
  refundedAmount?: number;
  auditLog?: OrderAuditEntry[];
}

export interface OrderTotals {
  subtotal: number;
  discountedSubtotal?: number;
  taxableBase?: number;
  tax: number;
  taxRatePercent: number;
  discountPercent: number;
  discountAmount: number;
  serviceChargePercent?: number;
  serviceChargeAmount?: number;
  total: number;
  grandTotal?: number;
  paid: number;
  change: number;
  balanceDue?: number;
  isPaidInFull?: boolean;
  precision?: number;
  taxMode?: 'exclusive' | 'inclusive';
}

export type RbacRole =
  | 'cashier'
  | 'senior_cashier'
  | 'supervisor'
  | 'manager'
  | 'super_admin';

export type StaffRole = RbacRole | 'staff' | 'admin';

export type ShiftStatus = 'open' | 'closed';

export interface ActiveShift {
  id: string;
  branchId: string;
  registerNumber: string;
  employeeId: string;
  role: StaffRole;
  clockInAt: number;
  openingFloat?: number;
  status?: ShiftStatus;
}

export interface CompletedShift {
  id: string;
  branchId: string;
  registerNumber: string;
  employeeId: string;
  role?: StaffRole;
  clockInAt: number;
  clockOutAt: number;
  durationMs: number;
  openingFloat?: number;
  status?: ShiftStatus;
  eodClosed?: boolean;
  eodReportId?: string;
}

export interface DenominationEntry {
  id: string;
  label: string;
  type: 'bill' | 'coin';
  value: number;
  count: number;
  total: number;
}

export interface EodReport {
  id: string;
  branchId: string;
  shiftId: string;
  employeeId: string;
  role?: StaffRole;
  registerNumber: string;
  currencyCode?: string;
  checkInAt: number;
  checkOutAt: number;
  durationMs: number;
  completedOrdersCount: number;
  refundedOrdersCount?: number;
  voidedOrdersCount?: number;
  cancelledOrdersCount?: number;
  openOrdersCount?: number;
  subtotal: number;
  tax: number;
  discounts: number;
  grossRevenue?: number;
  refundedTotal?: number;
  totalRevenue: number;
  openingFloat?: number;
  cashSales?: number;
  cashRefunds?: number;
  cashAdjustments?: number;
  netCashSales?: number;
  cashExpected: number;
  cashCounted: number;
  cashVariance: number;
  varianceStatus?: 'balanced' | 'extra' | 'short';
  denominations?: DenominationEntry[];
  cardTotal: number;
  cardRefunds?: number;
  giftCardTotal: number;
  onlineTotal?: number;
  onlineRefunds?: number;
  netsTotal?: number;
  qrTotal?: number;
  chequeTotal?: number;
  kioskTotal?: number;
  totalCollected?: number;
  cardEodAutoClosed?: boolean;
  onlineEodAutoClosed?: boolean;
  lockedAt?: number;
  notes: string;
}

export type BrandAnimationStyle =
  | 'shimmer'
  | 'float'
  | 'wave'
  | 'typewriter'
  | 'pulse'
  | 'marquee'
  | 'none';

export type HomeScreenTheme =
  | 'warm-latte'
  | 'espresso-cream'
  | 'matcha-sage'
  | 'clean-ivory'
  | 'cocoa-roast';

export interface BrandSettings {
  logoTopText: string;
  logoBottomText: string;
  posTitle: string;
  storeName: string;
  storeBranch: string;
  logoImageUrl?: string;
  emblemColor: string;
  titleAnimation?: BrandAnimationStyle;
  homeTheme?: HomeScreenTheme;
  headerStyle?: 'classic' | 'showcase';
  showHomeBanner?: boolean;
  homeBannerText?: string;
}

export interface CustomerOrderRecord {
  orderNumber: number;
  total: number;
  itemCount: number;
  timestamp: string;
  summary: string;
}

export interface CustomerProfile {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
  orderHistory: CustomerOrderRecord[];
}

export type CurrencySymbolPosition = 'before' | 'after';

export interface CurrencyConfig {
  id: string;
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  symbolPosition: CurrencySymbolPosition;
  isActive: boolean;
}


