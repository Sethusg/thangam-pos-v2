import { describe, expect, it } from 'vitest';
import { ActiveShift } from '../../../types/pos';
import {
  ALL_RBAC_ROLES,
  AuthSession,
  EmployeeRecord,
  Permission,
  RbacRole,
  SecurityAuditEntry,
  authenticateEmployee,
  authorizeOperation,
  authorizeSupervisorOverride,
  createDefaultEmployees,
  createSecurityAuditEntry,
  getMaxDiscountPercent,
  hasPermission,
  manageEmployeeAccount,
  normalizeRbacRole,
  verifyAuthSession,
} from '../index';

function loginAs(
  employeeId: string,
  pin: string,
  employees: EmployeeRecord[]
): AuthSession {
  const res = authenticateEmployee({
    employeeId,
    pin,
    branchId: 'south-east-store',
    employees,
    nowMs: 1700000000000,
  });
  if (!res.ok || !res.session) {
    throw new Error(`Expected login to succeed for ${employeeId}: ${res.message}`);
  }
  return res.session;
}

describe('Authentication & Credential Verification', () => {
  const employees = createDefaultEmployees();

  it('authenticates all 5 roles with valid PINs and resolves roles strictly from employee records', () => {
    const cases: Array<{ id: string; pin: string; expectedRole: RbacRole }> = [
      { id: 'EMP-104', pin: '1040', expectedRole: 'cashier' },
      { id: 'EMP-108', pin: '1080', expectedRole: 'senior_cashier' },
      { id: 'SUP-01', pin: '2020', expectedRole: 'supervisor' },
      { id: 'MGR-01', pin: '4040', expectedRole: 'manager' },
      { id: 'ADM-01', pin: '9090', expectedRole: 'super_admin' },
    ];

    for (const c of cases) {
      const auth = authenticateEmployee({
        employeeId: c.id,
        pin: c.pin,
        branchId: 'south-east-store',
        employees,
      });
      expect(auth.ok).toBe(true);
      expect(auth.session?.role).toBe(c.expectedRole);
      expect(auth.session?.integrityHash).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('rejects wrong PINs, unknown IDs, missing credentials, and deactivated accounts', () => {
    expect(
      authenticateEmployee({
        employeeId: 'MGR-01',
        pin: '0000',
        branchId: 'south-east-store',
        employees,
      }).reason
    ).toBe('invalid_pin');

    expect(
      authenticateEmployee({
        employeeId: 'GHOST-99',
        pin: '1234',
        branchId: 'south-east-store',
        employees,
      }).reason
    ).toBe('unknown_employee');

    expect(
      authenticateEmployee({
        employeeId: 'EMP-104',
        pin: '',
        branchId: 'south-east-store',
        employees,
      }).reason
    ).toBe('missing_credentials');

    const deactivated = employees.map((e) =>
      e.id === 'EMP-104' ? { ...e, isActive: false } : e
    );
    expect(
      authenticateEmployee({
        employeeId: 'EMP-104',
        pin: '1040',
        branchId: 'south-east-store',
        employees: deactivated,
      }).reason
    ).toBe('inactive_employee');
  });
});

describe('5-Role RBAC Permission Matrix', () => {
  it('enforces exact boundaries across Cashier, Senior Cashier, Supervisor, Manager, and Super Admin', () => {
    expect(ALL_RBAC_ROLES).toEqual([
      'cashier',
      'senior_cashier',
      'supervisor',
      'manager',
      'super_admin',
    ]);

    // Cashier: basic POS + own shift/EOD only
    expect(hasPermission('cashier', 'pos:operate')).toBe(true);
    expect(hasPermission('cashier', 'shift:open_own')).toBe(true);
    expect(hasPermission('cashier', 'shift:eod_own')).toBe(true);
    expect(hasPermission('cashier', 'order:discount')).toBe(false);
    expect(hasPermission('cashier', 'order:void')).toBe(false);
    expect(hasPermission('cashier', 'order:refund')).toBe(false);
    expect(hasPermission('cashier', 'menu:manage')).toBe(false);
    expect(hasPermission('cashier', 'employee:manage')).toBe(false);
    expect(hasPermission('cashier', 'settings:currency')).toBe(false);
    expect(getMaxDiscountPercent('cashier')).toBe(0);

    // Senior Cashier: voids + discounts up to 20%
    expect(hasPermission('senior_cashier', 'order:void')).toBe(true);
    expect(hasPermission('senior_cashier', 'order:discount')).toBe(true);
    expect(getMaxDiscountPercent('senior_cashier')).toBe(20);
    expect(hasPermission('senior_cashier', 'order:refund')).toBe(false);
    expect(hasPermission('senior_cashier', 'shift:manage')).toBe(false);
    expect(hasPermission('senior_cashier', 'menu:manage')).toBe(false);

    // Supervisor: refunds + unlimited discounts + shift/EOD overrides
    expect(hasPermission('supervisor', 'order:refund')).toBe(true);
    expect(hasPermission('supervisor', 'shift:manage')).toBe(true);
    expect(hasPermission('supervisor', 'eod:override')).toBe(true);
    expect(hasPermission('supervisor', 'security:override')).toBe(true);
    expect(getMaxDiscountPercent('supervisor')).toBe(100);
    expect(hasPermission('supervisor', 'order:tax_override')).toBe(false);
    expect(hasPermission('supervisor', 'price:modify')).toBe(false);
    expect(hasPermission('supervisor', 'menu:manage')).toBe(false);
    expect(hasPermission('supervisor', 'employee:manage')).toBe(false);

    // Manager: tax, price, menu, sales summary, brand settings, non-admin staff, audit log
    expect(hasPermission('manager', 'order:tax_override')).toBe(true);
    expect(hasPermission('manager', 'price:modify')).toBe(true);
    expect(hasPermission('manager', 'menu:manage')).toBe(true);
    expect(hasPermission('manager', 'reports:sales_summary')).toBe(true);
    expect(hasPermission('manager', 'employee:manage')).toBe(true);
    expect(hasPermission('manager', 'settings:brand')).toBe(true);
    expect(hasPermission('manager', 'security:audit_view')).toBe(true);
    // Super Admin exclusives denied to Manager
    expect(hasPermission('manager', 'settings:currency')).toBe(false);
    expect(hasPermission('manager', 'menu:reset_defaults')).toBe(false);
    expect(hasPermission('manager', 'employee:manage_admins')).toBe(false);

    // Super Admin: full access
    expect(hasPermission('super_admin', 'settings:currency')).toBe(true);
    expect(hasPermission('super_admin', 'menu:reset_defaults')).toBe(true);
    expect(hasPermission('super_admin', 'employee:manage_admins')).toBe(true);

    // Legacy role normalization preserves backward compatibility
    expect(normalizeRbacRole('staff')).toBe('cashier');
    expect(normalizeRbacRole('admin')).toBe('super_admin');
  });
});

describe('Anti-Escalation & Browser State Tampering Protection', () => {
  const employees = createDefaultEmployees();

  it('prevents Cashier from becoming Manager or Super Admin by mutating session or shift state in storage', () => {
    const cashierSession = loginAs('EMP-104', '1040', employees);
    const cashierShift: ActiveShift = {
      id: 'shift-104',
      branchId: 'south-east-store',
      registerNumber: '42524',
      employeeId: 'EMP-104',
      role: 'cashier',
      clockInAt: 1700000000000,
      openingFloat: 500,
      status: 'open',
    };

    // Baseline Cashier works for cashier permissions
    expect(
      verifyAuthSession({
        session: cashierSession,
        activeShift: cashierShift,
        employees,
        nowMs: 1700000005000,
      }).ok
    ).toBe(true);

    // Attack 1: Cashier edits session.role in browser localStorage to 'manager'
    const tamperedSession: AuthSession = { ...cashierSession, role: 'manager' };
    const attack1 = verifyAuthSession({
      session: tamperedSession,
      activeShift: cashierShift,
      employees,
      nowMs: 1700000005000,
    });
    expect(attack1.ok).toBe(false);
    expect(attack1.reason).toBe('tampered_role');

    // Attack 2: Cashier edits activeShift.role in localStorage to 'super_admin' and reloads
    const tamperedShift: ActiveShift = { ...cashierShift, role: 'super_admin' };
    const attack2 = verifyAuthSession({
      session: cashierSession,
      activeShift: tamperedShift,
      employees,
      nowMs: 1700000005000,
    });
    expect(attack2.ok).toBe(false);
    expect(attack2.reason).toBe('tampered_role');

    // Attack 3: Cashier tries invoking a protected Super Admin action using forged session
    const forgedAuth = authorizeOperation({
      session: { ...cashierSession, role: 'super_admin', integrityHash: 'forged' },
      activeShift: tamperedShift,
      employees,
      permission: 'settings:currency',
      nowMs: 1700000005000,
    });
    expect(forgedAuth.ok).toBe(false);
    expect(forgedAuth.reason).toBe('tampered_role');
  });

  it('rejects expired sessions on reload without granting access', () => {
    const mgrSession = loginAs('MGR-01', '4040', employees);
    const expiredCheck = verifyAuthSession({
      session: mgrSession,
      employees,
      nowMs: mgrSession.expiresAt + 1000,
    });
    expect(expiredCheck.ok).toBe(false);
    expect(expiredCheck.reason).toBe('session_expired');
  });
});

describe('Direct Handler Authorization, Role Escalation Rejection & Security Audit', () => {
  const employees = createDefaultEmployees();

  /**
   * Simulates direct invocation of protected POS handlers (bypassing UI visibility).
   */
  function createProtectedHandlers(
    session: AuthSession | null,
    auditLog: SecurityAuditEntry[]
  ) {
    let stateMutated = false;

    const invoke = (
      permission: Permission,
      details: string,
      opts?: { discountPercent?: number }
    ): { ok: boolean; reason?: string } => {
      const auth = authorizeOperation({
        session,
        employees,
        permission,
        discountPercent: opts?.discountPercent,
        nowMs: 1700000005000,
      });
      if (!auth.ok) {
        auditLog.push(
          createSecurityAuditEntry({
            action: 'permission_denied',
            outcome: 'denied',
            actorEmployeeId: session?.employeeId,
            actorRole: session?.role,
            permission,
            details: auth.message ?? details,
          })
        );
        return { ok: false, reason: auth.reason };
      }
      stateMutated = true;
      auditLog.push(
        createSecurityAuditEntry({
          action: 'privileged_action',
          outcome: 'allowed',
          actorEmployeeId: auth.employee?.id,
          actorRole: auth.role,
          permission,
          details,
        })
      );
      return { ok: true };
    };

    return {
      wasMutated: () => stateMutated,
      issueRefund: () => invoke('order:refund', 'Refund Order #10'),
      voidOrder: () => invoke('order:void', 'Void Order #10'),
      applyDiscount: (pct: number) =>
        invoke('order:discount', `Discount ${pct}%`, { discountPercent: pct }),
      changeTax: () => invoke('order:tax_override', 'Change tax rate'),
      changePrice: () => invoke('price:modify', 'Change Espresso price'),
      manageMenu: () => invoke('menu:manage', 'Add menu item'),
      resetMenuDefaults: () => invoke('menu:reset_defaults', 'Reset catalog'),
      quickClockOutShift: () => invoke('shift:manage', 'Quick clock out'),
      closeEod: () => invoke('shift:eod_own', 'Close shift EOD'),
      updateBrand: () => invoke('settings:brand', 'Update brand'),
      updateCurrency: () => invoke('settings:currency', 'Switch currency'),
    };
  }

  it('rejects all sensitive operations when unauthenticated or invoked by Cashier directly', () => {
    const anonAudit: SecurityAuditEntry[] = [];
    const anonHandlers = createProtectedHandlers(null, anonAudit);
    expect(anonHandlers.issueRefund().ok).toBe(false);
    expect(anonHandlers.closeEod().ok).toBe(false);
    expect(anonHandlers.updateCurrency().ok).toBe(false);
    expect(anonHandlers.wasMutated()).toBe(false);
    expect(anonAudit.every((e) => e.outcome === 'denied')).toBe(true);

    const cashierSession = loginAs('EMP-104', '1040', employees);
    const cashierAudit: SecurityAuditEntry[] = [];
    const cashierHandlers = createProtectedHandlers(cashierSession, cashierAudit);

    expect(cashierHandlers.issueRefund()).toEqual({ ok: false, reason: 'insufficient_permission' });
    expect(cashierHandlers.voidOrder()).toEqual({ ok: false, reason: 'insufficient_permission' });
    expect(cashierHandlers.applyDiscount(10)).toEqual({ ok: false, reason: 'insufficient_permission' });
    expect(cashierHandlers.changeTax()).toEqual({ ok: false, reason: 'insufficient_permission' });
    expect(cashierHandlers.changePrice()).toEqual({ ok: false, reason: 'insufficient_permission' });
    expect(cashierHandlers.manageMenu()).toEqual({ ok: false, reason: 'insufficient_permission' });
    expect(cashierHandlers.resetMenuDefaults()).toEqual({ ok: false, reason: 'insufficient_permission' });
    expect(cashierHandlers.quickClockOutShift()).toEqual({ ok: false, reason: 'insufficient_permission' });
    expect(cashierHandlers.updateBrand()).toEqual({ ok: false, reason: 'insufficient_permission' });
    expect(cashierHandlers.updateCurrency()).toEqual({ ok: false, reason: 'insufficient_permission' });
    expect(cashierHandlers.wasMutated()).toBe(false);
    expect(cashierHandlers.closeEod().ok).toBe(true);
    expect(cashierAudit.filter((e) => e.outcome === 'denied')).toHaveLength(10);
  });

  it('rejects Senior Cashier >20% discounts and rejects Manager attempts on Super Admin actions', () => {
    const scSession = loginAs('EMP-108', '1080', employees);
    const scHandlers = createProtectedHandlers(scSession, []);
    expect(scHandlers.applyDiscount(15).ok).toBe(true);
    expect(scHandlers.applyDiscount(25)).toEqual({
      ok: false,
      reason: 'discount_limit_exceeded',
    });
    expect(scHandlers.voidOrder().ok).toBe(true);
    expect(scHandlers.issueRefund().ok).toBe(false);

    const mgrSession = loginAs('MGR-01', '4040', employees);
    const mgrHandlers = createProtectedHandlers(mgrSession, []);
    expect(mgrHandlers.changePrice().ok).toBe(true);
    expect(mgrHandlers.manageMenu().ok).toBe(true);
    expect(mgrHandlers.updateBrand().ok).toBe(true);
    // Super Admin exclusive actions rejected for Manager
    expect(mgrHandlers.updateCurrency()).toEqual({ ok: false, reason: 'insufficient_permission' });
    expect(mgrHandlers.resetMenuDefaults()).toEqual({ ok: false, reason: 'insufficient_permission' });

    const adminSession = loginAs('ADM-01', '9090', employees);
    const adminHandlers = createProtectedHandlers(adminSession, []);
    expect(adminHandlers.updateCurrency().ok).toBe(true);
    expect(adminHandlers.resetMenuDefaults().ok).toBe(true);
  });

  it('blocks unauthorized role assignment and prevents Manager from promoting anyone to Manager or Super Admin', () => {
    const cashierSession = loginAs('EMP-104', '1040', employees);
    const selfPromo = manageEmployeeAccount({
      session: cashierSession,
      employees,
      draft: {
        id: 'EMP-104',
        displayName: 'Asha Nair',
        role: 'manager',
      },
      nowMs: 1700000005000,
    });
    expect(selfPromo.ok).toBe(false);
    expect(selfPromo.auditAction).toBe('role_escalation_blocked');

    const mgrSession = loginAs('MGR-01', '4040', employees);
    const mgrCreatesAdmin = manageEmployeeAccount({
      session: mgrSession,
      employees,
      draft: {
        id: 'EMP-104',
        displayName: 'Asha Nair',
        role: 'super_admin',
      },
      nowMs: 1700000005000,
    });
    expect(mgrCreatesAdmin.ok).toBe(false);
    expect(mgrCreatesAdmin.auditAction).toBe('role_escalation_blocked');

    // Manager CAN promote Cashier -> Supervisor
    const mgrPromotesSup = manageEmployeeAccount({
      session: mgrSession,
      employees,
      draft: {
        id: 'EMP-104',
        displayName: 'Asha Nair',
        role: 'supervisor',
      },
      nowMs: 1700000005000,
    });
    expect(mgrPromotesSup.ok).toBe(true);
    expect(mgrPromotesSup.updatedEmployee?.role).toBe('supervisor');

    // Only Super Admin can manage Manager / Super Admin accounts
    const adminSession = loginAs('ADM-01', '9090', employees);
    const adminCreatesMgr = manageEmployeeAccount({
      session: adminSession,
      employees,
      draft: {
        id: 'MGR-02',
        displayName: 'New Manager',
        role: 'manager',
        pin: '5555',
      },
      nowMs: 1700000005000,
    });
    expect(adminCreatesMgr.ok).toBe(true);
    expect(adminCreatesMgr.updatedEmployee?.role).toBe('manager');
  });

  it('supports Supervisor override for Cashier actions without escalating the Cashier session', () => {
    const cashierSession = loginAs('EMP-104', '1040', employees);
    // Cashier cannot self-override
    const selfOverride = authorizeSupervisorOverride({
      employeeId: 'EMP-104',
      pin: '1040',
      branchId: 'south-east-store',
      employees,
      permission: 'order:refund',
    });
    expect(selfOverride.ok).toBe(false);

    // Supervisor authorizes single refund while Cashier session remains 'cashier'
    const supOverride = authorizeSupervisorOverride({
      employeeId: 'SUP-01',
      pin: '2020',
      branchId: 'south-east-store',
      employees,
      permission: 'order:refund',
    });
    expect(supOverride.ok).toBe(true);
    expect(supOverride.authorizer?.employeeId).toBe('SUP-01');
    expect(supOverride.authorizer?.role).toBe('supervisor');
    expect(cashierSession.role).toBe('cashier');
  });
});
