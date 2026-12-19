import React, { useEffect, useRef, useState } from 'react';
import {
  Banknote,
  ClipboardCheck,
  Clock,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  User,
} from 'lucide-react';
import { formatCurrency } from '../data/menuData';
import { formatRoleLabel, normalizeRbacRole } from '../domain/auth';
import { ActiveShift, CompletedShift, StaffRole } from '../types/pos';

const LAST_EMPLOYEE_ID_KEY = 'fredders_coffee_pos_last_employee_id_v1';

export function formatStaffRole(role?: StaffRole): string {
  return formatRoleLabel(role);
}

interface EmployeeShiftControlProps {
  activeShift: ActiveShift | null;
  shiftLog: CompletedShift[];
  eodCount: number;
  onRequestClockIn: (employeeId: string, pin: string) => boolean | void;
  onCheckoutToEod: () => void;
  onOpenEod: () => void;
  onNotify: (message: string) => void;
}

function loadLastEmployeeId(): string {
  try {
    return localStorage.getItem(LAST_EMPLOYEE_ID_KEY) || 'EMP-104';
  } catch {
    return 'EMP-104';
  }
}

export function formatShiftDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((unit) => String(unit).padStart(2, '0'))
    .join(':');
}

function formatClockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function EmployeeShiftControl({
  activeShift,
  shiftLog,
  eodCount,
  onRequestClockIn,
  onCheckoutToEod,
  onOpenEod,
  onNotify,
}: EmployeeShiftControlProps) {
  const [employeeIdInput, setEmployeeIdInput] = useState<string>(() =>
    loadLastEmployeeId()
  );
  const [pinInput, setPinInput] = useState<string>('');
  const [now, setNow] = useState<number>(() => Date.now());
  const [showLogPopover, setShowLogPopover] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pinRef = useRef<HTMLInputElement>(null);

  // Tick every second while clocked in
  useEffect(() => {
    if (!activeShift) return;
    setNow(Date.now());
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeShift]);

  // Close popover on outside click
  useEffect(() => {
    if (!showLogPopover) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setShowLogPopover(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showLogPopover]);

  const handleClockInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedId = employeeIdInput.trim().toUpperCase();
    const trimmedPin = pinInput.trim();
    if (!trimmedId) {
      onNotify('Enter an Employee ID to sign in.');
      inputRef.current?.focus();
      return;
    }
    if (!trimmedPin) {
      onNotify('Enter your PIN to sign in.');
      pinRef.current?.focus();
      return;
    }

    try {
      localStorage.setItem(LAST_EMPLOYEE_ID_KEY, trimmedId);
    } catch {
      // Ignore storage errors
    }

    setEmployeeIdInput(trimmedId);
    const ok = onRequestClockIn(trimmedId, trimmedPin);
    if (ok !== false) {
      setPinInput('');
    }
  };

  const handleCheckoutClick = () => {
    setShowLogPopover(false);
    onCheckoutToEod();
  };

  const elapsedMs = activeShift ? Math.max(0, now - activeShift.clockInAt) : 0;
  const activeRbacRole = activeShift ? normalizeRbacRole(activeShift.role) : null;
  const isCashierTierActive =
    activeRbacRole === 'cashier' || activeRbacRole === 'senior_cashier';

  return (
    <div ref={containerRef} className="relative flex items-center shrink-0">
      {activeShift ? (
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowLogPopover((prev) => !prev)}
            title="View verified shift details, role, opening float, and recent shifts"
            className="pos-panel h-9 px-2.5 rounded-lg flex items-center gap-1.5 text-[12px] text-[#3d2415] hover:bg-[#efe3d4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isCashierTierActive ? (
              <Clock
                className="w-3.5 h-3.5 text-[#6b4228] shrink-0"
                strokeWidth={2.2}
              />
            ) : (
              <ShieldCheck
                className="w-3.5 h-3.5 text-[#2d5a3b] shrink-0"
                strokeWidth={2.3}
              />
            )}
            <span className="font-semibold text-[#442818]">
              {activeShift.employeeId}
            </span>
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#6b442a] bg-[#ead9c4] px-1.5 py-0.5 rounded">
              {formatStaffRole(activeShift.role)}
            </span>
            <span aria-hidden="true" className="text-[#9f7d62] hidden sm:inline">
              ·
            </span>
            <span
              className="font-mono font-bold tabular-nums text-[#2b180e]"
              aria-label="Active shift duration"
            >
              {formatShiftDuration(elapsedMs)}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenEod}
            title="Run End-of-Day check-out for active shift"
            className="pos-tile h-9 px-2.5 rounded-lg flex items-center gap-1.5 text-[12px] font-bold text-[#442818] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ClipboardCheck
              className="w-3.5 h-3.5 text-[#5c3620] shrink-0"
              strokeWidth={2.3}
            />
            <span>EOD</span>
          </button>

          <button
            type="button"
            onClick={handleCheckoutClick}
            title="Check out and open EOD cash denomination form"
            className="pos-tile h-9 px-2.5 rounded-lg flex items-center gap-1 text-[12px] font-bold text-[#6e2a1c] cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" strokeWidth={2.3} />
            <span>Check Out</span>
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleClockInSubmit}
          className="flex items-center gap-1.5 flex-wrap"
        >
          {/* Authenticated Sign-In: Role is resolved server-style from verified Employee ID + PIN */}
          <div className="h-9 px-2 rounded-lg border border-[#bca38a] bg-[#fbf7f1] flex items-center gap-1.5 focus-within:border-[#7c4d2f] focus-within:bg-white transition-colors">
            <User className="w-3.5 h-3.5 text-[#7a583f] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={employeeIdInput}
              onChange={(e) => setEmployeeIdInput(e.target.value.slice(0, 14))}
              placeholder="EMP-104"
              aria-label="Employee ID"
              className="w-[74px] text-[12px] font-mono font-medium uppercase text-[#2b180e] placeholder:normal-case placeholder:text-[#9c826c] bg-transparent focus:outline-none"
            />
          </div>

          <div className="h-9 px-2 rounded-lg border border-[#bca38a] bg-[#fbf7f1] flex items-center gap-1 focus-within:border-[#7c4d2f] focus-within:bg-white transition-colors">
            <KeyRound className="w-3.5 h-3.5 text-[#7a583f] shrink-0" />
            <input
              ref={pinRef}
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.slice(0, 12))}
              placeholder="PIN"
              aria-label="Employee PIN"
              className="w-[54px] text-[12px] font-mono text-[#2b180e] placeholder:text-[#9c826c] bg-transparent focus:outline-none"
            />
          </div>

          <button
            type="submit"
            title="Authenticate with Employee ID and PIN"
            className="pos-tile h-9 px-2.5 rounded-lg flex items-center gap-1 text-[12px] font-bold text-[#442818] cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogIn
              className="w-3.5 h-3.5 text-[#5c3620] shrink-0"
              strokeWidth={2.3}
            />
            <span>Sign In</span>
          </button>

          <button
            type="button"
            onClick={onOpenEod}
            title={
              eodCount > 0
                ? `View EOD check-out log (${eodCount})`
                : 'End-of-Day check-out'
            }
            className="pos-tile h-9 px-2.5 rounded-lg flex items-center gap-1 text-[12px] font-bold text-[#442818] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ClipboardCheck
              className="w-3.5 h-3.5 text-[#5c3620] shrink-0"
              strokeWidth={2.2}
            />
            <span>EOD</span>
          </button>

          {shiftLog.length > 0 && (
            <button
              type="button"
              onClick={() => setShowLogPopover((prev) => !prev)}
              title="View recent shifts"
              aria-label="View recent shifts"
              className="pos-tile h-9 w-9 rounded-lg flex items-center justify-center text-[#5c3620] cursor-pointer shrink-0"
            >
              <Clock className="w-4 h-4" strokeWidth={2.2} />
            </button>
          )}
        </form>
      )}

      {/* Shift Details & Recent Shift Log Popover */}
      {showLogPopover && (
        <div className="absolute left-0 top-full mt-1.5 z-40 w-[310px] max-w-[90vw] rounded-xl border border-[#b5977a] bg-[#fbf7f1] shadow-xl overflow-hidden text-[#3d2415]">
          <div className="px-3.5 py-2.5 bg-[#efe3d4] border-b border-[#d5bfa7] flex items-center justify-between">
            <span className="text-[12.5px] font-bold text-[#442818]">
              Shift &amp; Login Tracker
            </span>
            {activeShift && (
              <span className="text-[11px] font-mono tabular-nums text-[#6d4c35]">
                In {formatClockTime(activeShift.clockInAt)}
              </span>
            )}
          </div>

          {activeShift && (
            <div className="px-3.5 py-2.5 border-b border-[#e5d5c3] bg-[#f7efe4] space-y-1.5 text-[12px]">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-[#3c2314] flex items-center gap-1.5">
                    <span>{activeShift.employeeId}</span>
                    <span className="text-[10px] font-bold uppercase tracking-wide text-[#6b442a] bg-[#ead9c4] px-1.5 py-0.5 rounded">
                      {formatStaffRole(activeShift.role)}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#75553e] font-mono">
                    {activeShift.id} · Reg #{activeShift.registerNumber}
                  </div>
                  <div className="text-[10.5px] text-[#7b5b43]">
                    Branch: {activeShift.branchId}
                  </div>
                </div>
                <div className="font-mono font-bold text-[14px] tabular-nums text-[#2b180e]">
                  {formatShiftDuration(elapsedMs)}
                </div>
              </div>

              <div className="pt-1.5 border-t border-[#e5d5c3] flex items-center justify-between text-[11.5px]">
                <span className="flex items-center gap-1 text-[#6d4c35]">
                  <Banknote className="w-3.5 h-3.5" />
                  <span>Opening Float</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-[#2b180e]">
                  {typeof activeShift.openingFloat === 'number'
                    ? formatCurrency(activeShift.openingFloat)
                    : 'Not required'}
                </span>
              </div>
            </div>
          )}

          <div className="max-h-48 overflow-y-auto pos-scroll">
            {shiftLog.length === 0 ? (
              <p className="px-3.5 py-3 text-[11.5px] text-[#7c5d46]">
                Completed shifts for this register will appear here after
                clocking out or completing EOD.
              </p>
            ) : (
              <div className="divide-y divide-[#ecdfd0]">
                {shiftLog.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-3.5 py-2 flex items-center justify-between gap-2 text-[11.5px]"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-[#3a2214]">
                        {entry.employeeId} ({formatStaffRole(entry.role)})
                        {entry.eodClosed ? ' · EOD Closed' : ' · Closed'}
                      </div>
                      <div className="text-[10px] font-mono text-[#8b6a50]">
                        Reg #{entry.registerNumber || '—'} · {entry.branchId || 'south-east-store'}
                      </div>
                      <div className="text-[10.5px] font-mono tabular-nums text-[#7b5b43]">
                        {formatClockTime(entry.clockInAt)} –{' '}
                        {formatClockTime(entry.clockOutAt)}
                        {typeof entry.openingFloat === 'number'
                          ? ` · Float ${formatCurrency(entry.openingFloat)}`
                          : ''}
                      </div>
                    </div>
                    <div className="font-mono font-semibold tabular-nums text-[#2b180e] shrink-0">
                      {formatShiftDuration(entry.durationMs)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
