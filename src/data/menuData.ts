import {
  AddInOption,
  BrandSettings,
  CategoryConfig,
  CurrencyConfig,
  CustomerProfile,
  MenuItem,
  Order,
  OrderLineItem,
  OrderTotals,
  PaymentType,
} from '../types/pos';

export const DEFAULT_TAX_PERCENT = 8.5;
export const TAX_RATE = DEFAULT_TAX_PERCENT / 100;
export const DEFAULT_REGISTER_NUMBER = '42524';
export const STORE_NAME = 'Thangam Coffee Company';
export const STORE_BRANCH = 'South-East Store';

export const DEFAULT_BRAND_SETTINGS: BrandSettings = {
  logoTopText: 'THANGAM',
  logoBottomText: 'COFFEE',
  posTitle: 'COFFEE SHOP & CAFÉ POS',
  storeName: STORE_NAME,
  storeBranch: STORE_BRANCH,
  emblemColor: '#4B2B1B',
  titleAnimation: 'shimmer',
  homeTheme: 'warm-latte',
  headerStyle: 'classic',
  showHomeBanner: false,
  homeBannerText: 'Welcome to Thangam Coffee Company · Freshly Roasted Daily',
};

export const DEFAULT_CURRENCIES: CurrencyConfig[] = [
  {
    id: 'usd',
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    decimals: 2,
    symbolPosition: 'before',
    isActive: true,
  },
  {
    id: 'sgd',
    code: 'SGD',
    name: 'Singapore Dollar',
    symbol: 'S$',
    decimals: 2,
    symbolPosition: 'before',
    isActive: true,
  },
  {
    id: 'myr',
    code: 'MYR',
    name: 'Malaysian Ringgit',
    symbol: 'RM',
    decimals: 2,
    symbolPosition: 'before',
    isActive: true,
  },
  {
    id: 'inr',
    code: 'INR',
    name: 'Indian Rupee',
    symbol: '₹',
    decimals: 2,
    symbolPosition: 'before',
    isActive: true,
  },
  {
    id: 'eur',
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    decimals: 2,
    symbolPosition: 'before',
    isActive: true,
  },
  {
    id: 'gbp',
    code: 'GBP',
    name: 'British Pound',
    symbol: '£',
    decimals: 2,
    symbolPosition: 'before',
    isActive: false,
  },
];

let activeCurrencyConfig: CurrencyConfig = DEFAULT_CURRENCIES[0];

export function setActiveCurrencyConfig(currency: CurrencyConfig): void {
  activeCurrencyConfig = currency;
}

export function getActiveCurrencyConfig(): CurrencyConfig {
  return activeCurrencyConfig;
}

export function getActiveCurrencySymbol(): string {
  return activeCurrencyConfig.symbol || '$';
}

export const CATEGORIES: CategoryConfig[] = [
  { id: 'coffee', label: 'Coffee', hasSizes: true, iconKey: 'coffee' },
  { id: 'tea', label: 'Tea', hasSizes: true, iconKey: 'tea' },
  { id: 'juice', label: 'Juice', hasSizes: true, iconKey: 'juice' },
  { id: 'smoothie', label: 'Smoothie', hasSizes: true, iconKey: 'smoothie' },
  { id: 'bakery', label: 'Bakery', hasSizes: false, iconKey: 'bakery' },
  { id: 'roasted-beans', label: 'Roasted Beans', hasSizes: false, iconKey: 'roasted-beans' },
];

export const MENU_ITEMS: MenuItem[] = [
  // COFFEE (10 items)
  {
    id: 'brewed-coffee',
    category: 'coffee',
    name: 'Brewed Coffee',
    basePrice: 5.35,
    sizePrices: { Small: 4.25, Medium: 5.35, Large: 6.48 },
    defaultSize: 'Medium',
    artVariant: { primary: '#5E3822', secondary: '#EFE3D3', accent: '#A87449', style: 'hot-cup' },
  },
  {
    id: 'cappuccino',
    category: 'coffee',
    name: 'Cappuccino',
    basePrice: 4.95,
    sizePrices: { Small: 4.25, Medium: 4.95, Large: 5.75 },
    defaultSize: 'Medium',
    artVariant: { primary: '#7A4B2A', secondary: '#FAF3E9', accent: '#C99A6B', style: 'hot-cup' },
  },
  {
    id: 'caffe-latte',
    category: 'coffee',
    name: 'Caffè Latte',
    basePrice: 5.15,
    sizePrices: { Small: 4.45, Medium: 5.15, Large: 5.95 },
    defaultSize: 'Medium',
    artVariant: { primary: '#9E6E46', secondary: '#FCF6EE', accent: '#D8B490', style: 'hot-cup' },
  },
  {
    id: 'americano',
    category: 'coffee',
    name: 'Americano',
    basePrice: 4.10,
    sizePrices: { Small: 3.45, Medium: 4.10, Large: 4.80 },
    defaultSize: 'Medium',
    artVariant: { primary: '#3B2214', secondary: '#EDE2D4', accent: '#7D5134', style: 'hot-cup' },
  },
  {
    id: 'caffe-mocha',
    category: 'coffee',
    name: 'Caffè Mocha',
    basePrice: 5.45,
    sizePrices: { Small: 4.75, Medium: 5.45, Large: 6.25 },
    defaultSize: 'Medium',
    artVariant: { primary: '#4D2818', secondary: '#F2E4D5', accent: '#8F4D2A', style: 'hot-cup' },
  },
  {
    id: 'caramel-macchiato',
    category: 'coffee',
    name: 'Caramel Macchiato',
    basePrice: 5.65,
    sizePrices: { Small: 4.95, Medium: 5.65, Large: 6.45 },
    defaultSize: 'Medium',
    artVariant: { primary: '#B36F2E', secondary: '#FDF5EA', accent: '#DF9B52', style: 'hot-cup' },
  },
  {
    id: 'flat-white',
    category: 'coffee',
    name: 'Flat White',
    basePrice: 4.85,
    sizePrices: { Small: 4.25, Medium: 4.85, Large: 5.55 },
    defaultSize: 'Medium',
    artVariant: { primary: '#8A5C38', secondary: '#F8EFE3', accent: '#C49A74', style: 'hot-cup' },
  },
  {
    id: 'cold-brew',
    category: 'coffee',
    name: 'Cold Brew',
    basePrice: 4.75,
    sizePrices: { Small: 4.05, Medium: 4.75, Large: 5.55 },
    defaultSize: 'Medium',
    artVariant: { primary: '#3A2112', secondary: '#E5D3BE', accent: '#9B6B44', style: 'iced-cup' },
  },
  {
    id: 'iced-vanilla-latte',
    category: 'coffee',
    name: 'Iced Latte',
    basePrice: 5.25,
    sizePrices: { Small: 4.55, Medium: 5.25, Large: 6.05 },
    defaultSize: 'Medium',
    artVariant: { primary: '#A8784E', secondary: '#F7EDE0', accent: '#D8B189', style: 'iced-cup' },
  },
  {
    id: 'espresso-con-panna',
    category: 'coffee',
    name: 'Espresso',
    basePrice: 3.50,
    sizePrices: { Small: 2.95, Medium: 3.50, Large: 4.25 },
    defaultSize: 'Small',
    artVariant: { primary: '#2F1A0E', secondary: '#E9DBC9', accent: '#7A4F30', style: 'hot-cup' },
  },

  // TEA (10 items)
  {
    id: 'peppermint-green-tea',
    category: 'tea',
    name: 'Peppermint Green Tea',
    basePrice: 2.35,
    sizePrices: { Small: 1.95, Medium: 2.35, Large: 2.76 },
    defaultSize: 'Medium',
    artVariant: { primary: '#4D7B48', secondary: '#EAF2E5', accent: '#7FAE74', style: 'tea-cup' },
  },
  {
    id: 'earl-grey',
    category: 'tea',
    name: 'Earl Grey',
    basePrice: 2.50,
    sizePrices: { Small: 2.10, Medium: 2.50, Large: 2.95 },
    defaultSize: 'Medium',
    artVariant: { primary: '#7B4A2E', secondary: '#F5ECE2', accent: '#B6855E', style: 'tea-cup' },
  },
  {
    id: 'english-breakfast',
    category: 'tea',
    name: 'English Breakfast',
    basePrice: 2.45,
    sizePrices: { Small: 2.05, Medium: 2.45, Large: 2.85 },
    defaultSize: 'Medium',
    artVariant: { primary: '#8F3E23', secondary: '#F5E9E0', accent: '#C2744D', style: 'tea-cup' },
  },
  {
    id: 'chai-tea-latte',
    category: 'tea',
    name: 'Chai Tea Latte',
    basePrice: 4.65,
    sizePrices: { Small: 3.95, Medium: 4.65, Large: 5.35 },
    defaultSize: 'Medium',
    artVariant: { primary: '#A86734', secondary: '#F8EFE4', accent: '#D8A26A', style: 'tea-cup' },
  },
  {
    id: 'matcha-latte',
    category: 'tea',
    name: 'Matcha Green Tea',
    basePrice: 4.85,
    sizePrices: { Small: 4.15, Medium: 4.85, Large: 5.55 },
    defaultSize: 'Medium',
    artVariant: { primary: '#5D8743', secondary: '#EDF4E7', accent: '#94BA78', style: 'tea-cup' },
  },
  {
    id: 'chamomile-blossom',
    category: 'tea',
    name: 'Chamomile Blossom',
    basePrice: 2.65,
    sizePrices: { Small: 2.25, Medium: 2.65, Large: 3.10 },
    defaultSize: 'Medium',
    artVariant: { primary: '#C59A38', secondary: '#FAF3DF', accent: '#E5C368', style: 'tea-cup' },
  },
  {
    id: 'jasmine-pearl',
    category: 'tea',
    name: 'Jasmine Pearl',
    basePrice: 2.85,
    sizePrices: { Small: 2.45, Medium: 2.85, Large: 3.30 },
    defaultSize: 'Medium',
    artVariant: { primary: '#6F8F5C', secondary: '#F1F5EC', accent: '#A6C192', style: 'tea-cup' },
  },
  {
    id: 'hibiscus-berry',
    category: 'tea',
    name: 'Hibiscus Berry',
    basePrice: 2.95,
    sizePrices: { Small: 2.55, Medium: 2.95, Large: 3.45 },
    defaultSize: 'Medium',
    artVariant: { primary: '#A1344A', secondary: '#F8E8EC', accent: '#D16C7E', style: 'tea-cup' },
  },
  {
    id: 'ginger-lemon-tea',
    category: 'tea',
    name: 'Ginger Lemon',
    basePrice: 2.75,
    sizePrices: { Small: 2.35, Medium: 2.75, Large: 3.20 },
    defaultSize: 'Medium',
    artVariant: { primary: '#C48A2B', secondary: '#FAF1DF', accent: '#E4B85B', style: 'tea-cup' },
  },
  {
    id: 'oolong-reserve',
    category: 'tea',
    name: 'Oolong Reserve',
    basePrice: 3.15,
    sizePrices: { Small: 2.75, Medium: 3.15, Large: 3.65 },
    defaultSize: 'Medium',
    artVariant: { primary: '#956134', secondary: '#F5EBE0', accent: '#C69666', style: 'tea-cup' },
  },

  // JUICE (10 items)
  {
    id: 'mango-juice',
    category: 'juice',
    name: 'Mango Juice',
    basePrice: 3.60,
    sizePrices: { Small: 2.95, Medium: 3.60, Large: 4.40 },
    defaultSize: 'Medium',
    artVariant: { primary: '#E89B26', secondary: '#FFF3DC', accent: '#F7BE53', style: 'juice-glass' },
  },
  {
    id: 'fresh-orange',
    category: 'juice',
    name: 'Fresh Orange',
    basePrice: 3.50,
    sizePrices: { Small: 2.85, Medium: 3.50, Large: 4.25 },
    defaultSize: 'Medium',
    artVariant: { primary: '#E67A1E', secondary: '#FFF0E0', accent: '#F8A44E', style: 'juice-glass' },
  },
  {
    id: 'apple-ginger',
    category: 'juice',
    name: 'Apple Ginger',
    basePrice: 3.75,
    sizePrices: { Small: 3.10, Medium: 3.75, Large: 4.50 },
    defaultSize: 'Medium',
    artVariant: { primary: '#C68C32', secondary: '#FBF3E2', accent: '#DFB360', style: 'juice-glass' },
  },
  {
    id: 'green-detox',
    category: 'juice',
    name: 'Green Detox',
    basePrice: 4.45,
    sizePrices: { Small: 3.80, Medium: 4.45, Large: 5.20 },
    defaultSize: 'Medium',
    artVariant: { primary: '#5B8F42', secondary: '#ECF5E7', accent: '#8CC06E', style: 'juice-glass' },
  },
  {
    id: 'pineapple-mint',
    category: 'juice',
    name: 'Pineapple Mint',
    basePrice: 3.85,
    sizePrices: { Small: 3.20, Medium: 3.85, Large: 4.60 },
    defaultSize: 'Medium',
    artVariant: { primary: '#DEB228', secondary: '#FCF7DF', accent: '#6CA25A', style: 'juice-glass' },
  },
  {
    id: 'watermelon-cooler',
    category: 'juice',
    name: 'Watermelon Cooler',
    basePrice: 3.65,
    sizePrices: { Small: 3.00, Medium: 3.65, Large: 4.35 },
    defaultSize: 'Medium',
    artVariant: { primary: '#D94B5A', secondary: '#FDECEE', accent: '#EF7D88', style: 'juice-glass' },
  },
  {
    id: 'carrot-turmeric',
    category: 'juice',
    name: 'Carrot Turmeric',
    basePrice: 4.10,
    sizePrices: { Small: 3.45, Medium: 4.10, Large: 4.85 },
    defaultSize: 'Medium',
    artVariant: { primary: '#D9641F', secondary: '#FCEEE4', accent: '#F0944D', style: 'juice-glass' },
  },
  {
    id: 'berry-blast',
    category: 'juice',
    name: 'Berry Blast',
    basePrice: 4.20,
    sizePrices: { Small: 3.55, Medium: 4.20, Large: 4.95 },
    defaultSize: 'Medium',
    artVariant: { primary: '#8F325C', secondary: '#F7EAF0', accent: '#BD608B', style: 'juice-glass' },
  },
  {
    id: 'grapefruit-press',
    category: 'juice',
    name: 'Grapefruit Press',
    basePrice: 3.55,
    sizePrices: { Small: 2.90, Medium: 3.55, Large: 4.30 },
    defaultSize: 'Medium',
    artVariant: { primary: '#D95E52', secondary: '#FDECEB', accent: '#EF9288', style: 'juice-glass' },
  },
  {
    id: 'house-lemonade',
    category: 'juice',
    name: 'House Lemonade',
    basePrice: 3.15,
    sizePrices: { Small: 2.55, Medium: 3.15, Large: 3.85 },
    defaultSize: 'Medium',
    artVariant: { primary: '#DFBA34', secondary: '#FDF9E3', accent: '#F4DA74', style: 'juice-glass' },
  },

  // SMOOTHIE (10 items)
  {
    id: 'strawberry-banana',
    category: 'smoothie',
    name: 'Strawberry Banana',
    basePrice: 5.45,
    sizePrices: { Small: 4.65, Medium: 5.45, Large: 6.25 },
    defaultSize: 'Medium',
    artVariant: { primary: '#D86375', secondary: '#FCEEF0', accent: '#F0B6C0', style: 'smoothie-cup' },
  },
  {
    id: 'mango-pineapple',
    category: 'smoothie',
    name: 'Mango Pineapple',
    basePrice: 5.55,
    sizePrices: { Small: 4.75, Medium: 5.55, Large: 6.35 },
    defaultSize: 'Medium',
    artVariant: { primary: '#E5A32E', secondary: '#FDF4E1', accent: '#F5CE78', style: 'smoothie-cup' },
  },
  {
    id: 'triple-berry',
    category: 'smoothie',
    name: 'Triple Berry',
    basePrice: 5.75,
    sizePrices: { Small: 4.95, Medium: 5.75, Large: 6.55 },
    defaultSize: 'Medium',
    artVariant: { primary: '#7A3D7A', secondary: '#F4EBF4', accent: '#B47BB4', style: 'smoothie-cup' },
  },
  {
    id: 'pb-cacao',
    category: 'smoothie',
    name: 'PB Cacao',
    basePrice: 5.95,
    sizePrices: { Small: 5.15, Medium: 5.95, Large: 6.75 },
    defaultSize: 'Medium',
    artVariant: { primary: '#7B4E32', secondary: '#F4EAE2', accent: '#B88765', style: 'smoothie-cup' },
  },
  {
    id: 'matcha-banana',
    category: 'smoothie',
    name: 'Matcha Banana',
    basePrice: 5.85,
    sizePrices: { Small: 5.05, Medium: 5.85, Large: 6.65 },
    defaultSize: 'Medium',
    artVariant: { primary: '#6A9450', secondary: '#EEF5E9', accent: '#A6C78E', style: 'smoothie-cup' },
  },
  {
    id: 'acai-superfruit',
    category: 'smoothie',
    name: 'Acai Superfruit',
    basePrice: 6.25,
    sizePrices: { Small: 5.45, Medium: 6.25, Large: 7.05 },
    defaultSize: 'Medium',
    artVariant: { primary: '#5C2C63', secondary: '#F2EAF4', accent: '#9B65A3', style: 'smoothie-cup' },
  },
  {
    id: 'peach-melba',
    category: 'smoothie',
    name: 'Peach Melba',
    basePrice: 5.45,
    sizePrices: { Small: 4.65, Medium: 5.45, Large: 6.25 },
    defaultSize: 'Medium',
    artVariant: { primary: '#E48957', secondary: '#FDF1EA', accent: '#F5B896', style: 'smoothie-cup' },
  },
  {
    id: 'green-machine',
    category: 'smoothie',
    name: 'Green Machine',
    basePrice: 5.85,
    sizePrices: { Small: 5.05, Medium: 5.85, Large: 6.65 },
    defaultSize: 'Medium',
    artVariant: { primary: '#497F43', secondary: '#EAF3E9', accent: '#83B57C', style: 'smoothie-cup' },
  },
  {
    id: 'coconut-mocha',
    category: 'smoothie',
    name: 'Coconut Mocha',
    basePrice: 5.95,
    sizePrices: { Small: 5.15, Medium: 5.95, Large: 6.75 },
    defaultSize: 'Medium',
    artVariant: { primary: '#6B4834', secondary: '#F4EDE8', accent: '#B89A84', style: 'smoothie-cup' },
  },
  {
    id: 'blueberry-oat',
    category: 'smoothie',
    name: 'Blueberry Oat',
    basePrice: 5.65,
    sizePrices: { Small: 4.85, Medium: 5.65, Large: 6.45 },
    defaultSize: 'Medium',
    artVariant: { primary: '#58629B', secondary: '#EDEFF7', accent: '#959EC9', style: 'smoothie-cup' },
  },

  // BAKERY (10 items)
  {
    id: 'blueberry-danish',
    category: 'bakery',
    name: 'Blueberry Danish',
    basePrice: 2.50,
    artVariant: { primary: '#C68B46', secondary: '#FBF1E2', accent: '#4C5387', style: 'pastry' },
  },
  {
    id: 'butter-croissant',
    category: 'bakery',
    name: 'Butter Croissant',
    basePrice: 3.25,
    artVariant: { primary: '#CF9245', secondary: '#FCF3E4', accent: '#9C6223', style: 'pastry' },
  },
  {
    id: 'pain-au-chocolat',
    category: 'bakery',
    name: 'Pain au Chocolat',
    basePrice: 3.75,
    artVariant: { primary: '#BE803B', secondary: '#FAF0E1', accent: '#4C2A1A', style: 'pastry' },
  },
  {
    id: 'cinnamon-roll',
    category: 'bakery',
    name: 'Cinnamon Roll',
    basePrice: 3.95,
    artVariant: { primary: '#B37338', secondary: '#FAF0E4', accent: '#F8F2EA', style: 'pastry' },
  },
  {
    id: 'almond-biscotti',
    category: 'bakery',
    name: 'Almond Biscotti',
    basePrice: 2.25,
    artVariant: { primary: '#C38F52', secondary: '#FAF2E6', accent: '#7B4E2A', style: 'pastry' },
  },
  {
    id: 'banana-walnut-muffin',
    category: 'bakery',
    name: 'Banana Muffin',
    basePrice: 3.10,
    artVariant: { primary: '#AE763A', secondary: '#F9EFE2', accent: '#6B421E', style: 'pastry' },
  },
  {
    id: 'lemon-poppy-scone',
    category: 'bakery',
    name: 'Lemon Scone',
    basePrice: 2.95,
    artVariant: { primary: '#D9AE5A', secondary: '#FCF6E6', accent: '#A67E2F', style: 'pastry' },
  },
  {
    id: 'chocolate-chip-cookie',
    category: 'bakery',
    name: 'Chocolate Cookie',
    basePrice: 2.40,
    artVariant: { primary: '#B87C40', secondary: '#F9EFE4', accent: '#3F2314', style: 'pastry' },
  },
  {
    id: 'spinach-feta-quiche',
    category: 'bakery',
    name: 'Spinach Quiche',
    basePrice: 5.40,
    artVariant: { primary: '#C8994B', secondary: '#FAF3E4', accent: '#4B7B44', style: 'pastry' },
  },
  {
    id: 'avocado-toast',
    category: 'bakery',
    name: 'Avocado Toast',
    basePrice: 6.50,
    artVariant: { primary: '#A56F3C', secondary: '#F7EFE5', accent: '#658F46', style: 'pastry' },
  },

  // ROASTED BEANS (Exact 10 items from reference screenshot!)
  {
    id: 'guatemalan-antigua',
    category: 'roasted-beans',
    name: 'Guatemalan Antigua',
    basePrice: 16.50,
    artVariant: { primary: '#DDD2BA', secondary: '#607B56', accent: '#5A3A22', label: 'ANTIGUA', style: 'coffee-bag' },
  },
  {
    id: 'espresso-roast',
    category: 'roasted-beans',
    name: 'Espresso Roast',
    basePrice: 15.50,
    artVariant: { primary: '#26211F', secondary: '#B63A32', accent: '#D8B78E', label: 'ESPRESSO', style: 'coffee-bag' },
  },
  {
    id: 'mexican-chiapas',
    category: 'roasted-beans',
    name: 'Mexican Chiapas',
    basePrice: 15.00,
    artVariant: { primary: '#9C2528', secondary: '#E7D8C3', accent: '#3B1E14', label: 'CHIAPAS', style: 'coffee-bag' },
  },
  {
    id: 'ethiopian-roast',
    category: 'roasted-beans',
    name: 'Ethiopian Roast',
    basePrice: 17.00,
    artVariant: { primary: '#EFECE6', secondary: '#2E7D4B', accent: '#C84B31', label: 'ETHIOPIA', style: 'coffee-bag' },
  },
  {
    id: 'peruvian-coffee',
    category: 'roasted-beans',
    name: 'Peruvian Coffee',
    basePrice: 15.50,
    artVariant: { primary: '#C8A57A', secondary: '#F8F2E9', accent: '#4E311E', label: 'PERU', style: 'coffee-bag' },
  },
  {
    id: 'costa-rican-roast',
    category: 'roasted-beans',
    name: 'Costa Rican Roast',
    basePrice: 16.00,
    artVariant: { primary: '#B8724B', secondary: '#F5EAE0', accent: '#3F271A', label: 'COSTA RICA', style: 'coffee-bag' },
  },
  {
    id: 'sumatra-mandheling',
    category: 'roasted-beans',
    name: 'Sumatra Mandheling',
    basePrice: 16.50,
    artVariant: { primary: '#1F2022', secondary: '#F4F1EB', accent: '#9E7852', label: 'SUMATRA', style: 'coffee-bag' },
  },
  {
    id: 'moka-java',
    category: 'roasted-beans',
    name: 'Moka Java',
    basePrice: 15.75,
    artVariant: { primary: '#2D221D', secondary: '#D97B29', accent: '#F2C97D', label: 'MOKA JAVA', style: 'coffee-bag' },
  },
  {
    id: 'organic-italian-roast',
    category: 'roasted-beans',
    name: 'Organic Italian Roast',
    basePrice: 16.25,
    artVariant: { primary: '#9B9B96', secondary: '#F7F5F0', accent: '#3F4B3B', label: 'ITALIAN', style: 'coffee-bag' },
  },
  {
    id: 'peru-light-roast',
    category: 'roasted-beans',
    name: 'Peru Light Roast',
    basePrice: 15.25,
    artVariant: { primary: '#C5B8A5', secondary: '#493628', accent: '#9B764F', label: 'LIGHT ROAST', style: 'coffee-bag' },
  },
];

export const ADD_INS: AddInOption[] = [
  // Roasted Beans (Exact 3 from screenshot!)
  { id: 'ground-coffee', name: 'Ground Coffee', price: 0.0, categories: ['roasted-beans'], artKey: 'ground-coffee' },
  { id: 'whole-bean', name: 'Whole Bean', price: 0.0, categories: ['roasted-beans'], artKey: 'whole-bean' },
  { id: 'freshly-roasted', name: 'Freshly Roasted', price: 0.0, categories: ['roasted-beans'], artKey: 'freshly-roasted' },

  // Coffee & Tea Add-ins
  { id: 'sugar', name: 'Sugar', price: 0.0, categories: ['coffee', 'tea'], artKey: 'sugar' },
  { id: 'fresh-milk', name: 'Fresh Milk', price: 0.75, categories: ['coffee', 'tea'], artKey: 'fresh-milk' },
  { id: 'soy-milk', name: 'Soy Milk', price: 0.50, categories: ['coffee', 'tea'], artKey: 'soy-milk' },
  { id: 'oat-milk', name: 'Oat Milk', price: 0.75, categories: ['coffee', 'tea', 'smoothie'], artKey: 'oat-milk' },
  { id: 'whipped-cream', name: 'Whipped Cream', price: 0.60, categories: ['coffee', 'smoothie'], artKey: 'whipped-cream' },
  { id: 'vanilla-syrup', name: 'Vanilla Syrup', price: 0.65, categories: ['coffee'], artKey: 'syrup' },
  { id: 'espresso-shot', name: 'Espresso Shot', price: 1.25, categories: ['coffee'], artKey: 'espresso-shot' },
  { id: 'honey', name: 'Honey', price: 0.50, categories: ['tea', 'juice', 'smoothie'], artKey: 'honey' },
  { id: 'lemon-slice', name: 'Lemon Slice', price: 0.0, categories: ['tea', 'juice'], artKey: 'lemon' },
  { id: 'mint-leaves', name: 'Mint Leaves', price: 0.25, categories: ['tea', 'juice'], artKey: 'mint' },

  // Juice & Smoothie Add-ins
  { id: 'ice', name: 'Ice', price: 0.0, categories: ['coffee', 'tea', 'juice'], artKey: 'ice' },
  { id: 'ginger-shot', name: 'Ginger Shot', price: 0.95, categories: ['juice'], artKey: 'ginger' },
  { id: 'chia-seeds', name: 'Chia Seeds', price: 0.75, categories: ['juice', 'smoothie'], artKey: 'chia' },
  { id: 'protein-boost', name: 'Protein Boost', price: 1.50, categories: ['smoothie'], artKey: 'protein' },
  { id: 'peanut-butter', name: 'Peanut Butter', price: 0.85, categories: ['smoothie'], artKey: 'peanut-butter' },
  { id: 'greek-yogurt', name: 'Greek Yogurt', price: 0.75, categories: ['smoothie'], artKey: 'fresh-milk' },

  // Bakery Add-ins (including Heated & On Plate from screenshot receipt!)
  { id: 'heated', name: 'Heated', price: 0.0, categories: ['bakery'], artKey: 'heated' },
  { id: 'on-plate', name: 'On Plate', price: 0.0, categories: ['bakery'], artKey: 'on-plate' },
  { id: 'butter-pat', name: 'Butter Pat', price: 0.25, categories: ['bakery'], artKey: 'butter' },
  { id: 'strawberry-jam', name: 'Berry Jam', price: 0.50, categories: ['bakery'], artKey: 'jam' },
  { id: 'cream-cheese', name: 'Cream Cheese', price: 0.75, categories: ['bakery'], artKey: 'cream-cheese' },
  { id: 'cut-in-half', name: 'Cut in Half', price: 0.0, categories: ['bakery'], artKey: 'cut-half' },
];

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrencyWithConfig(
  value: number,
  config: Pick<CurrencyConfig, 'symbol' | 'decimals' | 'symbolPosition'>
): string {
  const decimals =
    Number.isInteger(config.decimals) &&
    config.decimals >= 0 &&
    config.decimals <= 3
      ? config.decimals
      : 2;
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  const isNegative = rounded < 0;
  const absFormatted = Math.abs(rounded).toFixed(decimals);
  const symbol = config.symbol || '$';
  const combined =
    config.symbolPosition === 'after'
      ? `${absFormatted} ${symbol}`
      : `${symbol}${absFormatted}`;
  return isNegative ? `-${combined}` : combined;
}

export function formatCurrency(value: number): string {
  return formatCurrencyWithConfig(value, activeCurrencyConfig);
}

export function formatSignedCurrency(value: number): string {
  const rounded = roundCurrency(value);
  if (rounded > 0) return `+${formatCurrency(rounded)}`;
  if (rounded < 0) return formatCurrency(rounded);
  return formatCurrency(0);
}

export function calculateLineTotal(line: OrderLineItem): number {
  const addInsTotal = line.addIns.reduce((sum, a) => sum + a.price, 0);
  return roundCurrency(line.unitPrice + addInsTotal);
}

export function formatPercent(percent: number): string {
  const safe = Number.isFinite(percent) && percent >= 0 ? percent : 0;
  return `${Number(safe.toFixed(2))}%`;
}

export function formatTaxPercent(taxPercent: number): string {
  return formatPercent(taxPercent);
}

export function calculateOrderTotals(
  items: OrderLineItem[],
  paidInput: string,
  taxPercent: number = DEFAULT_TAX_PERCENT,
  discountPercent: number = 0
): OrderTotals {
  const safeTaxPercent =
    Number.isFinite(taxPercent) && taxPercent >= 0
      ? Math.min(taxPercent, 100)
      : DEFAULT_TAX_PERCENT;
  const safeDiscountPercent =
    Number.isFinite(discountPercent) && discountPercent >= 0
      ? Math.min(discountPercent, 100)
      : 0;
  const subtotal = roundCurrency(
    items.reduce((sum, item) => sum + calculateLineTotal(item), 0)
  );
  const tax = roundCurrency(subtotal * (safeTaxPercent / 100));
  const preDiscountTotal = roundCurrency(subtotal + tax);
  const discountAmount = roundCurrency(
    preDiscountTotal * (safeDiscountPercent / 100)
  );
  const total = roundCurrency(Math.max(0, preDiscountTotal - discountAmount));
  const parsedPaid = Number.parseFloat(paidInput);
  const paid =
    Number.isFinite(parsedPaid) && parsedPaid >= 0
      ? roundCurrency(parsedPaid)
      : 0;
  const change = roundCurrency(paid - total);
  return {
    subtotal,
    tax,
    taxRatePercent: safeTaxPercent,
    discountPercent: safeDiscountPercent,
    discountAmount,
    total,
    paid,
    change,
  };
}

export function formatTimestamp(date: Date = new Date()): string {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${month}/${day}/${year} ${hours}:${minutes}`;
}

export function formatTimestampWithSeconds(date: Date = new Date()): string {
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${formatTimestamp(date)}:${seconds}`;
}

export function formatPaymentTypeLabel(paymentType: PaymentType): string {
  if (paymentType === 'Card') return 'Visa/Master';
  return paymentType;
}

export const PAYMENT_MODE_CODES: Record<PaymentType, string> = {
  Cash: 'CSH',
  Card: 'CRD',
  Nets: 'NTS',
  QR: 'QRP',
  Cheque: 'CHQ',
  Kiosk: 'KSK',
  'Gift Card': 'GFT',
};

export function getPaymentModeCode(paymentType: PaymentType): string {
  return PAYMENT_MODE_CODES[paymentType] ?? 'PAY';
}

export function formatPaymentModeWithCode(paymentType: PaymentType): string {
  return `${formatPaymentTypeLabel(paymentType)} [${getPaymentModeCode(paymentType)}]`;
}

export function getPaymentReferenceCode(
  order: Pick<Order, 'orderNumber' | 'registerNumber' | 'paymentType'>
): string {
  const modeCode = getPaymentModeCode(order.paymentType);
  const regPart = (order.registerNumber || '01')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4) || '01';
  const orderPart = String(order.orderNumber).padStart(4, '0');
  return `${modeCode}-R${regPart}-${orderPart}`;
}

export function parseOrderTimestampMs(order: Pick<Order, 'completedAt' | 'createdAt'>): number {
  if (typeof order.completedAt === 'number' && Number.isFinite(order.completedAt)) {
    return order.completedAt;
  }
  const raw = (order.createdAt ?? '').trim();
  const match = raw.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (match) {
    const month = Number.parseInt(match[1], 10) - 1;
    const day = Number.parseInt(match[2], 10);
    const year = Number.parseInt(match[3], 10);
    const hours = match[4] ? Number.parseInt(match[4], 10) : 12;
    const minutes = match[5] ? Number.parseInt(match[5], 10) : 0;
    const seconds = match[6] ? Number.parseInt(match[6], 10) : 0;
    const ms = new Date(year, month, day, hours, minutes, seconds).getTime();
    if (Number.isFinite(ms)) return ms;
  }
  const fallback = Date.parse(raw);
  return Number.isFinite(fallback) ? fallback : Date.now();
}

function relativeDate(daysAgo: number, hours: number, minutes: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

const seedOrd4Date = relativeDate(10, 11, 24);
const seedOrd5Date = relativeDate(2, 14, 18);
const seedOrd6Date = relativeDate(0, 9, 45);
const seedOrd7Date = relativeDate(0, 11, 32);
const seedOrd8Date = relativeDate(0, 13, 15);

export const INITIAL_ORDERS: Order[] = [
  {
    orderNumber: 4,
    registerNumber: DEFAULT_REGISTER_NUMBER,
    location: 'Dining In',
    paymentType: 'Card',
    employeeId: 'EMP-108',
    employeeRole: 'staff',
    createdAt: formatTimestamp(seedOrd4Date),
    completedAt: seedOrd4Date.getTime(),
    paidInput: '21.32',
    status: 'completed',
    items: [
      {
        id: 'ord4-1',
        menuItemId: 'guatemalan-antigua',
        category: 'roasted-beans',
        name: 'Guatemalan Antigua',
        unitPrice: 16.5,
        addIns: [
          { id: 'o4a1', addInId: 'ground-coffee', name: 'Ground Coffee', modifier: 'Add', price: 0.0 },
        ],
      },
      {
        id: 'ord4-2',
        menuItemId: 'banana-walnut-muffin',
        category: 'bakery',
        name: 'Banana Muffin',
        unitPrice: 3.15,
        addIns: [],
      },
    ],
  },
  {
    orderNumber: 5,
    registerNumber: DEFAULT_REGISTER_NUMBER,
    location: 'Dining In',
    paymentType: 'Nets',
    employeeId: 'EMP-104',
    employeeRole: 'staff',
    createdAt: formatTimestamp(seedOrd5Date),
    completedAt: seedOrd5Date.getTime(),
    paidInput: '12.91',
    status: 'completed',
    items: [
      {
        id: 'ord5-1',
        menuItemId: 'cappuccino',
        category: 'coffee',
        name: 'Cappuccino',
        size: 'Medium',
        unitPrice: 4.95,
        addIns: [
          { id: 'o5a1', addInId: 'oat-milk', name: 'Oat Milk', modifier: 'Add', price: 0.75 },
        ],
      },
      {
        id: 'ord5-2',
        menuItemId: 'butter-croissant',
        category: 'bakery',
        name: 'Butter Croissant',
        unitPrice: 3.25,
        addIns: [
          { id: 'o5a2', addInId: 'heated', name: 'Heated', modifier: 'Add', price: 0.0 },
          { id: 'o5a3', addInId: 'on-plate', name: 'On Plate', modifier: 'Add', price: 0.0 },
        ],
      },
      {
        id: 'ord5-3',
        menuItemId: 'earl-grey',
        category: 'tea',
        name: 'Earl Grey',
        size: 'Large',
        unitPrice: 2.95,
        addIns: [],
      },
    ],
  },
  {
    orderNumber: 6,
    registerNumber: DEFAULT_REGISTER_NUMBER,
    location: 'Take Away',
    paymentType: 'Cash',
    employeeId: 'EMP-104',
    employeeRole: 'staff',
    createdAt: formatTimestamp(seedOrd6Date),
    completedAt: seedOrd6Date.getTime(),
    paidInput: '25.00',
    status: 'completed',
    items: [
      {
        id: 'ord6-1',
        menuItemId: 'ethiopian-roast',
        category: 'roasted-beans',
        name: 'Ethiopian Roast',
        unitPrice: 17.0,
        addIns: [
          { id: 'o6a1', addInId: 'whole-bean', name: 'Whole Bean', modifier: 'Add', price: 0.0 },
        ],
      },
      {
        id: 'ord6-2',
        menuItemId: 'cold-brew',
        category: 'coffee',
        name: 'Cold Brew',
        size: 'Medium',
        unitPrice: 4.75,
        addIns: [
          { id: 'o6a2', addInId: 'ice', name: 'Ice', modifier: 'Lite', price: 0.0 },
        ],
      },
    ],
  },
  {
    orderNumber: 7,
    registerNumber: DEFAULT_REGISTER_NUMBER,
    location: 'Dining In',
    paymentType: 'QR',
    employeeId: 'EMP-108',
    employeeRole: 'staff',
    customerId: 'cust-priya',
    customerName: 'Priya Nair',
    customerPhone: '555-0194',
    createdAt: formatTimestamp(seedOrd7Date),
    completedAt: seedOrd7Date.getTime(),
    paidInput: '15.46',
    status: 'completed',
    items: [
      {
        id: 'ord7-1',
        menuItemId: 'strawberry-banana',
        category: 'smoothie',
        name: 'Strawberry Banana',
        size: 'Large',
        unitPrice: 6.25,
        addIns: [
          { id: 'o7a1', addInId: 'protein-boost', name: 'Protein Boost', modifier: 'Add', price: 1.50 },
        ],
      },
      {
        id: 'ord7-2',
        menuItemId: 'avocado-toast',
        category: 'bakery',
        name: 'Avocado Toast',
        unitPrice: 6.50,
        addIns: [
          { id: 'o7a2', addInId: 'on-plate', name: 'On Plate', modifier: 'Add', price: 0.0 },
        ],
      },
    ],
  },
  // Order #8 — Active open order
  {
    orderNumber: 8,
    registerNumber: DEFAULT_REGISTER_NUMBER,
    location: 'Take Away',
    paymentType: 'Cash',
    employeeId: 'EMP-104',
    employeeRole: 'staff',
    createdAt: formatTimestamp(seedOrd8Date),
    paidInput: '',
    status: 'open',
    items: [
      {
        id: 'ord8-1',
        menuItemId: 'brewed-coffee',
        category: 'coffee',
        name: 'Brewed Coffee',
        size: 'Large',
        unitPrice: 6.48,
        addIns: [
          { id: 'o8a1', addInId: 'sugar', name: 'Sugar', modifier: 'Lite', price: 0.0 },
          { id: 'o8a2', addInId: 'fresh-milk', name: 'Fresh Milk', modifier: 'Add', price: 0.75 },
        ],
      },
      {
        id: 'ord8-2',
        menuItemId: 'peppermint-green-tea',
        category: 'tea',
        name: 'Peppermint Green Tea',
        size: 'Large',
        unitPrice: 2.76,
        addIns: [
          { id: 'o8a3', addInId: 'soy-milk', name: 'Soy Milk', modifier: 'Extra', price: 0.50 },
        ],
      },
      {
        id: 'ord8-3',
        menuItemId: 'mango-juice',
        category: 'juice',
        name: 'Mango Juice',
        size: 'Medium',
        unitPrice: 3.60,
        addIns: [],
      },
      {
        id: 'ord8-4',
        menuItemId: 'blueberry-danish',
        category: 'bakery',
        name: 'Blueberry Danish',
        unitPrice: 2.50,
        addIns: [
          { id: 'o8a4', addInId: 'heated', name: 'Heated', modifier: 'Add', price: 0.0 },
          { id: 'o8a5', addInId: 'on-plate', name: 'On Plate', modifier: 'Add', price: 0.0 },
        ],
      },
      {
        id: 'ord8-5',
        menuItemId: 'mexican-chiapas',
        category: 'roasted-beans',
        name: 'Mexican Chiapas',
        unitPrice: 15.0,
        addIns: [],
      },
    ],
  },
];

export const INITIAL_CUSTOMERS: CustomerProfile[] = [
  {
    id: 'cust-priya',
    name: 'Priya Nair',
    phone: '555-0194',
    createdAt: '7/4/2023 15:34',
    orderHistory: [
      {
        orderNumber: 7,
        total: 15.46,
        itemCount: 2,
        timestamp: '7/4/2023 15:34',
        summary: 'Strawberry Banana, Avocado Toast',
      },
    ],
  },
  {
    id: 'cust-arjun',
    name: 'Arjun Kumar',
    phone: '555-0142',
    createdAt: '7/4/2023 14:42',
    orderHistory: [
      {
        orderNumber: 6,
        total: 10.69,
        itemCount: 2,
        timestamp: '7/4/2023 14:42',
        summary: 'Matcha Latte, Iced Latte',
      },
    ],
  },
  {
    id: 'cust-maya',
    name: 'Maya Lin',
    phone: '555-0188',
    createdAt: '7/4/2023 13:18',
    orderHistory: [
      {
        orderNumber: 5,
        total: 10.14,
        itemCount: 2,
        timestamp: '7/4/2023 13:18',
        summary: 'Cappuccino, Butter Croissant',
      },
    ],
  },
];

