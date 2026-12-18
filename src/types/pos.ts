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

export interface Order {
  orderNumber: number;
  registerNumber: string;
  branchId?: string;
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
  status: 'open' | 'completed';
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

export type StaffRole = 'staff' | 'manager' | 'admin';

export interface ActiveShift {
  employeeId: string;
  role: StaffRole;
  clockInAt: number;
  openingFloat?: number;
}

export interface CompletedShift {
  id: string;
  employeeId: string;
  role?: StaffRole;
  clockInAt: number;
  clockOutAt: number;
  durationMs: number;
  openingFloat?: number;
  eodClosed?: boolean;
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
  employeeId: string;
  role?: StaffRole;
  registerNumber: string;
  checkInAt: number;
  checkOutAt: number;
  durationMs: number;
  completedOrdersCount: number;
  subtotal: number;
  tax: number;
  discounts: number;
  totalRevenue: number;
  openingFloat?: number;
  cashSales?: number;
  cashExpected: number;
  cashCounted: number;
  cashVariance: number;
  varianceStatus?: 'balanced' | 'extra' | 'short';
  denominations?: DenominationEntry[];
  cardTotal: number;
  giftCardTotal: number;
  onlineTotal?: number;
  netsTotal?: number;
  qrTotal?: number;
  chequeTotal?: number;
  kioskTotal?: number;
  totalCollected?: number;
  cardEodAutoClosed?: boolean;
  onlineEodAutoClosed?: boolean;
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


