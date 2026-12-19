import React, { useMemo } from 'react';
import { Printer, RotateCcw, Trash2, X } from 'lucide-react';
import {
  DEFAULT_BRAND_SETTINGS,
  formatCurrency,
  formatPaymentTypeLabel,
  formatPercent,
  formatTaxPercent,
  getPaymentModeCode,
  getPaymentReferenceCode,
} from '../data/menuData';
import { BrandSettings, Order, OrderTotals } from '../types/pos';
import { derivePaymentStatus, isOrderLocked } from '../domain/orders';
import { FreddersEmblem } from './PosIcons';

interface ThermalReceiptProps {
  order: Order;
  totals: OrderTotals;
  selectedLineId: string | null;
  onSelectLine: (lineId: string) => void;
  onRemoveLine: (lineId: string) => void;
  onRemoveAddIn: (lineId: string, addInInstanceId: string) => void;
  onClearAll?: () => void;
  liveTimestamp?: string;
  isPrinting?: boolean;
  printable?: boolean;
  brand?: BrandSettings;
}

/**
 * Generates deterministic high-contrast thermal barcode bars for a payment/order code.
 */
function buildBarcodeBars(code: string): { x: number; w: number }[] {
  const bars: { x: number; w: number }[] = [];
  let cursor = 0;

  // Start guard pattern
  const pushBar = (w: number, gap: number) => {
    bars.push({ x: cursor, w });
    cursor += w + gap;
  };
  pushBar(2, 1);
  pushBar(1, 2);

  for (let i = 0; i < code.length; i += 1) {
    const ch = code.charCodeAt(i);
    const b1 = (ch % 3) + 1;
    const g1 = ((ch >> 2) % 2) + 1;
    const b2 = ((ch >> 3) % 2) + 1;
    const g2 = ((ch >> 4) % 2) + 1;
    pushBar(b1, g1);
    pushBar(b2, g2);
  }

  // Stop guard pattern
  pushBar(2, 1);
  pushBar(1, 1);
  pushBar(2, 0);

  return bars;
}

export function ThermalReceipt({
  order,
  totals,
  selectedLineId,
  onSelectLine,
  onRemoveLine,
  onRemoveAddIn,
  onClearAll,
  liveTimestamp,
  isPrinting = false,
  printable = false,
  brand = DEFAULT_BRAND_SETTINGS,
}: ThermalReceiptProps) {
  const showPrintEffect = isPrinting && !printable;
  const orderLocked = isOrderLocked(order);
  const canMutateLines = !printable && !orderLocked;
  const paymentStatus = derivePaymentStatus(order, totals);
  const displayedOrderTime =
    order.status === 'open' && liveTimestamp ? liveTimestamp : order.createdAt;
  const displayedPrintTime =
    order.printedAt ?? (printable || isPrinting ? liveTimestamp : undefined);

  const paymentModeLabel = formatPaymentTypeLabel(order.paymentType);
  const paymentModeCode = getPaymentModeCode(order.paymentType);
  const paymentRefCode = getPaymentReferenceCode(order);

  const barcode = useMemo(() => {
    const bars = buildBarcodeBars(paymentRefCode);
    const last = bars[bars.length - 1];
    const totalWidth = last ? last.x + last.w : 120;
    return { bars, totalWidth };
  }, [paymentRefCode]);

  return (
    <div
      id={printable ? 'printable-receipt' : undefined}
      className={`receipt-paper relative flex flex-col w-full ${
        printable ? 'h-auto overflow-visible' : 'h-full overflow-hidden'
      } bg-white text-[#231914] px-4 py-4 select-none ${
        showPrintEffect ? 'receipt-printing-feed ring-2 ring-[#b5875f]' : ''
      }`}
    >
      {/* Visual Thermal Printhead Scanline & Indicator */}
      {showPrintEffect && (
        <>
          <div
            aria-hidden="true"
            className="receipt-thermal-scanline pointer-events-none absolute inset-x-0 top-0 h-20 z-20 bg-gradient-to-b from-transparent via-[#c7986d]/25 to-[#8a5733]/40 border-b-2 border-[#8a5733]/70"
          />
          <div
            role="status"
            className="pointer-events-none absolute top-2 right-2 z-30 flex items-center gap-1.5 bg-[#4a2b1a]/92 text-[#fdf6ee] px-2.5 py-1 rounded-md text-[11px] font-medium shadow-sm"
          >
            <Printer className="w-3 h-3 shrink-0" />
            <span>Printing...</span>
          </div>
        </>
      )}

      {/* Top Crest & Store Identity */}
      <div className="flex flex-col items-center text-center pt-0.5 pb-2">
        <FreddersEmblem brand={brand} className="w-[74px] h-[74px] mb-1.5" />
        <p className="font-serif italic font-semibold text-[15px] leading-tight text-[#2a1d16]">
          {brand.storeName}
        </p>
        {brand.storeBranch && (
          <p className="font-serif italic text-[13px] leading-tight text-[#433128] mt-0.5">
            {brand.storeBranch}
          </p>
        )}
      </div>

      {/* Order & Register Meta + Clear All Action */}
      <div className="flex items-end justify-between gap-2 pb-1.5">
        <div>
          {canMutateLines && onClearAll && order.items.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title="Clear all items from this receipt"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#d6b7a8] bg-[#fdf6f3] hover:bg-[#f8e4dc] text-[#7f2d1e] text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>Clear All</span>
            </button>
          )}
        </div>

        <div className="flex flex-col items-end font-mono text-[11.5px] leading-snug text-[#2b1f18] pr-1">
          <div className="font-semibold tabular-nums">
            Order Number {order.orderNumber}
          </div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#5c3e2a]">
            {order.status === 'open'
              ? `OPEN · ${paymentStatus}`
              : `${order.status} · ${paymentStatus}`}
          </div>
          <div className="tabular-nums text-[#3f3028]">
            Register # {order.registerNumber}
          </div>
          <div className="text-[10.5px] text-[#3f3028]">
            {order.location}
            {order.employeeId ? ` · Staff ${order.employeeId}` : ''}
          </div>
          {(order.customerName || order.customerPhone) && (
            <div className="text-[10.5px] text-[#4c382c] truncate max-w-[180px]">
              {order.customerName || 'Guest'}
              {order.customerPhone ? ` · ${order.customerPhone}` : ''}
            </div>
          )}
        </div>
      </div>

      {/* Dashed Divider */}
      <div className="border-t border-dashed border-[#4e3d33]/70 my-1" />

      {/* Line Items */}
      <div
        className={`flex-1 py-1 ${
          printable ? 'min-h-[120px]' : 'overflow-y-auto pos-scroll min-h-[160px]'
        }`}
      >
        {order.items.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-10 px-3">
            <p className="font-mono text-xs text-[#8a7566]">
              No items in Order #{order.orderNumber}
            </p>
            <p className="text-[11px] text-[#a28d7e] mt-1">
              Select a category and tap any menu item to begin.
            </p>
          </div>
        ) : (
          <div className="space-y-1 font-mono text-[11.5px] leading-[1.35]">
            {order.items.map((line) => {
              const isSelected = !printable && selectedLineId === line.id;
              const itemTitle = line.size
                ? `${line.name} - ${line.size}`
                : line.name;

              return (
                <div
                  key={line.id}
                  onClick={() => !printable && onSelectLine(line.id)}
                  className={`group rounded px-1 py-0.5 transition-colors ${
                    printable
                      ? ''
                      : isSelected
                      ? 'bg-[#f4e6d6] ring-1 ring-[#c8a381] cursor-pointer'
                      : 'hover:bg-[#faf4ec] cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-[#1f1611] break-words flex-1">
                      {itemTitle}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="tabular-nums font-semibold text-[#1f1611]">
                        {formatCurrency(line.unitPrice)}
                      </span>
                      {canMutateLines && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveLine(line.id);
                          }}
                          title={`Remove ${line.name}`}
                          aria-label={`Remove ${line.name}`}
                          className="opacity-75 xl:opacity-0 xl:group-hover:opacity-100 focus-visible:opacity-100 text-[#94503d] hover:text-[#7c2d1b] p-1 xl:p-0.5 rounded transition-opacity"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Modifiers / Add-Ins */}
                  {line.addIns.length > 0 && (
                    <div className="mt-0.5 space-y-0.5">
                      {line.addIns.map((addIn) => (
                        <div
                          key={addIn.id}
                          className="group/mod flex items-center justify-between gap-2 pl-4 text-[11px] text-[#46362c]"
                        >
                          <span className="truncate">
                            {addIn.modifier} {addIn.name}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="tabular-nums">
                              {formatCurrency(addIn.price)}
                            </span>
                            {canMutateLines && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoveAddIn(line.id, addIn.id);
                                }}
                                title={`Remove ${addIn.modifier} ${addIn.name}`}
                                aria-label={`Remove ${addIn.modifier} ${addIn.name}`}
                                className="opacity-75 xl:opacity-0 xl:group-hover/mod:opacity-100 focus-visible:opacity-100 text-[#9c624d] hover:text-[#7c2d1b] p-1 xl:p-0.5 rounded transition-opacity"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Totals & Payment Mode Section */}
      <div className="mt-auto pt-1">
        <div className="border-t border-dashed border-[#4e3d33]/75 mb-1.5" />

        <div className="font-mono text-[11.5px] space-y-0.5 pl-6 pr-1">
          <div className="flex justify-between font-semibold text-[#1e1510]">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatCurrency(totals.subtotal)}</span>
          </div>
          {totals.discountPercent > 0 && (
            <div className="flex justify-between font-semibold text-[#7b3122]">
              <span>Discount({formatPercent(totals.discountPercent)})</span>
              <span className="tabular-nums">
                {formatCurrency(-totals.discountAmount)}
              </span>
            </div>
          )}
          {(totals.serviceChargeAmount ?? 0) > 0 && (
            <div className="flex justify-between font-semibold text-[#1e1510]">
              <span>
                Service Charge({formatPercent(totals.serviceChargePercent ?? 0)})
              </span>
              <span className="tabular-nums">
                {formatCurrency(totals.serviceChargeAmount ?? 0)}
              </span>
            </div>
          )}
          <div className="flex justify-between font-semibold text-[#1e1510]">
            <span>Tax({formatTaxPercent(totals.taxRatePercent)})</span>
            <span className="tabular-nums">{formatCurrency(totals.tax)}</span>
          </div>
          <div className="flex justify-between font-bold text-[#140e0b] text-[12px]">
            <span>Total</span>
            <span className="tabular-nums">{formatCurrency(totals.total)}</span>
          </div>
        </div>

        <div className="border-t border-[#3b2c23]/70 my-1.5" />

        {/* Payment Mode & Code Details */}
        <div className="font-mono text-[11.5px] space-y-0.5 pl-4 pr-1">
          <div className="flex justify-between items-center font-bold text-[#1e1510]">
            <span>Payment Mode</span>
            <span className="tabular-nums">
              {paymentModeLabel}{' '}
              <span className="font-bold tracking-wider">[{paymentModeCode}]</span>
            </span>
          </div>
          <div className="flex justify-between items-center text-[10.5px] text-[#3f3028]">
            <span>Pay Code</span>
            <span className="font-semibold tracking-wider tabular-nums text-[#1e1510]">
              {paymentRefCode}
            </span>
          </div>
          <div className="flex justify-between font-semibold text-[#1e1510] pt-0.5">
            <span>Total Paid</span>
            <span className="tabular-nums">{formatCurrency(totals.paid)}</span>
          </div>
          <div className="flex justify-between font-bold text-[#1e1510]">
            <span>Change</span>
            <span
              className={`tabular-nums ${
                totals.change < 0
                  ? 'text-[#6e2d1f]'
                  : totals.change > 0
                  ? 'text-[#285e36]'
                  : 'text-[#1e1510]'
              }`}
            >
              {formatCurrency(totals.change)}
            </span>
          </div>
        </div>

        {/* Thermal Payment Code Barcode */}
        {order.items.length > 0 && (
          <div className="mt-3 pt-2 border-t border-dashed border-[#4e3d33]/55 flex flex-col items-center">
            <svg
              viewBox={`0 0 ${barcode.totalWidth} 24`}
              className="w-[176px] h-[24px] text-[#1e1510]"
              aria-label={`Payment receipt code ${paymentRefCode}`}
              role="img"
              preserveAspectRatio="none"
            >
              {barcode.bars.map((bar, idx) => (
                <rect
                  key={idx}
                  x={bar.x}
                  y={0}
                  width={bar.w}
                  height={24}
                  fill="currentColor"
                />
              ))}
            </svg>
            <p className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#2b1f18] tabular-nums mt-0.5">
              *{paymentRefCode}*
            </p>
          </div>
        )}

        {/* Receipt Footer */}
        <div className="text-center mt-2.5 pb-1">
          <p className="font-serif italic font-bold text-[12px] text-[#221712]">
            Thank You For Your Business
          </p>
          <p className="font-mono text-[10.5px] text-[#4d3d34] tabular-nums mt-0.5">
            {displayedOrderTime}
          </p>
          {displayedPrintTime && (
            <p className="font-mono text-[10px] text-[#6d594d] tabular-nums mt-0.5">
              Printed: {displayedPrintTime}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
