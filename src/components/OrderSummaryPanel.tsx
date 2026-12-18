import React, { useState } from 'react';
import {
  ArrowRightCircle,
  Banknote,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FileText,
  Gift,
  History,
  Printer,
  QrCode,
  Search,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  calculateOrderTotals,
  formatCurrency,
  formatPaymentModeWithCode,
} from '../data/menuData';
import {
  CustomerProfile,
  Order,
  OrderLocation,
  OrderTotals,
  PaymentType,
} from '../types/pos';
import { DiningInIcon, TakeAwayIcon } from './PosIcons';

interface OrderSummaryPanelProps {
  order: Order;
  totals: OrderTotals;
  allOrders: Order[];
  customers: CustomerProfile[];
  taxPercent: number;
  onChangeTaxPercent: (taxPercent: number) => void;
  onChangeDiscountPercent: (discountPercent: number) => void;
  onLoadOrder: (orderNumber: number) => void;
  onSelectCustomer: (customer: CustomerProfile | null) => void;
  onAddCustomer: (name: string, phone: string) => CustomerProfile | null;
  onChangeRegister: (registerNumber: string) => void;
  onChangeLocation: (location: OrderLocation) => void;
  onChangePaymentType: (paymentType: PaymentType) => void;
  onKeypadPress: (key: string) => void;
  onFillExactAmount: () => void;
  onPrintOrder: () => void;
  onNextOrder: () => void;
  onVoidOrder: () => void;
}

export function OrderSummaryPanel({
  order,
  totals,
  allOrders,
  customers,
  taxPercent,
  onChangeTaxPercent,
  onChangeDiscountPercent,
  onLoadOrder,
  onSelectCustomer,
  onAddCustomer,
  onChangeRegister,
  onChangeLocation,
  onChangePaymentType,
  onKeypadPress,
  onFillExactAmount,
  onPrintOrder,
  onNextOrder,
  onVoidOrder,
}: OrderSummaryPanelProps) {
  const [searchValue, setSearchValue] = useState('');
  const [showOrderDropdown, setShowOrderDropdown] = useState(false);
  const [searchFeedback, setSearchFeedback] = useState<string | null>(null);
  const [customerQuery, setCustomerQuery] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [showAddCustomerForm, setShowAddCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [showCustomerHistory, setShowCustomerHistory] = useState(false);
  const [taxDraft, setTaxDraft] = useState<string>(String(totals.taxRatePercent));
  const [isEditingTax, setIsEditingTax] = useState(false);
  const [discountDraft, setDiscountDraft] = useState<string>(
    String(totals.discountPercent)
  );
  const [isEditingDiscount, setIsEditingDiscount] = useState(false);
  const [confirmingVoidOrderNumber, setConfirmingVoidOrderNumber] = useState<
    number | null
  >(null);

  const isOpenOrder = order.status === 'open';
  const isConfirmingVoid =
    isOpenOrder && confirmingVoidOrderNumber === order.orderNumber;

  const selectedCustomer = order.customerId
    ? customers.find((c) => c.id === order.customerId) ?? null
    : null;

  const normalizedQuery = customerQuery.trim().toLowerCase();
  const normalizedDigits = customerQuery.replace(/\D/g, '');
  const filteredCustomers = customers.filter((c) => {
    if (!normalizedQuery) return true;
    const nameMatch = c.name.toLowerCase().includes(normalizedQuery);
    const phoneMatch = c.phone.toLowerCase().includes(normalizedQuery);
    const digitMatch =
      normalizedDigits.length > 0 &&
      c.phone.replace(/\D/g, '').includes(normalizedDigits);
    return nameMatch || phoneMatch || digitMatch;
  });

  const handleQuickAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const created = onAddCustomer(newCustomerName, newCustomerPhone);
    if (created) {
      setNewCustomerName('');
      setNewCustomerPhone('');
      setShowAddCustomerForm(false);
      setCustomerQuery('');
      setShowCustomerDropdown(false);
    }
  };

  const openPrefilledAddForm = (seedText: string) => {
    const trimmed = seedText.trim();
    const looksLikePhone = /^[\d\s\-()+]{3,}$/.test(trimmed);
    setNewCustomerName(looksLikePhone ? '' : trimmed);
    setNewCustomerPhone(looksLikePhone ? trimmed : '');
    setShowAddCustomerForm(true);
    setShowCustomerDropdown(false);
  };

  const displayedTaxValue = isEditingTax
    ? taxDraft
    : String(Number(totals.taxRatePercent.toFixed(2)));

  const displayedDiscountValue = isEditingDiscount
    ? discountDraft
    : String(Number(totals.discountPercent.toFixed(2)));

  const filteredOrders = allOrders
    .filter((o) =>
      searchValue.trim() === ''
        ? true
        : String(o.orderNumber).includes(searchValue.trim())
    )
    .sort((a, b) => b.orderNumber - a.orderNumber);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseInt(searchValue.trim(), 10);
    if (Number.isNaN(num)) return;
    const found = allOrders.find((o) => o.orderNumber === num);
    if (found) {
      onLoadOrder(found.orderNumber);
      setSearchValue('');
      setShowOrderDropdown(false);
      setSearchFeedback(null);
    } else {
      setSearchFeedback(`Order #${num} not found`);
      setTimeout(() => setSearchFeedback(null), 2200);
    }
  };

  const keypadKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '.', 'C'];

  return (
    <aside className="flex flex-col gap-3 w-full">
      {/* Top Search Order & Register # Table */}
      <div className="relative">
        <form
          onSubmit={handleSearchSubmit}
          className="border border-[#7b5d47] bg-[#fbf7f1] text-[12px] shadow-xs"
        >
          <div className="grid grid-cols-[1fr_1fr] border-b border-[#8e715b]">
            <label
              htmlFor="search-order-input"
              className="px-2 py-1 font-medium text-[#3d2517] bg-[#f4eadc] border-r border-[#8e715b] flex items-center gap-1 whitespace-nowrap"
            >
              <span>Search Order</span>
            </label>
            <div className="relative flex items-center bg-white">
              <input
                id="search-order-input"
                type="text"
                inputMode="numeric"
                value={searchValue}
                placeholder={`#${order.orderNumber}`}
                onFocus={() => setShowOrderDropdown(true)}
                onBlur={() => setTimeout(() => setShowOrderDropdown(false), 160)}
                onChange={(e) => {
                  setSearchValue(e.target.value.replace(/[^\d]/g, ''));
                  setShowOrderDropdown(true);
                }}
                className="w-full px-2 py-1 text-[12px] font-mono tabular-nums text-[#2b180e] bg-transparent focus:outline-none focus:bg-[#fffaf2]"
              />
              <button
                type="submit"
                title="Find order"
                aria-label="Find order"
                className="pr-1.5 text-[#7a583f] hover:text-[#462a1a]"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-[1fr_1fr]">
            <label
              htmlFor="register-number-input"
              className="px-2 py-1 font-medium text-[#3d2517] bg-[#f4eadc] border-r border-[#8e715b] whitespace-nowrap"
            >
              Register #:
            </label>
            <input
              id="register-number-input"
              type="text"
              value={order.registerNumber}
              onChange={(e) => onChangeRegister(e.target.value.slice(0, 10))}
              className="w-full px-2 py-1 text-[12px] font-mono tabular-nums text-[#2b180e] bg-[#fbf7f1] focus:outline-none focus:bg-white"
            />
          </div>
        </form>

        {searchFeedback && (
          <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-[#5c281c] text-[#fdf6ee] text-[11px] px-2.5 py-1 rounded shadow">
            {searchFeedback}
          </div>
        )}

        {showOrderDropdown && filteredOrders.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#9e7d62] rounded shadow-lg max-h-48 overflow-y-auto pos-scroll">
            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#7c5d46] bg-[#f7efe4] border-b border-[#e4d4c2]">
              Saved Orders
            </div>
            {filteredOrders.map((saved) => {
              const savedTotals = calculateOrderTotals(
                saved.items,
                saved.paidInput,
                saved.taxRatePercent ?? taxPercent,
                saved.discountPercent ?? 0,
                saved.serviceChargePercent ?? 0
              );
              const isCurrent = saved.orderNumber === order.orderNumber;
              return (
                <button
                  key={saved.orderNumber}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onLoadOrder(saved.orderNumber);
                    setSearchValue('');
                    setShowOrderDropdown(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 text-[11.5px] flex items-center justify-between border-b border-[#f1e7da] last:border-b-0 transition-colors ${
                    isCurrent
                      ? 'bg-[#efe0ce] font-semibold text-[#3a2113]'
                      : 'hover:bg-[#faf4ec] text-[#3a2113]'
                  }`}
                >
                  <span className="font-mono tabular-nums">
                    Order #{saved.orderNumber}
                  </span>
                  <span className="font-mono tabular-nums text-[#6d4c35]">
                    {formatCurrency(savedTotals.total)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Customer Quick-Select & Order History (localStorage) */}
      <div className="relative">
        <div className="border border-[#7b5d47] bg-[#fbf7f1] text-[11.5px] shadow-xs">
          <div className="flex items-center justify-between px-2 py-1 bg-[#f4eadc] border-b border-[#8e715b]">
            <label
              htmlFor="customer-quick-search"
              className="font-semibold text-[#3d2517] flex items-center gap-1 whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 text-[#6b4228]" />
              <span>Customer</span>
            </label>
            <button
              type="button"
              onClick={() => {
                setShowAddCustomerForm((prev) => !prev);
                setShowCustomerDropdown(false);
              }}
              title="Add new customer"
              className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-[#5c3620] hover:text-[#2b180e] cursor-pointer"
            >
              <UserPlus className="w-3 h-3" />
              <span>{showAddCustomerForm ? 'Close' : 'New'}</span>
            </button>
          </div>

          {showAddCustomerForm ? (
            <form
              onSubmit={handleQuickAddCustomer}
              className="p-2 space-y-1.5 bg-[#fdfaf5]"
            >
              <input
                type="text"
                value={newCustomerName}
                onChange={(e) => setNewCustomerName(e.target.value.slice(0, 32))}
                placeholder="Customer name"
                aria-label="New customer name"
                className="w-full px-2 py-1 rounded border border-[#bfa489] bg-white text-[11.5px] text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
              />
              <input
                type="tel"
                value={newCustomerPhone}
                onChange={(e) => setNewCustomerPhone(e.target.value.slice(0, 18))}
                placeholder="Phone (e.g. 555-0199)"
                aria-label="New customer phone"
                className="w-full px-2 py-1 rounded border border-[#bfa489] bg-white text-[11.5px] font-mono text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
              />
              <button
                type="submit"
                className="w-full h-7 rounded bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[11px] font-bold transition-colors cursor-pointer"
              >
                Save &amp; Select
              </button>
            </form>
          ) : (
            <div className="relative flex items-center bg-white">
              <input
                id="customer-quick-search"
                type="text"
                value={customerQuery}
                placeholder={
                  selectedCustomer
                    ? selectedCustomer.name
                    : order.customerName || 'Name or phone...'
                }
                onFocus={() => setShowCustomerDropdown(true)}
                onBlur={() =>
                  setTimeout(() => setShowCustomerDropdown(false), 180)
                }
                onChange={(e) => {
                  setCustomerQuery(e.target.value);
                  setShowCustomerDropdown(true);
                }}
                className="w-full px-2 py-1 text-[11.5px] text-[#2b180e] placeholder:text-[#7c614c] bg-transparent focus:outline-none focus:bg-[#fffaf2]"
              />
              {(selectedCustomer || order.customerName) && (
                <button
                  type="button"
                  title="Detach customer from order"
                  aria-label="Detach customer"
                  onClick={() => {
                    onSelectCustomer(null);
                    setShowCustomerHistory(false);
                    setCustomerQuery('');
                  }}
                  className="pr-1.5 text-[#8a513e] hover:text-[#6e2418] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Selected Customer Active Bar & Order History Toggle */}
          {selectedCustomer && !showAddCustomerForm && (
            <div className="border-t border-[#d8c4ae] bg-[#f7efe4] px-2 py-1.5">
              <div className="flex items-center justify-between gap-1">
                <div className="min-w-0">
                  <div className="font-semibold text-[#3a2113] truncate text-[11.5px]">
                    {selectedCustomer.name}
                  </div>
                  {selectedCustomer.phone && (
                    <div className="font-mono text-[10px] tabular-nums text-[#6d4c35]">
                      {selectedCustomer.phone}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowCustomerHistory((prev) => !prev)}
                  className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#c8ae93] bg-white hover:bg-[#efe3d4] text-[10px] font-bold text-[#4d2f1d] cursor-pointer"
                >
                  <History className="w-2.5 h-2.5" />
                  <span>{selectedCustomer.orderHistory.length}</span>
                  {showCustomerHistory ? (
                    <ChevronUp className="w-2.5 h-2.5" />
                  ) : (
                    <ChevronDown className="w-2.5 h-2.5" />
                  )}
                </button>
              </div>

              {showCustomerHistory && (
                <div className="mt-1.5 pt-1.5 border-t border-[#dfccb8] space-y-1 max-h-32 overflow-y-auto pos-scroll">
                  {selectedCustomer.orderHistory.length === 0 ? (
                    <p className="text-[10.5px] text-[#7c5d46]">
                      No completed orders recorded yet.
                    </p>
                  ) : (
                    selectedCustomer.orderHistory.map((rec) => {
                      const existsInOrders = allOrders.some(
                        (o) => o.orderNumber === rec.orderNumber
                      );
                      return (
                        <button
                          key={`${selectedCustomer.id}-ord-${rec.orderNumber}`}
                          type="button"
                          disabled={!existsInOrders}
                          onClick={() =>
                            existsInOrders && onLoadOrder(rec.orderNumber)
                          }
                          title={
                            existsInOrders
                              ? `Load Order #${rec.orderNumber}`
                              : `Order #${rec.orderNumber}`
                          }
                          className={`w-full text-left px-1.5 py-1 rounded border border-[#e3d2bf] bg-white text-[10.5px] transition-colors ${
                            existsInOrders
                              ? 'hover:bg-[#f4e7d8] cursor-pointer'
                              : 'opacity-75 cursor-default'
                          }`}
                        >
                          <div className="flex items-center justify-between font-mono font-semibold text-[#3a2113] tabular-nums">
                            <span>#{rec.orderNumber}</span>
                            <span>{formatCurrency(rec.total)}</span>
                          </div>
                          <div className="text-[10px] text-[#6d4c35] truncate">
                            {rec.summary}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Customer Quick-Select Dropdown */}
        {showCustomerDropdown && !showAddCustomerForm && (
          <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#9e7d62] rounded shadow-lg max-h-52 overflow-y-auto pos-scroll">
            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#7c5d46] bg-[#f7efe4] border-b border-[#e4d4c2] flex items-center justify-between">
              <span>Customers ({filteredCustomers.length})</span>
            </div>
            {filteredCustomers.length === 0 ? (
              <div className="p-2 text-center space-y-1.5">
                <p className="text-[11px] text-[#75553e]">No matching customer</p>
                {customerQuery.trim() && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      openPrefilledAddForm(customerQuery);
                    }}
                    className="w-full py-1 px-2 rounded bg-[#4a2b1a] text-[#fdf6ee] text-[11px] font-semibold cursor-pointer"
                  >
                    + Add &ldquo;{customerQuery.trim()}&rdquo;
                  </button>
                )}
              </div>
            ) : (
              filteredCustomers.map((customer) => {
                const isSelected = customer.id === order.customerId;
                const lifetimeSpent = customer.orderHistory.reduce(
                  (sum, rec) => sum + rec.total,
                  0
                );
                return (
                  <button
                    key={customer.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelectCustomer(customer);
                      setCustomerQuery('');
                      setShowCustomerDropdown(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 border-b border-[#f1e7da] last:border-b-0 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#efe0ce] text-[#3a2113]'
                        : 'hover:bg-[#faf4ec] text-[#3a2113]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11.5px]">
                      <span className="font-semibold truncate">
                        {customer.name}
                      </span>
                      <span className="font-mono text-[10.5px] tabular-nums text-[#6d4c35] shrink-0">
                        {customer.orderHistory.length}{' '}
                        {customer.orderHistory.length === 1 ? 'ord' : 'ords'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums text-[#7a5b44]">
                      <span className="truncate">
                        {customer.phone || 'No phone'}
                      </span>
                      {lifetimeSpent > 0 && (
                        <span>{formatCurrency(lifetimeSpent)}</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* ORDER SUMMARY Table */}
      <div>
        <h2 className="text-center text-[11.5px] font-bold tracking-[0.06em] text-[#5c3a25] mb-1">
          ORDER SUMMARY
        </h2>
        <div className="border border-[#7b5d47] bg-[#fbf7f1] text-[12px]">
          <div className="grid grid-cols-[1.05fr_1fr] border-b border-[#c5ad96]">
            <div className="px-2 py-1 text-right font-medium text-[#4a301f] bg-[#f5ece0] border-r border-[#c5ad96]">
              Location
            </div>
            <div className="px-2 py-1 text-left font-medium text-[#2b180e] truncate">
              {order.location}
            </div>
          </div>

          <div className="grid grid-cols-[1.05fr_1fr] border-b border-[#c5ad96]">
            <div className="px-2 py-1 text-right font-medium text-[#4a301f] bg-[#f5ece0] border-r border-[#c5ad96]">
              Subtotal
            </div>
            <div className="px-2 py-1 text-right font-mono tabular-nums text-[#2b180e]">
              {formatCurrency(totals.subtotal)}
            </div>
          </div>

          <div className="grid grid-cols-[1.05fr_1fr] border-b border-[#c5ad96]">
            <div className="px-1.5 py-1 flex items-center justify-end gap-1 font-medium text-[#4a301f] bg-[#f5ece0] border-r border-[#c5ad96]">
              <label htmlFor="order-discount-input" className="whitespace-nowrap">
                Disc
              </label>
              <div className="inline-flex items-center bg-white border border-[#cbb49c] rounded px-1">
                <input
                  id="order-discount-input"
                  type="text"
                  inputMode="decimal"
                  aria-label="Order discount percentage"
                  value={displayedDiscountValue}
                  onFocus={() => {
                    setDiscountDraft(
                      String(Number(totals.discountPercent.toFixed(2)))
                    );
                    setIsEditingDiscount(true);
                  }}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/[^0-9.]/g, '');
                    if ((cleaned.match(/\./g) || []).length > 1) return;
                    setDiscountDraft(cleaned);
                    const parsed = Number.parseFloat(cleaned);
                    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
                      onChangeDiscountPercent(parsed);
                    } else if (cleaned === '') {
                      onChangeDiscountPercent(0);
                    }
                  }}
                  onBlur={() => {
                    setIsEditingDiscount(false);
                    const parsed = Number.parseFloat(discountDraft);
                    if (Number.isFinite(parsed) && parsed >= 0) {
                      onChangeDiscountPercent(Math.min(100, parsed));
                    } else {
                      onChangeDiscountPercent(0);
                    }
                  }}
                  className="w-[34px] text-right font-mono text-[11px] tabular-nums text-[#2b180e] bg-transparent focus:outline-none"
                />
                <span className="text-[10.5px] font-mono text-[#6f4f38]">%</span>
              </div>
            </div>
            <div
              className={`px-2 py-1 text-right font-mono tabular-nums flex items-center justify-end ${
                totals.discountAmount > 0
                  ? 'font-semibold text-[#7b3122]'
                  : 'text-[#2b180e]'
              }`}
            >
              {totals.discountAmount > 0
                ? formatCurrency(-totals.discountAmount)
                : formatCurrency(0)}
            </div>
          </div>

          {(totals.serviceChargeAmount ?? 0) > 0 && (
            <div className="grid grid-cols-[1.05fr_1fr] border-b border-[#c5ad96]">
              <div className="px-2 py-1 text-right font-medium text-[#4a301f] bg-[#f5ece0] border-r border-[#c5ad96] whitespace-nowrap">
                Svc ({totals.serviceChargePercent ?? 0}%)
              </div>
              <div className="px-2 py-1 text-right font-mono tabular-nums text-[#2b180e]">
                {formatCurrency(totals.serviceChargeAmount ?? 0)}
              </div>
            </div>
          )}

          <div className="grid grid-cols-[1.05fr_1fr] border-b border-[#c5ad96]">
            <div className="px-1.5 py-1 flex items-center justify-end gap-1 font-medium text-[#4a301f] bg-[#f5ece0] border-r border-[#c5ad96]">
              <label htmlFor="sales-tax-input" className="whitespace-nowrap">
                Tax
              </label>
              <div className="inline-flex items-center bg-white border border-[#cbb49c] rounded px-1">
                <input
                  id="sales-tax-input"
                  type="text"
                  inputMode="decimal"
                  aria-label="Sales tax percentage"
                  value={displayedTaxValue}
                  onFocus={() => {
                    setTaxDraft(String(Number(totals.taxRatePercent.toFixed(2))));
                    setIsEditingTax(true);
                  }}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/[^0-9.]/g, '');
                    if ((cleaned.match(/\./g) || []).length > 1) return;
                    setTaxDraft(cleaned);
                    const parsed = Number.parseFloat(cleaned);
                    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
                      onChangeTaxPercent(parsed);
                    } else if (cleaned === '') {
                      onChangeTaxPercent(0);
                    }
                  }}
                  onBlur={() => {
                    setIsEditingTax(false);
                    const parsed = Number.parseFloat(taxDraft);
                    if (Number.isFinite(parsed) && parsed >= 0) {
                      onChangeTaxPercent(Math.min(100, parsed));
                    } else {
                      onChangeTaxPercent(0);
                    }
                  }}
                  className="w-[34px] text-right font-mono text-[11px] tabular-nums text-[#2b180e] bg-transparent focus:outline-none"
                />
                <span className="text-[10.5px] font-mono text-[#6f4f38]">%</span>
              </div>
            </div>
            <div className="px-2 py-1 text-right font-mono tabular-nums text-[#2b180e] flex items-center justify-end">
              {formatCurrency(totals.tax)}
            </div>
          </div>

          <button
            type="button"
            onClick={onFillExactAmount}
            title="Tap to tender exact order total"
            className="w-full grid grid-cols-[1.05fr_1fr] border-b border-[#c5ad96] hover:bg-[#f4e6d6] transition-colors text-left"
          >
            <div className="px-2 py-1 text-right font-semibold text-[#3d2415] bg-[#f5ece0] border-r border-[#c5ad96]">
              Order Total
            </div>
            <div className="px-2 py-1 text-right font-mono font-bold tabular-nums text-[#2b180e]">
              {formatCurrency(totals.total)}
            </div>
          </button>

          <div className="grid grid-cols-[1.05fr_1fr] border-b border-[#c5ad96]">
            <div className="px-2 py-1 text-right font-medium text-[#4a301f] bg-[#f5ece0] border-r border-[#c5ad96]">
              Payment Type
            </div>
            <div className="px-2 py-1 text-left font-medium text-[#2b180e] truncate">
              {formatPaymentModeWithCode(order.paymentType)}
            </div>
          </div>

          <div className="grid grid-cols-[1.05fr_1fr] border-b border-[#c5ad96]">
            <div className="px-2 py-1 text-right font-medium text-[#4a301f] bg-[#f5ece0] border-r border-[#c5ad96]">
              Total Paid
            </div>
            <div className="px-2 py-1 text-right font-mono font-semibold tabular-nums text-[#2b180e] bg-white">
              {order.paidInput === '' ? '' : formatCurrency(totals.paid)}
            </div>
          </div>

          <div className="grid grid-cols-[1.05fr_1fr]">
            <div className="px-2 py-1 text-right font-medium text-[#4a301f] bg-[#f5ece0] border-r border-[#c5ad96]">
              Change
            </div>
            <div
              className={`px-2 py-1 text-right font-mono font-semibold tabular-nums ${
                totals.change < 0
                  ? 'text-[#7b3122]'
                  : totals.change > 0
                  ? 'text-[#245c34]'
                  : 'text-[#2b180e]'
              }`}
            >
              {formatCurrency(totals.change)}
            </div>
          </div>
        </div>
      </div>

      {/* Tactile Register Controls & Keypad Frame */}
      <div className="pos-panel rounded-xl p-2.5 flex flex-col gap-2">
        {/* Dining In / Take Away */}
        <button
          type="button"
          onClick={() => onChangeLocation('Dining In')}
          className={`w-full h-10 px-3 rounded-lg flex items-center justify-center gap-2 text-[13px] font-bold tracking-[0.04em] text-[#442818] cursor-pointer ${
            order.location === 'Dining In' ? 'pos-tile-active' : 'pos-tile'
          }`}
        >
          <DiningInIcon className="w-6 h-5 shrink-0 text-[#4c2e1c]" />
          <span className="whitespace-nowrap">DINING IN</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeLocation('Take Away')}
          className={`w-full h-10 px-3 rounded-lg flex items-center justify-center gap-2 text-[13px] font-bold tracking-[0.04em] text-[#442818] cursor-pointer ${
            order.location === 'Take Away' ? 'pos-tile-active' : 'pos-tile'
          }`}
        >
          <TakeAwayIcon className="w-5 h-5 shrink-0 text-[#4c2e1c]" />
          <span className="whitespace-nowrap">TAKE AWAY</span>
        </button>

        {/* Payment Method Selector */}
        <div className="grid grid-cols-3 gap-1.5 pt-0.5">
          {(
            [
              { id: 'Cash', label: 'Cash', shortLabel: 'Cash', Icon: Banknote },
              { id: 'Card', label: 'Visa/Master', shortLabel: 'Visa/MC', Icon: CreditCard },
              { id: 'Nets', label: 'Nets', shortLabel: 'Nets', Icon: Smartphone },
              { id: 'QR', label: 'QR Pay', shortLabel: 'QR', Icon: QrCode },
              { id: 'Cheque', label: 'Cheque', shortLabel: 'Cheque', Icon: FileText },
              { id: 'Gift Card', label: 'Gift Card', shortLabel: 'Gift', Icon: Gift },
            ] as const
          ).map(({ id, label, shortLabel, Icon }) => {
            const active = order.paymentType === id;
            return (
              <button
                key={id}
                type="button"
                title={label}
                aria-label={`Pay by ${label}`}
                aria-pressed={active}
                onClick={() => onChangePaymentType(id)}
                className={`h-11 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[#4c2e1c] cursor-pointer px-1 ${
                  active ? 'pos-tile-active' : 'pos-tile'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                <span className="text-[10px] font-bold leading-none tracking-tight whitespace-nowrap">
                  {shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* 3x4 Cash Register Numeric Keypad */}
        <div className="grid grid-cols-3 gap-1.5 pt-0.5">
          {keypadKeys.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onKeypadPress(key)}
              aria-label={key === 'C' ? 'Clear payment' : `Digit ${key}`}
              className={`h-11 rounded-lg font-sans font-bold text-[19px] tabular-nums flex items-center justify-center cursor-pointer ${
                key === 'C'
                  ? 'pos-tile text-[#752e1e]'
                  : 'pos-tile text-[#442717]'
              }`}
            >
              {key}
            </button>
          ))}
        </div>

        {/* Print Order & Next Order Actions */}
        <div className="flex flex-col gap-1.5 pt-1">
          <button
            type="button"
            onClick={onPrintOrder}
            className="pos-tile w-full h-10 px-3 rounded-lg flex items-center justify-center gap-2 text-[12.5px] font-bold tracking-[0.04em] text-[#442818] cursor-pointer"
          >
            <Printer className="w-4 h-4 shrink-0 text-[#4c2e1c]" strokeWidth={2.3} />
            <span className="whitespace-nowrap">PRINT ORDER</span>
          </button>

          <button
            type="button"
            onClick={onNextOrder}
            className="pos-tile w-full h-10 px-3 rounded-lg flex items-center justify-center gap-2 text-[12.5px] font-bold tracking-[0.04em] text-[#442818] cursor-pointer"
          >
            <ArrowRightCircle
              className="w-4 h-4 shrink-0 text-[#4c2e1c]"
              strokeWidth={2.3}
            />
            <span className="whitespace-nowrap">NEXT ORDER</span>
          </button>

          {isConfirmingVoid ? (
            <div className="rounded-lg border border-[#b96d60] bg-[#fdf1ee] p-2 flex flex-col gap-1.5">
              <div className="text-center text-[11.5px] font-bold text-[#751f17] font-mono tabular-nums">
                Void Order #{order.orderNumber}?
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingVoidOrderNumber(null);
                    onVoidOrder();
                  }}
                  className="h-8 rounded-md bg-[#8f241b] hover:bg-[#751b14] text-[#fff8f6] text-[11.5px] font-bold tracking-[0.02em] transition-colors cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingVoidOrderNumber(null)}
                  className="pos-tile h-8 rounded-md text-[11.5px] font-bold text-[#442818] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={!isOpenOrder}
              onClick={() => setConfirmingVoidOrderNumber(order.orderNumber)}
              title={
                isOpenOrder
                  ? `Permanently void Order #${order.orderNumber} from active queue`
                  : 'Completed orders cannot be voided'
              }
              className={`w-full h-10 px-3 rounded-lg border flex items-center justify-center gap-2 text-[12.5px] font-bold tracking-[0.04em] transition-colors ${
                isOpenOrder
                  ? 'border-[#b97366] bg-gradient-to-b from-[#fdf2ef] to-[#f4ddd7] hover:from-[#fae6e0] hover:to-[#eeccc4] text-[#7c2219] shadow-xs cursor-pointer'
                  : 'border-[#cbbba9] bg-[#efe7dd] text-[#9b8575] opacity-65 cursor-not-allowed'
              }`}
            >
              <Trash2 className="w-4 h-4 shrink-0" strokeWidth={2.3} />
              <span className="whitespace-nowrap">VOID ORDER</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
