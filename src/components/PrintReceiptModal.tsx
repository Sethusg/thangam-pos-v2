import React from 'react';
import {
  ArrowRightCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  FileText,
  Gift,
  Monitor,
  Printer,
  QrCode,
  Smartphone,
  X,
} from 'lucide-react';
import {
  formatCurrency,
  formatPaymentModeWithCode,
  getPaymentModeCode,
  getPaymentReferenceCode,
} from '../data/menuData';
import { BrandSettings, Order, OrderTotals, PaymentType } from '../types/pos';
import { derivePaymentStatus } from '../domain/orders';
import { ThermalReceipt } from './ThermalReceipt';

interface PrintReceiptModalProps {
  order: Order;
  totals: OrderTotals;
  liveTimestamp: string;
  brand?: BrandSettings;
  onChangePaymentType?: (paymentType: PaymentType) => void;
  onClose: () => void;
  onConfirmPrint: () => void;
  onStartNextOrder: () => void;
}

const PRINT_PAYMENT_MODES: {
  id: PaymentType;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'Cash', label: 'Cash', Icon: Banknote },
  { id: 'Card', label: 'Visa/MC', Icon: CreditCard },
  { id: 'Nets', label: 'Nets', Icon: Smartphone },
  { id: 'QR', label: 'QR', Icon: QrCode },
  { id: 'Cheque', label: 'Cheque', Icon: FileText },
  { id: 'Kiosk', label: 'Kiosk', Icon: Monitor },
  { id: 'Gift Card', label: 'Gift', Icon: Gift },
];

export function PrintReceiptModal({
  order,
  totals,
  liveTimestamp,
  brand,
  onChangePaymentType,
  onClose,
  onConfirmPrint,
  onStartNextOrder,
}: PrintReceiptModalProps) {
  const paymentStatus = derivePaymentStatus(order, totals);
  const isPaidInFull = paymentStatus === 'paid';
  const paymentModeWithCode = formatPaymentModeWithCode(order.paymentType);
  const paymentRefCode = getPaymentReferenceCode(order);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#23140b]/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-[#f6efe6] border border-[#b5977a] rounded-xl shadow-2xl w-full max-w-[460px] max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#d5bfa7] bg-[#efe3d4]">
          <div className="min-w-0">
            <h2
              id="print-modal-title"
              className="text-[16px] font-bold text-[#3f2516]"
            >
              Print Order #{order.orderNumber}
            </h2>
            <p className="text-[12px] text-[#6d4c35] mt-0.5 truncate">
              {order.location} · {paymentModeWithCode} ·{' '}
              {order.status === 'refunded'
                ? 'Refunded'
                : order.status === 'voided' || order.status === 'cancelled'
                ? order.status.toUpperCase()
                : isPaidInFull
                ? `Paid (${formatCurrency(totals.change)} change)`
                : `Unpaid / ${paymentStatus} (Due ${formatCurrency(
                    totals.balanceDue ?? Math.max(0, totals.total - totals.paid)
                  )})`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close print preview"
            className="p-1.5 rounded-lg text-[#5c3a25] hover:bg-[#e2ceb7] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Payment Mode & Code Confirmation Bar */}
        {onChangePaymentType && (
          <div className="px-4 py-2.5 bg-[#f4e9dc] border-b border-[#d8c3ac]">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#5e3d28]">
                Payment Mode on Receipt
              </span>
              <span className="font-mono text-[11px] font-bold text-[#3f2516] bg-[#e9d7c3] px-2 py-0.5 rounded border border-[#cbb094] tabular-nums">
                {paymentRefCode}
              </span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1">
              {PRINT_PAYMENT_MODES.map(({ id, label, Icon }) => {
                const isActive = order.paymentType === id;
                const modeCode = getPaymentModeCode(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangePaymentType(id)}
                    aria-pressed={isActive}
                    title={`${label} [${modeCode}]`}
                    className={`rounded-md py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer border ${
                      isActive
                        ? 'bg-[#4a2b1a] text-[#fdf6ee] border-[#3a2113] shadow-xs'
                        : 'bg-[#fcf7f1] text-[#4c2e1c] border-[#d3bda5] hover:bg-[#efe1d1]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                    <span className="text-[9.5px] font-bold leading-none whitespace-nowrap">
                      {label}
                    </span>
                    <span
                      className={`font-mono text-[8.5px] leading-none tracking-wider ${
                        isActive ? 'text-[#ebd4be]' : 'text-[#84624c]'
                      }`}
                    >
                      {modeCode}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="p-5 overflow-y-auto pos-scroll flex-1 flex justify-center bg-[#e8dccd]">
          <div className="w-[300px] shadow-md rounded-xs overflow-hidden self-start">
            <ThermalReceipt
              order={order}
              totals={totals}
              selectedLineId={null}
              onSelectLine={() => {}}
              onRemoveLine={() => {}}
              onRemoveAddIn={() => {}}
              liveTimestamp={liveTimestamp}
              brand={brand}
              printable
            />
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#d5bfa7] bg-[#efe3d4] flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#4d3322] min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#2e6b3d] shrink-0" />
            <span className="font-mono tabular-nums truncate">
              {order.printedAt ?? liveTimestamp}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onConfirmPrint}
              className="px-3.5 py-2 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12.5px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Print Receipt</span>
            </button>
            <button
              type="button"
              onClick={onStartNextOrder}
              className="pos-tile px-3 py-2 rounded-lg text-[12.5px] font-bold text-[#442818] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowRightCircle className="w-4 h-4" />
              <span>Next Order</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
