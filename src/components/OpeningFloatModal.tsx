import React, { useEffect, useRef, useState } from 'react';
import { Banknote, CheckCircle2, Clock, User, X } from 'lucide-react';
import {
  formatCurrency,
  formatTimestampWithSeconds,
  getActiveCurrencyConfig,
  getActiveCurrencySymbol,
  roundCurrency,
} from '../data/menuData';
import { clampPrecision } from '../domain/finance';

interface OpeningFloatModalProps {
  employeeId: string;
  roleLabel?: string;
  registerNumber: string;
  branchId?: string;
  onConfirm: (openingFloat: number) => void;
  onCancel: () => void;
}

const PRESET_FLOATS = [100, 200, 500, 1000, 2000, 5000];

export function OpeningFloatModal({
  employeeId,
  roleLabel = 'Cashier',
  registerNumber,
  branchId = 'south-east-store',
  onConfirm,
  onCancel,
}: OpeningFloatModalProps) {
  const [floatInput, setFloatInput] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [nowText, setNowText] = useState<string>(() =>
    formatTimestampWithSeconds()
  );
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const timer = window.setInterval(() => {
      setNowText(formatTimestampWithSeconds());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const currencyConfig = getActiveCurrencyConfig();
  const currencySymbol = getActiveCurrencySymbol();
  const activeDecimals = clampPrecision(currencyConfig.decimals);
  const parsedValue = Number.parseFloat(floatInput);
  const isValidAmount = Number.isFinite(parsedValue) && parsedValue > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAmount) {
      setError(
        `Normal staff must enter an opening till float greater than ${formatCurrency(0)} before starting a shift.`
      );
      inputRef.current?.focus();
      return;
    }
    onConfirm(roundCurrency(parsedValue));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#23140b]/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="opening-float-modal-title"
      onClick={onCancel}
    >
      <div
        className="bg-[#f6efe6] border border-[#b5977a] rounded-xl shadow-2xl w-full max-w-[460px] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#d5bfa7] bg-[#efe3d4]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Banknote
              className="w-5 h-5 text-[#5c3620] shrink-0"
              strokeWidth={2.2}
            />
            <div className="min-w-0">
              <h2
                id="opening-float-modal-title"
                className="text-[16.5px] font-bold text-[#3c2314] leading-tight"
              >
                Opening Cash Float Required
              </h2>
              <p className="text-[12px] text-[#6d4c35] mt-0.5 truncate">
                Staff check-in · Branch {branchId} · Register #{registerNumber}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel staff check-in"
            className="p-1.5 rounded-lg text-[#5c3a25] hover:bg-[#e2ceb7] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Staff & Time Summary Strip */}
          <div className="grid grid-cols-2 border border-[#cbb49c] rounded-lg bg-[#fbf7f1] divide-x divide-[#dac5ae]">
            <div className="px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[#75553e] flex items-center gap-1">
                <User className="w-3 h-3" />
                <span>Staff User ID</span>
              </div>
              <div className="mt-0.5 font-mono text-[15px] font-bold text-[#2b180e]">
                {employeeId}
              </div>
              <div className="text-[11px] font-semibold text-[#6b4228]">
                Role: {roleLabel}
              </div>
            </div>

            <div className="px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[#75553e] flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>Check-In Time</span>
              </div>
              <div className="mt-0.5 font-mono text-[12.5px] font-bold tabular-nums text-[#2b180e]">
                {nowText}
              </div>
              <div className="text-[11px] text-[#75553e]">
                Auto-syncs to EOD report
              </div>
            </div>
          </div>

          {/* Opening Float Input */}
          <div className="space-y-2">
            <label
              htmlFor="staff-opening-float-input"
              className="block text-[12.5px] font-bold text-[#3f2516]"
            >
              Enter Opening Till Float Amount ({currencySymbol})
            </label>
            <div className="flex items-center rounded-lg border-2 border-[#a8825f] bg-white px-3.5 py-2.5 focus-within:border-[#5c3620] transition-colors">
              <span className="font-mono text-[20px] font-bold text-[#6d4c35] mr-1.5">
                {currencySymbol}
              </span>
              <input
                ref={inputRef}
                id="staff-opening-float-input"
                type="text"
                inputMode="decimal"
                value={floatInput}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^0-9.]/g, '');
                  if (activeDecimals === 0 && cleaned.includes('.')) return;
                  if ((cleaned.match(/\./g) || []).length > 1) return;
                  const parts = cleaned.split('.');
                  if (parts[1] && parts[1].length > activeDecimals) return;
                  setFloatInput(cleaned);
                  setError(null);
                }}
                placeholder="0.00"
                className="w-full font-mono text-[22px] font-bold tabular-nums text-[#2b180e] bg-transparent focus:outline-none placeholder:text-[#c7b39e]"
              />
            </div>

            {/* Quick-Tap Preset Float Buttons */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 pt-1">
              {PRESET_FLOATS.map((amount) => {
                const isSelected =
                  isValidAmount && roundCurrency(parsedValue) === amount;
                return (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => {
                      setFloatInput(amount.toFixed(activeDecimals));
                      setError(null);
                    }}
                    className={`h-9 rounded-md font-mono text-[12px] font-bold tabular-nums cursor-pointer ${
                      isSelected
                        ? 'pos-tile-active text-[#2b180e]'
                        : 'pos-tile text-[#4a2b1a]'
                    }`}
                  >
                    {currencySymbol}
                    {amount}
                  </button>
                );
              })}
            </div>

            {error && (
              <p
                role="alert"
                className="text-[12px] font-medium text-[#8a241b] bg-[#fceae6] border border-[#d8a298] rounded-md px-3 py-2"
              >
                {error}
              </p>
            )}
          </div>

          <p className="text-[11.5px] text-[#6d4c35] bg-[#f1e5d6] border border-[#dac3aa] rounded-lg px-3 py-2">
            This opening cash float will be saved to your active shift and
            automatically loaded into <strong>EOD Check-Out</strong> to
            calculate exact Extra / Short cash variance.
          </p>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="pos-tile h-10 px-4 rounded-lg text-[12.5px] font-semibold text-[#442818] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isValidAmount}
              className={`h-10 px-4 rounded-lg text-[12.5px] font-bold flex items-center gap-1.5 transition-colors ${
                isValidAmount
                  ? 'bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] cursor-pointer'
                  : 'bg-[#cdb8a3] text-[#7a6351] cursor-not-allowed'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isValidAmount
                  ? `Confirm ${formatCurrency(parsedValue)} & Check In`
                  : 'Enter Float to Check In'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
