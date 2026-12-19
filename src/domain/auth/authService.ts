import { ActiveShift, StaffRole } from '../../types/pos';
import { hashPin, signSessionPayload, verifyPin, verifySessionSignature } from './crypto';
import {
  getMaxDiscountPercent,
  hasPermission,
  normalizeRbacRole,
  roleRequiresOpeningFloat,
} from './permissions';
import {
  AuthSession,
  AuthenticateResult,
  AuthorizationCheckResult,
  EmployeeRecord,
  OverrideAuthorizationResult,
  Permission,
  RbacRole,
  SecurityAuditAction,
  SecurityAuditEntry,
  SessionVerificationResult,
} from './types';

export const DEFAULT_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function formatStamp(nowMs: number): string {
  const d = new Date(nowMs);
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const year = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${month}/${day}/${year} ${hh}:${mm}:${ss}`;
}

function buildCanonicalSessionPayload(session: Omit<AuthSession, 'integrityHash'>): string {
  return [
    session.sessionId,
    session.employeeId,
    session.role,
    session.branchId,
    session.issuedAt,
    session.expiresAt,
  ].join('|');
}

/**
 * Default seeded POS staff accounts (PINs stored strictly as salted SHA-256 hashes).
 * In Phase 2, authentication moves to NestJS + PostgreSQL with per-user bcrypt/argon2 hashes.
 */
export function createDefaultEmployees(nowMs = 1700000000000): EmployeeRecord[] {
  return [
    {
      id: 'EMP-104',
      displayName: 'Asha Nair',
      role: 'cashier',
      branchIds: ['*'],
      pinHash: hashPin('1040', 'seed-emp104'),
      isActive: true,
      requiresOpeningFloat: true,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
    {
      id: 'EMP-108',
      displayName: 'Karthik R.',
      role: 'senior_cashier',
      branchIds: ['*'],
      pinHash: hashPin('1080', 'seed-emp108'),
      isActive: true,
      requiresOpeningFloat: true,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
    {
      id: 'SUP-01',
      displayName: 'Meera S.',
      role: 'supervisor',
      branchIds: ['*'],
      pinHash: hashPin('2020', 'seed-sup01'),
      isActive: true,
      requiresOpeningFloat: false,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
    {
      id: 'MGR-01',
      displayName: 'Vikram T.',
      role: 'manager',
      branchIds: ['*'],
      pinHash: hashPin('4040', 'seed-mgr01'),
      isActive: true,
      requiresOpeningFloat: false,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
    {
      id: 'ADM-01',
      displayName: 'Thangam Owner',
      role: 'super_admin',
      branchIds: ['*'],
      pinHash: hashPin('9090', 'seed-adm01'),
      isActive: true,
      requiresOpeningFloat: false,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
  ];
}

export function createSecurityAuditEntry(params: {
  action: SecurityAuditAction;
  outcome: SecurityAuditEntry['outcome'];
  actorEmployeeId?: string;
  actorRole?: StaffRole;
  authorizerEmployeeId?: string;
  authorizerRole?: RbacRole;
  permission?: Permission;
  branchId?: string;
  registerNumber?: string;
  shiftId?: string;
  orderNumber?: number;
  details: string;
  nowMs?: number;
  timestamp?: string;
}): SecurityAuditEntry {
  const nowMs = params.nowMs ?? Date.now();
  return {
    id: `sec-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: params.timestamp ?? formatStamp(nowMs),
    timestampMs: nowMs,
    action: params.action,
    outcome: params.outcome,
    actorEmployeeId: params.actorEmployeeId,
    actorRole: params.actorRole,
    authorizerEmployeeId: params.authorizerEmployeeId,
    authorizerRole: params.authorizerRole,
    permission: params.permission,
    branchId: params.branchId,
    registerNumber: params.registerNumber,
    shiftId: params.shiftId,
    orderNumber: params.orderNumber,
    details: params.details,
  };
}

/**
 * Authenticates an employee using ONLY Employee ID + PIN against the verified directory.
 * Notice: No role argument is accepted — role is resolved strictly from the employee record.
 */
export function authenticateEmployee(input: {
  employeeId: string;
  pin: string;
  branchId: string;
  employees: EmployeeRecord[];
  nowMs?: number;
  ttlMs?: number;
}): AuthenticateResult {
  const cleanId = input.employeeId.trim().toUpperCase();
  const cleanPin = input.pin.trim();
  const cleanBranch = input.branchId.trim().toLowerCase() || 'south-east-store';
  const nowMs = input.nowMs ?? Date.now();
  const ttlMs = input.ttlMs ?? DEFAULT_SESSION_TTL_MS;

  if (!cleanId || !cleanPin) {
    return {
      ok: false,
      reason: 'missing_credentials',
      message: 'Enter both Employee ID and PIN to authenticate.',
    };
  }

  const employee = input.employees.find((e) => e.id.toUpperCase() === cleanId);
  if (!employee) {
    return {
      ok: false,
      reason: 'unknown_employee',
      message: `Unknown Employee ID "${cleanId}".`,
    };
  }

  if (!employee.isActive) {
    return {
      ok: false,
      reason: 'inactive_employee',
      message: `Account ${cleanId} is deactivated. Contact a Manager or Super Admin.`,
    };
  }

  const branchAllowed =
    employee.branchIds.includes('*') ||
    employee.branchIds.some((b) => b.toLowerCase() === cleanBranch);
  if (!branchAllowed) {
    return {
      ok: false,
      reason: 'branch_unauthorized',
      message: `Employee ${cleanId} is not authorized for branch ${cleanBranch}.`,
    };
  }

  if (!verifyPin(cleanPin, employee.pinHash)) {
    return {
      ok: false,
      reason: 'invalid_pin',
      message: `Invalid PIN for ${cleanId}.`,
    };
  }

  const baseSession: Omit<AuthSession, 'integrityHash'> = {
    sessionId: `sess-${nowMs}-${Math.random().toString(36).slice(2, 8)}`,
    employeeId: employee.id,
    displayName: employee.displayName,
    role: employee.role,
    branchId: cleanBranch,
    issuedAt: nowMs,
    expiresAt: nowMs + ttlMs,
  };

  const session: AuthSession = {
    ...baseSession,
    integrityHash: signSessionPayload(buildCanonicalSessionPayload(baseSession)),
  };

  return {
    ok: true,
    session,
    employee,
  };
}

/**
 * Verifies an existing session's integrity signature, expiry, employee status, and
 * ensures neither `session.role` nor `activeShift.role` was tampered with in browser storage.
 */
export function verifyAuthSession(input: {
  session: AuthSession | null;
  activeShift?: ActiveShift | null;
  employees: EmployeeRecord[];
  nowMs?: number;
}): SessionVerificationResult {
  const nowMs = input.nowMs ?? Date.now();
  const { session, activeShift, employees } = input;

  if (!session) {
    return {
      ok: false,
      reason: 'unauthenticated',
      message: 'Authentication required. Sign in with your Employee ID and PIN.',
    };
  }

  const canonical = buildCanonicalSessionPayload({
    sessionId: session.sessionId,
    employeeId: session.employeeId,
    displayName: session.displayName,
    role: session.role,
    branchId: session.branchId,
    issuedAt: session.issuedAt,
    expiresAt: session.expiresAt,
  });

  if (!verifySessionSignature(canonical, session.integrityHash)) {
    return {
      ok: false,
      reason: 'tampered_role',
      message: 'Session integrity check failed. Possible client state tampering detected.',
    };
  }

  if (nowMs >= session.expiresAt) {
    return {
      ok: false,
      reason: 'session_expired',
      message: 'Session expired. Please sign in again.',
    };
  }

  const employee = employees.find(
    (e) => e.id.toUpperCase() === session.employeeId.toUpperCase()
  );
  if (!employee || !employee.isActive) {
    return {
      ok: false,
      reason: 'inactive_employee',
      message: 'Employee account is inactive or no longer exists.',
    };
  }

  if (session.role !== employee.role) {
    return {
      ok: false,
      reason: 'tampered_role',
      message: `Unauthorized role mismatch for ${employee.id}. Privileged access revoked.`,
    };
  }

  if (activeShift) {
    if (
      activeShift.employeeId.toUpperCase() !== employee.id.toUpperCase() ||
      normalizeRbacRole(activeShift.role) !== employee.role
    ) {
      return {
        ok: false,
        reason: 'tampered_role',
        message: `Active shift role tampering detected for ${activeShift.employeeId}. Access blocked.`,
      };
    }
  }

  return {
    ok: true,
    session,
    employee,
    role: employee.role,
  };
}

/**
 * Centralized permission gate invoked by both UI controls and every protected handler.
 */
export function authorizeOperation(input: {
  session: AuthSession | null;
  activeShift?: ActiveShift | null;
  employees: EmployeeRecord[];
  permission: Permission;
  discountPercent?: number;
  nowMs?: number;
}): AuthorizationCheckResult {
  const verified = verifyAuthSession({
    session: input.session,
    activeShift: input.activeShift,
    employees: input.employees,
    nowMs: input.nowMs,
  });

  if (!verified.ok || !verified.role || !verified.employee) {
    return {
      ok: false,
      reason: verified.reason,
      message: verified.message,
    };
  }

  if (!hasPermission(verified.role, input.permission)) {
    return {
      ok: false,
      reason: 'insufficient_permission',
      role: verified.role,
      employee: verified.employee,
      message: `${verified.employee.displayName} (${verified.role}) lacks permission "${input.permission}".`,
    };
  }

  if (
    input.permission === 'order:discount' &&
    typeof input.discountPercent === 'number'
  ) {
    const maxAllowed = getMaxDiscountPercent(verified.role);
    if (input.discountPercent > maxAllowed) {
      return {
        ok: false,
        reason: 'discount_limit_exceeded',
        role: verified.role,
        employee: verified.employee,
        message: `Discount ${input.discountPercent}% exceeds ${verified.role} limit (${maxAllowed}%). Supervisor authorization required.`,
      };
    }
  }

  return {
    ok: true,
    role: verified.role,
    employee: verified.employee,
  };
}

/**
 * Authorizes a one-time Supervisor/Manager/Super Admin override without changing the
 * active Cashier's session or escalating their role.
 */
export function authorizeSupervisorOverride(input: {
  employeeId: string;
  pin: string;
  branchId: string;
  employees: EmployeeRecord[];
  permission: Permission;
  discountPercent?: number;
  nowMs?: number;
}): OverrideAuthorizationResult {
  const auth = authenticateEmployee({
    employeeId: input.employeeId,
    pin: input.pin,
    branchId: input.branchId,
    employees: input.employees,
    nowMs: input.nowMs,
  });

  if (!auth.ok || !auth.employee) {
    return {
      ok: false,
      reason: auth.reason,
      message: auth.message,
    };
  }

  if (!hasPermission(auth.employee.role, input.permission)) {
    return {
      ok: false,
      reason: 'insufficient_permission',
      message: `${auth.employee.id} (${auth.employee.role}) is not authorized for "${input.permission}".`,
    };
  }

  if (
    input.permission === 'order:discount' &&
    typeof input.discountPercent === 'number'
  ) {
    const maxAllowed = getMaxDiscountPercent(auth.employee.role);
    if (input.discountPercent > maxAllowed) {
      return {
        ok: false,
        reason: 'discount_limit_exceeded',
        message: `Discount ${input.discountPercent}% exceeds ${auth.employee.role} limit (${maxAllowed}%).`,
      };
    }
  }

  return {
    ok: true,
    authorizer: {
      employeeId: auth.employee.id,
      displayName: auth.employee.displayName,
      role: auth.employee.role,
    },
  };
}

/**
 * Enforces RBAC rules for creating or editing staff accounts & assigning roles.
 * Rejects self-promotion or unauthorized assignment of Manager / Super Admin roles.
 */
export function manageEmployeeAccount(input: {
  session: AuthSession | null;
  activeShift?: ActiveShift | null;
  employees: EmployeeRecord[];
  draft: {
    id: string;
    displayName: string;
    role: RbacRole;
    pin?: string;
    branchIds?: string[];
    isActive?: boolean;
  };
  nowMs?: number;
}): {
  ok: boolean;
  message?: string;
  employees?: EmployeeRecord[];
  auditAction?: 'employee_created' | 'employee_updated' | 'role_escalation_blocked';
  updatedEmployee?: EmployeeRecord;
} {
  const cleanId = input.draft.id.trim().toUpperCase();
  const cleanName = input.draft.displayName.trim();
  if (!cleanId || !cleanName) {
    return { ok: false, message: 'Employee ID and display name are required.' };
  }

  const baseAuth = authorizeOperation({
    session: input.session,
    activeShift: input.activeShift,
    employees: input.employees,
    permission: 'employee:manage',
    nowMs: input.nowMs,
  });

  if (!baseAuth.ok || !baseAuth.role) {
    return {
      ok: false,
      auditAction: 'role_escalation_blocked',
      message: baseAuth.message ?? 'Not authorized to manage employees.',
    };
  }

  const existing = input.employees.find((e) => e.id.toUpperCase() === cleanId);
  const touchesAdminOrManager =
    input.draft.role === 'super_admin' ||
    input.draft.role === 'manager' ||
    existing?.role === 'super_admin' ||
    existing?.role === 'manager';

  if (touchesAdminOrManager && !hasPermission(baseAuth.role, 'employee:manage_admins')) {
    return {
      ok: false,
      auditAction: 'role_escalation_blocked',
      message: 'Only Super Admin may create, modify, or assign Manager or Super Admin roles.',
    };
  }

  const nowMs = input.nowMs ?? Date.now();
  const branches =
    input.draft.branchIds && input.draft.branchIds.length > 0
      ? input.draft.branchIds
      : ['*'];

  if (existing) {
    const nextPinHash =
      input.draft.pin && input.draft.pin.trim()
        ? hashPin(input.draft.pin.trim(), `${cleanId.toLowerCase()}-${nowMs}`)
        : existing.pinHash;
    const updated: EmployeeRecord = {
      ...existing,
      displayName: cleanName,
      role: input.draft.role,
      branchIds: branches,
      pinHash: nextPinHash,
      isActive: input.draft.isActive ?? existing.isActive,
      requiresOpeningFloat: roleRequiresOpeningFloat(input.draft.role),
      updatedAt: nowMs,
    };
    return {
      ok: true,
      auditAction: 'employee_updated',
      updatedEmployee: updated,
      employees: input.employees.map((e) =>
        e.id.toUpperCase() === cleanId ? updated : e
      ),
    };
  }

  const pin = input.draft.pin?.trim() ?? '';
  if (pin.length < 4) {
    return {
      ok: false,
      message: 'New employee PIN must be at least 4 characters.',
    };
  }

  const created: EmployeeRecord = {
    id: cleanId,
    displayName: cleanName,
    role: input.draft.role,
    branchIds: branches,
    pinHash: hashPin(pin, `${cleanId.toLowerCase()}-${nowMs}`),
    isActive: input.draft.isActive ?? true,
    requiresOpeningFloat: roleRequiresOpeningFloat(input.draft.role),
    createdAt: nowMs,
    updatedAt: nowMs,
  };

  return {
    ok: true,
    auditAction: 'employee_created',
    updatedEmployee: created,
    employees: [...input.employees, created],
  };
}
