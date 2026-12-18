import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Coins,
  PauseCircle,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_ACTIVE_CURRENCY,
  formatCurrencyWithConfig,
  getActiveCurrencySymbol,
} from '../data/menuData';
import { CurrencyConfig, CurrencySymbolPosition } from '../types/pos';

export interface CurrencyDraft {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  symbolPosition: CurrencySymbolPosition;
  isActive: boolean;
}

interface CurrencySettingsModalProps {
  currencies: CurrencyConfig[];
  activeCurrencyId: string;
  onSelectActiveCurrency: (id: string) => void;
  onAddCurrency: (draft: CurrencyDraft) => void;
  onUpdateCurrency: (id: string, draft: CurrencyDraft) => void;
  onToggleCurrencyActive: (id: string) => void;
  onDeleteCurrency: (id: string) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

const EMPTY_DRAFT: CurrencyDraft = {
  code: '',
  name: '',
  symbol: '',
  decimals: 2,
  symbolPosition: 'before',
  isActive: true,
};

export function CurrencySettingsModal({
  currencies,
  activeCurrencyId,
  onSelectActiveCurrency,
  onAddCurrency,
  onUpdateCurrency,
  onToggleCurrencyActive,
  onDeleteCurrency,
  onResetDefaults,
  onClose,
}: CurrencySettingsModalProps) {
  const [draft, setDraft] = useState<CurrencyDraft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const activeCurrencies = useMemo(
    () => currencies.filter((c) => c.isActive),
    [currencies]
  );

  const inactiveCount = currencies.length - activeCurrencies.length;

  const filteredCurrencies = useMemo(() => {
    if (statusFilter === 'active') return currencies.filter((c) => c.isActive);
    if (statusFilter === 'inactive') return currencies.filter((c) => !c.isActive);
    return currencies;
  }, [currencies, statusFilter]);

  const currentCurrency = useMemo(
    () =>
      currencies.find((c) => c.id === activeCurrencyId) ??
      activeCurrencies[0] ??
      currencies[0],
    [currencies, activeCurrencyId, activeCurrencies]
  );

  const startEdit = (currency: CurrencyConfig) => {
    setEditingId(currency.id);
    setDraft({
      code: currency.code,
      name: currency.name,
      symbol: currency.symbol,
      decimals: currency.decimals,
      symbolPosition: currency.symbolPosition,
      isActive: currency.isActive,
    });
    setFormError(null);
    setConfirmDeleteId(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    window.setTimeout(() => nameInputRef.current?.focus(), 60);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = draft.name.trim();
    const cleanedCode = draft.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const cleanedSymbol = draft.symbol.trim();

    if (!cleanedName) {
      setFormError('Enter a currency name (e.g., Singapore Dollar).');
      return;
    }
    if (cleanedCode.length < 2 || cleanedCode.length > 6) {
      setFormError('Enter a 2–6 character currency code (e.g., SGD, USD, MYR).');
      return;
    }
    if (!cleanedSymbol || cleanedSymbol.length > 6) {
      setFormError('Enter a currency symbol (1–6 characters, e.g., S$, $, RM, ₹).');
      return;
    }

    const duplicate = currencies.find(
      (c) => c.code.toUpperCase() === cleanedCode && c.id !== editingId
    );
    if (duplicate) {
      setFormError(`Currency code "${cleanedCode}" already exists.`);
      return;
    }

    // Prevent saving the sole active currency as inactive
    if (
      editingId &&
      !draft.isActive &&
      activeCurrencies.length === 1 &&
      activeCurrencies[0].id === editingId
    ) {
      setFormError(
        'At least one currency must remain Active. Activate another currency first.'
      );
      return;
    }

    const payload: CurrencyDraft = {
      name: cleanedName,
      code: cleanedCode,
      symbol: cleanedSymbol,
      decimals: draft.decimals,
      symbolPosition: draft.symbolPosition,
      isActive: draft.isActive,
    };

    if (editingId) {
      onUpdateCurrency(editingId, payload);
      setEditingId(null);
      setDraft(EMPTY_DRAFT);
      setFormError(null);
    } else {
      onAddCurrency(payload);
      setDraft(EMPTY_DRAFT);
      setFormError(null);
    }
  };

  const fallbackSymbol = getActiveCurrencySymbol();
  const previewSample = formatCurrencyWithConfig(1245.5, {
    symbol: draft.symbol.trim() || fallbackSymbol,
    decimals: draft.decimals,
    symbolPosition: draft.symbolPosition,
  });

  const previewNegative = formatCurrencyWithConfig(-29.3, {
    symbol: draft.symbol.trim() || fallbackSymbol,
    decimals: draft.decimals,
    symbolPosition: draft.symbolPosition,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#23140b]/55 backdrop-blur-[2px] p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="currency-manager-title"
      onClick={onClose}
    >
      <div
        className="bg-[#f7f1e8] border border-[#b5977a] rounded-xl shadow-2xl w-full max-w-[880px] max-h-[92vh] flex flex-col overflow-hidden text-[#3d2415]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#d5bfa7] bg-[#efe3d4]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Coins
              className="w-5 h-5 text-[#5c3620] shrink-0"
              strokeWidth={2.2}
            />
            <div className="min-w-0">
              <h2
                id="currency-manager-title"
                className="text-[16px] sm:text-[17px] font-bold text-[#3c2314] leading-tight"
              >
                Currency Manager &amp; Switcher
              </h2>
              <p className="text-[11.5px] sm:text-[12px] text-[#6d4c35] mt-0.5 truncate">
                Add, edit, activate/deactivate, or delete POS currencies ·
                Current:{' '}
                <strong className="font-mono text-[#3c2314]">
                  {currentCurrency
                    ? `${currentCurrency.symbol} ${currentCurrency.code}`
                    : `${DEFAULT_ACTIVE_CURRENCY.symbol} ${DEFAULT_ACTIVE_CURRENCY.code}`}
                </strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close currency manager"
            className="p-1.5 rounded-lg text-[#5c3a25] hover:bg-[#e2ceb7] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto pos-scroll space-y-4 flex-1">
          {/* Quick Switch Bar — Active Currencies Only */}
          <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[12.5px] font-bold text-[#442818]">
                Active POS Currency (1-Click Switch)
              </h3>
              <span className="text-[11.5px] text-[#6d4c35]">
                Updates menu, receipt, EOD &amp; Collection Summary immediately
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {activeCurrencies.map((currency) => {
                const isSelected = currency.id === currentCurrency?.id;
                return (
                  <button
                    key={currency.id}
                    type="button"
                    onClick={() => onSelectActiveCurrency(currency.id)}
                    aria-pressed={isSelected}
                    className={`h-10 px-3.5 rounded-lg flex items-center gap-2 text-[12.5px] font-bold cursor-pointer ${
                      isSelected
                        ? 'pos-tile-active text-[#2b180e]'
                        : 'pos-tile text-[#4b2d1c]'
                    }`}
                  >
                    <span className="font-mono text-[14px]">
                      {currency.symbol}
                    </span>
                    <span>{currency.code}</span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-[#3a2113] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Add / Edit Currency Form */}
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] overflow-hidden"
          >
            <div className="px-3.5 py-2.5 bg-[#f1e5d6] border-b border-[#d4bea6] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {editingId ? (
                  <Pencil className="w-4 h-4 text-[#5c3620]" />
                ) : (
                  <Plus className="w-4 h-4 text-[#5c3620]" />
                )}
                <h3 className="text-[12.5px] font-bold text-[#442818]">
                  {editingId
                    ? `Edit Currency (${draft.code || 'Currency'})`
                    : 'Add New Currency'}
                </h3>
              </div>
              <div className="font-mono text-[11.5px] tabular-nums text-[#5b3d28] bg-[#fbf7f1] border border-[#d6c2ac] rounded px-2 py-0.5">
                Preview: <strong>{previewSample}</strong> · {previewNegative}
              </div>
            </div>

            <div className="p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                {/* Currency Name */}
                <div className="lg:col-span-2">
                  <label
                    htmlFor="currency-name-input"
                    className="block text-[11px] font-bold text-[#5a3b26] mb-1"
                  >
                    Currency Name
                  </label>
                  <input
                    ref={nameInputRef}
                    id="currency-name-input"
                    type="text"
                    value={draft.name}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        name: e.target.value.slice(0, 40),
                      }));
                      setFormError(null);
                    }}
                    placeholder="e.g., Singapore Dollar"
                    className="w-full h-9 px-2.5 rounded-lg border border-[#c2a78b] bg-white text-[12.5px] text-[#2b180e] focus:outline-none focus:border-[#6f4427]"
                  />
                </div>

                {/* Code */}
                <div>
                  <label
                    htmlFor="currency-code-input"
                    className="block text-[11px] font-bold text-[#5a3b26] mb-1"
                  >
                    Code
                  </label>
                  <input
                    id="currency-code-input"
                    type="text"
                    value={draft.code}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        code: e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9]/g, '')
                          .slice(0, 6),
                      }));
                      setFormError(null);
                    }}
                    placeholder="SGD"
                    className="w-full h-9 px-2.5 rounded-lg border border-[#c2a78b] bg-white font-mono text-[12.5px] font-bold uppercase text-[#2b180e] focus:outline-none focus:border-[#6f4427]"
                  />
                </div>

                {/* Symbol */}
                <div>
                  <label
                    htmlFor="currency-symbol-input"
                    className="block text-[11px] font-bold text-[#5a3b26] mb-1"
                  >
                    Symbol
                  </label>
                  <input
                    id="currency-symbol-input"
                    type="text"
                    value={draft.symbol}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        symbol: e.target.value.slice(0, 6),
                      }));
                      setFormError(null);
                    }}
                    placeholder="S$"
                    className="w-full h-9 px-2.5 rounded-lg border border-[#c2a78b] bg-white font-mono text-[13px] font-bold text-[#2b180e] focus:outline-none focus:border-[#6f4427]"
                  />
                </div>

                {/* Decimals */}
                <div>
                  <label
                    htmlFor="currency-decimals-select"
                    className="block text-[11px] font-bold text-[#5a3b26] mb-1"
                  >
                    Decimals
                  </label>
                  <select
                    id="currency-decimals-select"
                    value={draft.decimals}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        decimals: Number.parseInt(e.target.value, 10),
                      }))
                    }
                    className="w-full h-9 px-2 rounded-lg border border-[#c2a78b] bg-white text-[12.5px] font-semibold text-[#2b180e] focus:outline-none focus:border-[#6f4427]"
                  >
                    <option value={2}>2 (0.00)</option>
                    <option value={0}>0 (Whole)</option>
                    <option value={3}>3 (0.000)</option>
                  </select>
                </div>

                {/* Symbol Position */}
                <div>
                  <label
                    htmlFor="currency-position-select"
                    className="block text-[11px] font-bold text-[#5a3b26] mb-1"
                  >
                    Placement
                  </label>
                  <select
                    id="currency-position-select"
                    value={draft.symbolPosition}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        symbolPosition: e.target.value as CurrencySymbolPosition,
                      }))
                    }
                    className="w-full h-9 px-2 rounded-lg border border-[#c2a78b] bg-white text-[12.5px] font-semibold text-[#2b180e] focus:outline-none focus:border-[#6f4427]"
                  >
                    <option value="before">Before (S$10)</option>
                    <option value="after">After (10 €)</option>
                  </select>
                </div>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="text-[12px] font-semibold text-[#8a241b] bg-[#fceae6] border border-[#d8a298] rounded-md px-3 py-1.5"
                >
                  {formError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                {/* Active / Inactive Toggle for Form */}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, isActive: !prev.isActive }))
                  }
                  aria-pressed={draft.isActive}
                  className={`h-8 px-3 rounded-lg border text-[12px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    draft.isActive
                      ? 'bg-[#e7f3e6] border-[#9ec59a] text-[#1e522a]'
                      : 'bg-[#f1e9e1] border-[#c8b8a7] text-[#6d5747]'
                  }`}
                >
                  {draft.isActive ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Status: Active</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-3.5 h-3.5" />
                      <span>Status: Deactivated</span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-2">
                  {editingId && (
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="pos-tile h-9 px-3.5 rounded-lg text-[12px] font-semibold text-[#472918] cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12.5px] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {editingId ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Save Changes</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>Add Currency</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Currency List Table with Active/Deactive, Edit, Delete */}
          <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[#f1e5d6] border-b border-[#d4bea6] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[12.5px] font-bold text-[#442818]">
                Configured Currencies ({currencies.length})
              </h3>
              <div className="inline-flex items-center p-0.5 rounded-lg bg-[#e2d1bd] border border-[#c5ab8e]">
                {(
                  [
                    { id: 'all', label: `All (${currencies.length})` },
                    { id: 'active', label: `Active (${activeCurrencies.length})` },
                    { id: 'inactive', label: `Inactive (${inactiveCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                      statusFilter === tab.id
                        ? 'bg-[#fbf7f1] text-[#3a2113] shadow-xs'
                        : 'text-[#61422c] hover:text-[#3a2113]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredCurrencies.length === 0 ? (
              <div className="p-6 text-center text-[12.5px] text-[#7c5d46]">
                No currencies match this filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[12px] border-collapse">
                  <thead>
                    <tr className="bg-[#f5ece0] border-b border-[#dcc7b0] text-[#5c3e2a]">
                      <th className="py-2 px-3 text-left font-bold">Currency</th>
                      <th className="py-2 px-2.5 text-left font-bold">Format</th>
                      <th className="py-2 px-2.5 text-left font-bold">Status</th>
                      <th className="py-2 px-3 text-right font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e8d9c7]">
                    {filteredCurrencies.map((currency) => {
                      const isCurrent = currency.id === currentCurrency?.id;
                      const isOnlyActive =
                        currency.isActive && activeCurrencies.length <= 1;
                      const isConfirmingDelete = confirmDeleteId === currency.id;

                      return (
                        <tr
                          key={currency.id}
                          className={`${
                            isCurrent
                              ? 'bg-[#f4e6d4]'
                              : !currency.isActive
                              ? 'bg-[#f6f1ea] opacity-80'
                              : 'hover:bg-[#f5eadc]'
                          } transition-colors`}
                        >
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              <span className="w-9 h-8 rounded-md bg-[#ead9c5] border border-[#c9ae91] font-mono font-bold text-[13px] text-[#3b2214] flex items-center justify-center shrink-0">
                                {currency.symbol}
                              </span>
                              <div>
                                <div className="font-bold text-[#2b180e] flex items-center gap-1.5 flex-wrap">
                                  <span>{currency.name}</span>
                                  <span className="font-mono text-[11px] font-semibold text-[#6b462c] bg-[#efe1cf] px-1.5 py-0.2 rounded">
                                    {currency.code}
                                  </span>
                                  {isCurrent && (
                                    <span className="text-[10px] font-bold uppercase tracking-wide bg-[#4a2b1a] text-[#fdf6ee] px-1.5 py-0.5 rounded">
                                      In Use
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-2.5 font-mono tabular-nums text-[#3d2415] whitespace-nowrap">
                            {formatCurrencyWithConfig(25.5, currency)}
                          </td>

                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            {currency.isActive ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1e522a] bg-[#e6f3e6] border border-[#b6d7b4] px-2 py-0.5 rounded">
                                <CheckCircle2 className="w-3 h-3 shrink-0" />
                                <span>Active</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6e5645] bg-[#ece3d9] border border-[#cbb9a7] px-2 py-0.5 rounded">
                                <PauseCircle className="w-3 h-3 shrink-0" />
                                <span>Inactive</span>
                              </span>
                            )}
                          </td>

                          <td className="py-2.5 px-3">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              {/* Select as POS Active Currency */}
                              {!isCurrent && currency.isActive && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSelectActiveCurrency(currency.id)
                                  }
                                  className="h-7 px-2.5 rounded-md bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  Use
                                </button>
                              )}

                              {/* Activate / Deactivate */}
                              <button
                                type="button"
                                disabled={isOnlyActive}
                                title={
                                  isOnlyActive
                                    ? 'At least one currency must stay active'
                                    : currency.isActive
                                    ? `Deactivate ${currency.code}`
                                    : `Activate ${currency.code}`
                                }
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  onToggleCurrencyActive(currency.id);
                                }}
                                className={`h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap ${
                                  isOnlyActive
                                    ? 'border-[#d8c7b6] text-[#a58e7a] bg-[#f4ece2] cursor-not-allowed'
                                    : currency.isActive
                                    ? 'border-[#cfa897] bg-[#fdf3ee] hover:bg-[#f9e4d9] text-[#7c351e] cursor-pointer'
                                    : 'border-[#9ec59a] bg-[#ebf4ea] hover:bg-[#dcecd9] text-[#1e522a] cursor-pointer'
                                }`}
                              >
                                <Power className="w-3 h-3 shrink-0" />
                                <span>
                                  {currency.isActive ? 'Deactivate' : 'Activate'}
                                </span>
                              </button>

                              {/* Edit */}
                              <button
                                type="button"
                                onClick={() => startEdit(currency)}
                                className="pos-tile h-7 px-2 rounded-md text-[11px] font-bold text-[#442818] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Pencil className="w-3 h-3 shrink-0" />
                                <span>Edit</span>
                              </button>

                              {/* Delete (Two-step inline confirm) */}
                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (editingId === currency.id) {
                                        cancelEdit();
                                      }
                                      onDeleteCurrency(currency.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="h-7 px-2 rounded-md bg-[#8c2519] hover:bg-[#711d13] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="h-7 px-2 rounded-md border border-[#cbb49c] bg-white text-[11px] font-semibold text-[#5c3a25] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isOnlyActive}
                                  title={
                                    isOnlyActive
                                      ? 'Cannot delete the last remaining active currency'
                                      : `Delete ${currency.code}`
                                  }
                                  onClick={() =>
                                    setConfirmDeleteId(currency.id)
                                  }
                                  className={`h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap ${
                                    isOnlyActive
                                      ? 'border-[#d8c7b6] text-[#a58e7a] bg-[#f4ece2] cursor-not-allowed'
                                      : 'border-[#d8a298] bg-[#fceae6] hover:bg-[#f7d8d1] text-[#8a241b] cursor-pointer'
                                  }`}
                                >
                                  <Trash2 className="w-3 h-3 shrink-0" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#d5bfa7] bg-[#efe3d4] flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div>
            {confirmReset ? (
              <div className="inline-flex items-center gap-2">
                <span className="font-semibold text-[#7c351e]">
                  Restore default currencies?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onResetDefaults();
                    cancelEdit();
                    setConfirmReset(false);
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#8c2519] text-white font-bold text-[11.5px] cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="pos-tile px-2.5 py-1 rounded-md font-semibold text-[11.5px] text-[#442818] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="text-[12px] font-semibold text-[#6d4c35] hover:text-[#3d2415] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Default Currencies</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12.5px] font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
