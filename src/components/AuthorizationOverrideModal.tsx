import React, { useEffect, useRef, useState } from 'react';
import { KeyRound, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { EmployeeRecord, Permission, RbacRole, authorizeSupervisorOverride, formatRoleLabel } from '../domain/auth';

interface AuthorizationOverrideModalProps {
  actionLabel: string;
  requiredPermission: Permission;
  discountPercent?: number;
  actorLabel: string;
  branchId: string;
  employees: EmployeeRecord[];
  onApproved: (authorizer: {
    employeeId: string;
    displayName: string;
    role: RbacRole;
  }) => void;
  onDeniedAttempt?: (details: string) => void;
  onCancel: () => void;
}

export function AuthorizationOverrideModal({
  actionLabel,
  requiredPermission,
  discountPercent,
  actorLabel,
  branchId,
  employees,
  onApproved,
  onDeniedAttempt,
  onCancel,
}: AuthorizationOverrideModalProps) {
  const [employeeId, setEmployeeId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const idRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    idRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = authorizeSupervisorOverride({
      employeeId,
      pin,
      branchId,
      employees,
      permission: requiredPermission,
      discountPercent,
    });

    if (!res.ok || !res.authorizer) {
      const msg = res.message ?? 'Authorization denied.';
      setError(msg);
      onDeniedAttempt?.(
        `Override rejected for "${actionLabel}" (${requiredPermission}) using ID "${employeeId.trim().toUpperCase() || 'EMPTY'}": ${msg}`
      );
      return;
    }

    onApproved(res.authorizer);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#23140b]/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-override-title"
      onClick={onCancel}
    >
      <div
        className="bg-[#f6efe6] border border-[#b5977a] rounded-xl shadow-2xl w-full max-w-[440px] overflow-hidden text-[#3d2415]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#d5bfa7] bg-[#efe3d4]">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlert className="w-5 h-5 text-[#7a2518] shrink-0" />
            <div className="min-w-0">
              <h2
                id="auth-override-title"
                className="text-[16px] font-bold text-[#3c2314] leading-tight"
              >
                Supervisor / Manager Authorization
              </h2>
              <p className="text-[11.5px] text-[#6d4c35] truncate">
                Required permission: <span className="font-mono">{requiredPermission}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel authorization"
            className="p-1.5 rounded-lg text-[#5c3a25] hover:bg-[#e2ceb7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <div className="rounded-lg border border-[#d6c2ac] bg-[#fbf7f1] px-3.5 py-2.5 text-[12px] space-y-1">
            <div>
              <span className="font-semibold text-[#6d4c35]">Requested Action: </span>
              <strong className="text-[#2b180e]">{actionLabel}</strong>
            </div>
            <div className="text-[11px] text-[#75553e]">
              Operator: <span className="font-mono">{actorLabel}</span> (session role remains unchanged; single-action override is audited)
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="override-emp-id"
                className="block text-[11.5px] font-semibold text-[#5a3b26] mb-1"
              >
                Authorizing ID
              </label>
              <input
                ref={idRef}
                id="override-emp-id"
                type="text"
                value={employeeId}
                onChange={(e) => {
                  setEmployeeId(e.target.value.slice(0, 16));
                  setError(null);
                }}
                placeholder="SUP-01 / MGR-01"
                className="w-full h-9.5 px-2.5 rounded-lg border border-[#bca38a] bg-white font-mono text-[13px] uppercase text-[#2b180e] focus:outline-none focus:border-[#6f4427]"
              />
            </div>

            <div>
              <label
                htmlFor="override-pin"
                className="block text-[11.5px] font-semibold text-[#5a3b26] mb-1"
              >
                Authorizing PIN
              </label>
              <div className="relative flex items-center">
                <KeyRound className="w-3.5 h-3.5 text-[#7a583f] absolute left-2.5 pointer-events-none" />
                <input
                  id="override-pin"
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.slice(0, 12));
                    setError(null);
                  }}
                  placeholder="PIN"
                  className="w-full h-9.5 pl-8 pr-2.5 rounded-lg border border-[#bca38a] bg-white font-mono text-[13px] text-[#2b180e] focus:outline-none focus:border-[#6f4427]"
                />
              </div>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="text-[12px] font-medium text-[#8a241b] bg-[#fceae6] border border-[#d8a298] rounded-md px-3 py-2"
            >
              {error}
            </p>
          )}

          <div className="text-[11px] text-[#7a5b44]">
            Authorized roles:{' '}
            {['senior_cashier', 'supervisor', 'manager', 'super_admin']
              .filter((r) =>
                requiredPermission === 'order:void' || requiredPermission === 'order:discount'
                  ? true
                  : r !== 'senior_cashier'
              )
              .map((r) => formatRoleLabel(r))
              .join(' · ')}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="pos-tile h-9.5 px-4 rounded-lg text-[12.5px] font-semibold text-[#442818] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9.5 px-4 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12.5px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Authorize Action</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
