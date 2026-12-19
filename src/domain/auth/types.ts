import { StaffRole } from '../../types/pos';

export type RbacRole =
  | 'cashier'
  | 'senior_cashier'
  | 'supervisor'
  | 'manager'
  | 'super_admin';

export type Permission =
  | 'pos:operate'
  | 'order:discount'
  | 'order:void'
  | 'order:refund'
  | 'order:tax_override'
  | 'price:modify'
  | 'menu:manage'
  | 'menu:reset_defaults'
  | 'shift:open_own'
  | 'shift:eod_own'
  | 'shift:manage'
  | 'eod:override'
  | 'reports:sales_summary'
  | 'employee:manage'
  | 'employee:manage_admins'
  | 'settings:brand'
  | 'settings:currency'
  | 'security:override'
  | 'security:audit_view';

export interface EmployeeRecord {
  id: string;
  displayName: string;
  role: RbacRole;
  branchIds: string[];
  pinHash: string;
  isActive: boolean;
  requiresOpeningFloat: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AuthSession {
  sessionId: string;
  employeeId: string;
  displayName: string;
  role: RbacRole;
  branchId: string;
  issuedAt: number;
  expiresAt: number;
  integrityHash: string;
}

export type AuthFailureReason =
  | 'missing_credentials'
  | 'unknown_employee'
  | 'invalid_pin'
  | 'inactive_employee'
  | 'branch_unauthorized'
  | 'unauthenticated'
  | 'invalid_session'
  | 'session_expired'
  | 'tampered_role'
  | 'insufficient_permission'
  | 'discount_limit_exceeded';

export interface AuthenticateResult {
  ok: boolean;
  reason?: AuthFailureReason;
  message?: string;
  session?: AuthSession;
  employee?: EmployeeRecord;
}

export interface SessionVerificationResult {
  ok: boolean;
  reason?: AuthFailureReason;
  message?: string;
  session?: AuthSession;
  employee?: EmployeeRecord;
  role?: RbacRole;
}

export interface AuthorizationCheckResult {
  ok: boolean;
  reason?: AuthFailureReason;
  message?: string;
  role?: RbacRole;
  employee?: EmployeeRecord;
}

export interface OverrideAuthorizationResult {
  ok: boolean;
  reason?: AuthFailureReason;
  message?: string;
  authorizer?: {
    employeeId: string;
    displayName: string;
    role: RbacRole;
  };
}

export type SecurityAuditAction =
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'session_tampering_detected'
  | 'role_escalation_blocked'
  | 'permission_denied'
  | 'privileged_action'
  | 'override_granted'
  | 'override_denied'
  | 'employee_created'
  | 'employee_updated'
  | 'discount_applied'
  | 'tax_changed'
  | 'price_changed'
  | 'menu_changed'
  | 'void_executed'
  | 'refund_executed'
  | 'eod_closed'
  | 'settings_changed';

export interface SecurityAuditEntry {
  id: string;
  timestamp: string;
  timestampMs: number;
  action: SecurityAuditAction;
  outcome: 'allowed' | 'denied' | 'blocked';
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
}
