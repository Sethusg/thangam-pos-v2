import React, { useEffect, useRef, useState } from 'react';
import {
  Banknote,
  ClipboardCheck,
  Clock,
  LogIn,
  LogOut,
  ShieldCheck,
  User,
} from 'lucide-react';
import { formatCurrency } from '../data/menuData';
import { ActiveShift, CompletedShift, StaffRole } from '../types/pos';

const LAST_EMPLOYEE_ID_KEY = 'fredders_coffee_pos_last_employee_id_v1';
const LAST_ROLE_KEY = 'thangam_coffee_pos_last_role_v1';

const DEFAULT_ID_BY_ROLE: Record<StaffRole, string> = {
  staff: 'EMP-104',
  manager: 'MGR-01',
  admin: 'ADM-01',
};

export function formatStaffRole(role?: StaffRole): string {
  if (role === 'admin') return 'Super Admin';
  if (role === 'manager') return 'Manager';
  return 'Staff';
}

interface EmployeeShiftControlProps {
  activeShift: ActiveShift | null;
  shiftLog: CompletedShift[];
  eodCount: number;
  onRequestClockIn: (employeeId: string, role: StaffRole) => void;
  onCheckoutToEod: () => void;
  onOpenEod: () => void;
  onNotify: (message: string) => void;
}

function loadLastRole(): StaffRole {
  try {
    const raw = localStorage.getItem(LAST_ROLE_KEY);
    if (raw === 'staff' || raw === 'manager' || raw === 'admin') {
      return raw;
    }
  } catch {
    // Fallback
  }
  return 'staff';
}

function loadLastEmployeeId(role: StaffRole): string {
  try {
    return localStorage.getItem(LAST_EMPLOYEE_ID_KEY) || DEFAULT_ID_BY_ROLE[role];
  } catch {
    return DEFAULT_ID_BY_ROLE[role];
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
  const [selectedRole, setSelectedRole] = useState<StaffRole>(() =>
    loadLastRole()
  );
  const [employeeIdInput, setEmployeeIdInput] = useState<string>(() =>
    loadLastEmployeeId(loadLastRole())
  );
  const [now, setNow] = useState<number>(() => Date.now());
  const [showLogPopover, setShowLogPopover] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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

  const handleRoleChange = (nextRole: StaffRole) => {
    const trimmed = employeeIdInput.trim().toUpperCase();
    const isDefaultId =
      trimmed === '' ||
      Object.values(DEFAULT_ID_BY_ROLE).includes(trimmed);

    setSelectedRole(nextRole);
    if (isDefaultId) {
      setEmployeeIdInput(DEFAULT_ID_BY_ROLE[nextRole]);
    }
    try {
      localStorage.setItem(LAST_ROLE_KEY, nextRole);
    } catch {
      // Ignore storage errors
    }
  };

  const handleClockInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedId = employeeIdInput.trim().toUpperCase();
    if (!trimmedId) {
      onNotify('Enter a User ID to check in.');
      inputRef.current?.focus();
      return;
    }

    try {
      localStorage.setItem(LAST_EMPLOYEE_ID_KEY, trimmedId);
      localStorage.setItem(LAST_ROLE_KEY, selectedRole);
    } catch {
      // Ignore storage errors
    }

    setEmployeeIdInput(trimmedId);
    onRequestClockIn(trimmedId, selectedRole);
  };

  const handleCheckoutClick = () => {
    setShowLogPopover(false);
    onCheckoutToEod();
  };

  const elapsedMs = activeShift ? Math.max(0, now - activeShift.clockInAt) : 0;
  const isPrivilegedSelected =
    selectedRole === 'admin' || selectedRole === 'manager';

  return (
    <div ref={containerRef} className="relative flex items-center shrink-0">
      {activeShift ? (
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowLogPopover((prev) => !prev)}
            title="View active shift details, role, opening float, and recent shifts"
            className="pos-panel h-9 px-2.5 rounded-lg flex items-center gap-1.5 text-[12px] text-[#3d2415] hover:bg-[#efe3d4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {activeShift.role === 'staff' ? (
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
            title="Run End-of-Day check-out for logged-in user"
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
          {/* Role Selector: Staff (float required) | Manager | Admin (no float required) */}
          <div className="h-9 px-2 rounded-lg border border-[#bca38a] bg-[#f4eadc] flex items-center gap-1 focus-within:border-[#7c4d2f] transition-colors">
            {isPrivilegedSelected ? (
              <ShieldCheck className="w-3.5 h-3.5 text-[#2d5a3b] shrink-0" />
            ) : (
              <User className="w-3.5 h-3.5 text-[#7a583f] shrink-0" />
            )}
            <select
              aria-label="User role"
              value={selectedRole}
              onChange={(e) => handleRoleChange(e.target.value as StaffRole)}
              className="text-[12px] font-bold text-[#3d2415] bg-transparent focus:outline-none cursor-pointer pr-0.5"
            >
              <option value="staff">Staff</option>
              <option value="manager">Manager</option>
              <option value="admin">Super Admin</option>
            </select>
          </div>

          <div className="h-9 px-2 rounded-lg border border-[#bca38a] bg-[#fbf7f1] flex items-center focus-within:border-[#7c4d2f] focus-within:bg-white transition-colors">
            <input
              ref={inputRef}
              type="text"
              value={employeeIdInput}
              onChange={(e) => setEmployeeIdInput(e.target.value.slice(0, 14))}
              placeholder={DEFAULT_ID_BY_ROLE[selectedRole]}
              aria-label="User ID"
              className="w-[74px] text-[12px] font-mono font-medium uppercase text-[#2b180e] placeholder:normal-case placeholder:text-[#9c826c] bg-transparent focus:outline-none"
            />
          </div>

          <button
            type="submit"
            title={
              selectedRole === 'staff'
                ? 'Normal staff check-in (opening float required)'
                : `${formatStaffRole(selectedRole)} login (no opening float needed)`
            }
            className="pos-tile h-9 px-2.5 rounded-lg flex items-center gap-1 text-[12px] font-bold text-[#442818] cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogIn
              className="w-3.5 h-3.5 text-[#5c3620] shrink-0"
              strokeWidth={2.3}
            />
            <span>{isPrivilegedSelected ? 'Login' : 'Check In'}</span>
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
