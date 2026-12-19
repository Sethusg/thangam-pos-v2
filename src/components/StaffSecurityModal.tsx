import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck, UserPlus, Users, X } from 'lucide-react';
import {
  ALL_RBAC_ROLES,
  EmployeeRecord,
  RbacRole,
  SecurityAuditEntry,
  formatRoleLabel,
} from '../domain/auth';

interface StaffSecurityModalProps {
  currentRole: RbacRole;
  currentEmployeeId: string;
  employees: EmployeeRecord[];
  securityAuditLog: SecurityAuditEntry[];
  canManageEmployees: boolean;
  canManageAdmins: boolean;
  canViewAudit: boolean;
  onSaveEmployee: (draft: {
    id: string;
    displayName: string;
    role: RbacRole;
    pin?: string;
    isActive: boolean;
  }) => { ok: boolean; message?: string };
  onClose: () => void;
}

export function StaffSecurityModal({
  currentRole,
  currentEmployeeId,
  employees,
  securityAuditLog,
  canManageEmployees,
  canManageAdmins,
  canViewAudit,
  onSaveEmployee,
  onClose,
}: StaffSecurityModalProps) {
  const [tab, setTab] = useState<'staff' | 'audit'>(
    canManageEmployees ? 'staff' : 'audit'
  );
  const [empId, setEmpId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<RbacRole>('cashier');
  const [pin, setPin] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSelectEdit = (emp: EmployeeRecord) => {
    setEditingId(emp.id);
    setEmpId(emp.id);
    setDisplayName(emp.displayName);
    setRole(emp.role);
    setPin('');
    setIsActive(emp.isActive);
    setFormError(null);
    setFormSuccess(null);
  };

  const resetForm = () => {
    setEditingId(null);
    setEmpId('');
    setDisplayName('');
    setRole('cashier');
    setPin('');
    setIsActive(true);
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    const result = onSaveEmployee({
      id: empId,
      displayName,
      role,
      pin: pin.trim() ? pin.trim() : undefined,
      isActive,
    });
    if (!result.ok) {
      setFormError(result.message ?? 'Operation rejected.');
      return;
    }
    setFormSuccess(
      editingId
        ? `Updated ${empId.trim().toUpperCase()} (${formatRoleLabel(role)})`
        : `Created ${empId.trim().toUpperCase()} (${formatRoleLabel(role)})`
    );
    resetForm();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#23140b]/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="staff-security-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-[#f7f1e8] border border-[#b5977a] rounded-xl shadow-2xl w-full max-w-[880px] max-h-[90vh] flex flex-col overflow-hidden text-[#3d2415]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#d5bfa7] bg-[#efe3d4]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#2d5a3b]" />
            <div>
              <h2
                id="staff-security-modal-title"
                className="text-[16.5px] font-bold text-[#3c2314]"
              >
                Staff Accounts &amp; Security Audit
              </h2>
              <p className="text-[12px] text-[#6d4c35]">
                Signed in as <span className="font-mono font-bold">{currentEmployeeId}</span> (
                {formatRoleLabel(currentRole)})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex p-1 rounded-lg bg-[#e2d1bd] border border-[#c5ab8e]">
              {canManageEmployees && (
                <button
                  type="button"
                  onClick={() => setTab('staff')}
                  className={`px-3 py-1 rounded-md text-[12px] font-bold cursor-pointer ${
                    tab === 'staff'
                      ? 'bg-[#fbf7f1] text-[#3a2113] shadow-xs'
                      : 'text-[#61422c]'
                  }`}
                >
                  Staff &amp; Roles ({employees.length})
                </button>
              )}
              {canViewAudit && (
                <button
                  type="button"
                  onClick={() => setTab('audit')}
                  className={`px-3 py-1 rounded-md text-[12px] font-bold cursor-pointer ${
                    tab === 'audit'
                      ? 'bg-[#fbf7f1] text-[#3a2113] shadow-xs'
                      : 'text-[#61422c]'
                  }`}
                >
                  Security Audit ({securityAuditLog.length})
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close staff security modal"
              className="p-1.5 rounded-lg text-[#5c3a25] hover:bg-[#e2ceb7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto pos-scroll flex-1 space-y-4">
          {tab === 'staff' ? (
            !canManageEmployees ? (
              <div className="py-10 text-center border border-dashed border-[#c5ad96] rounded-lg bg-[#fbf7f1]">
                <Lock className="w-7 h-7 mx-auto mb-2 text-[#7a2518]" />
                <p className="font-bold text-[14px]">Access Denied</p>
                <p className="text-[12px] text-[#6d4c35]">
                  Employee management requires Manager or Super Admin authorization.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.9fr] gap-4 items-start">
                <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-[#f1e5d6] border-b border-[#d4bea6] flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#5c3620]" />
                    <span className="text-[12.5px] font-bold">Authorized Staff Directory</span>
                  </div>
                  <div className="divide-y divide-[#e8d9c8]">
                    {employees.map((emp) => {
                      const isAdminTier =
                        emp.role === 'manager' || emp.role === 'super_admin';
                      const lockedForRole = isAdminTier && !canManageAdmins;
                      return (
                        <div
                          key={emp.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-[#2b180e]">
                                {emp.id}
                              </span>
                              <span className="font-semibold text-[#472a18] truncate">
                                {emp.displayName}
                              </span>
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#ead9c4] text-[#5c3620]">
                                {formatRoleLabel(emp.role)}
                              </span>
                              {!emp.isActive && (
                                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#f8d7da] text-[#842029]">
                                  Inactive
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px] text-[#75553e] mt-0.5">
                              {emp.requiresOpeningFloat
                                ? 'Requires opening cash float'
                                : 'No opening float required'}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={lockedForRole}
                            onClick={() => handleSelectEdit(emp)}
                            title={
                              lockedForRole
                                ? 'Only Super Admin may edit Manager or Super Admin accounts'
                                : `Edit ${emp.id}`
                            }
                            className={`px-2.5 py-1 rounded text-[11px] font-semibold shrink-0 ${
                              lockedForRole
                                ? 'bg-[#e5d8c8] text-[#9b8471] cursor-not-allowed'
                                : 'pos-tile text-[#442818] cursor-pointer'
                            }`}
                          >
                            {lockedForRole ? 'Admin Only' : 'Edit'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <form
                  onSubmit={handleSubmit}
                  className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-bold flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4 text-[#5c3620]" />
                      <span>{editingId ? `Edit ${editingId}` : 'Add Staff Account'}</span>
                    </span>
                    {editingId && (
                      <button
                        type="button"
                        onClick={resetForm}
                        className="text-[11px] underline text-[#6d4c35] cursor-pointer"
                      >
                        New Account
                      </button>
                    )}
                  </div>

                  <div className="space-y-2 text-[12px]">
                    <div>
                      <label htmlFor="staff-id-input" className="block font-semibold mb-0.5">
                        Employee ID
                      </label>
                      <input
                        id="staff-id-input"
                        type="text"
                        value={empId}
                        disabled={Boolean(editingId)}
                        onChange={(e) => setEmpId(e.target.value.slice(0, 16))}
                        placeholder="EMP-112"
                        className="w-full h-8.5 px-2.5 rounded border border-[#bca38a] bg-white font-mono uppercase disabled:bg-[#efe5d8]"
                      />
                    </div>

                    <div>
                      <label htmlFor="staff-name-input" className="block font-semibold mb-0.5">
                        Display Name
                      </label>
                      <input
                        id="staff-name-input"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value.slice(0, 40))}
                        placeholder="Riya Menon"
                        className="w-full h-8.5 px-2.5 rounded border border-[#bca38a] bg-white"
                      />
                    </div>

                    <div>
                      <label htmlFor="staff-role-select" className="block font-semibold mb-0.5">
                        Role
                      </label>
                      <select
                        id="staff-role-select"
                        value={role}
                        onChange={(e) => setRole(e.target.value as RbacRole)}
                        className="w-full h-8.5 px-2.5 rounded border border-[#bca38a] bg-white font-semibold"
                      >
                        {ALL_RBAC_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {formatRoleLabel(r)}
                            {(r === 'manager' || r === 'super_admin') && !canManageAdmins
                              ? ' (Super Admin only)'
                              : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="staff-pin-input" className="block font-semibold mb-0.5">
                        {editingId ? 'New PIN (leave blank to keep current)' : 'PIN (min 4 chars)'}
                      </label>
                      <input
                        id="staff-pin-input"
                        type="password"
                        inputMode="numeric"
                        value={pin}
                        onChange={(e) => setPin(e.target.value.slice(0, 12))}
                        placeholder="••••"
                        className="w-full h-8.5 px-2.5 rounded border border-[#bca38a] bg-white font-mono"
                      />
                    </div>

                    <label className="flex items-center gap-2 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => setIsActive(e.target.checked)}
                      />
                      <span className="font-semibold">Account Active</span>
                    </label>
                  </div>

                  {formError && (
                    <p
                      role="alert"
                      className="text-[11.5px] font-medium text-[#8a241b] bg-[#fceae6] border border-[#d8a298] rounded px-2.5 py-1.5"
                    >
                      {formError}
                    </p>
                  )}
                  {formSuccess && (
                    <p className="text-[11.5px] font-medium text-[#22502c] bg-[#e9f2e8] border border-[#b4d1b1] rounded px-2.5 py-1.5">
                      {formSuccess}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full h-9 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12.5px] font-bold cursor-pointer"
                  >
                    {editingId ? 'Save Account Changes' : 'Create Staff Account'}
                  </button>
                </form>
              </div>
            )
          ) : (
            <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11.5px]">
                <thead>
                  <tr className="bg-[#f1e5d6] border-b border-[#d4bea6] text-[#573823] font-semibold">
                    <th className="py-2 px-3">Time</th>
                    <th className="py-2 px-3">Action</th>
                    <th className="py-2 px-3">Outcome</th>
                    <th className="py-2 px-3">Actor</th>
                    <th className="py-2 px-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e8d9c8]">
                  {securityAuditLog.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#75553e]">
                        No security events logged yet.
                      </td>
                    </tr>
                  ) : (
                    securityAuditLog.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-1.5 px-3 font-mono tabular-nums whitespace-nowrap">
                          {entry.timestamp}
                        </td>
                        <td className="py-1.5 px-3 font-mono font-semibold">
                          {entry.action}
                        </td>
                        <td className="py-1.5 px-3">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              entry.outcome === 'allowed'
                                ? 'bg-[#e6f3e6] text-[#1f572d]'
                                : 'bg-[#fcedea] text-[#7a2518]'
                            }`}
                          >
                            {entry.outcome}
                          </span>
                        </td>
                        <td className="py-1.5 px-3 font-mono">
                          {entry.actorEmployeeId || 'ANON'}
                          {entry.actorRole ? ` (${formatRoleLabel(entry.actorRole)})` : ''}
                          {entry.authorizerEmployeeId
                            ? ` · Auth: ${entry.authorizerEmployeeId}`
                            : ''}
                        </td>
                        <td className="py-1.5 px-3 text-[#472a18]">{entry.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
