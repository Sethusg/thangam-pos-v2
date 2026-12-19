import { StaffRole } from '../../types/pos';
import { Permission, RbacRole } from './types';

export const ALL_RBAC_ROLES: readonly RbacRole[] = [
  'cashier',
  'senior_cashier',
  'supervisor',
  'manager',
  'super_admin',
];

export const ROLE_LABELS: Record<RbacRole, string> = {
  cashier: 'Cashier',
  senior_cashier: 'Senior Cashier',
  supervisor: 'Supervisor',
  manager: 'Manager',
  super_admin: 'Super Admin',
};

export const ROLE_RANK: Record<RbacRole, number> = {
  cashier: 1,
  senior_cashier: 2,
  supervisor: 3,
  manager: 4,
  super_admin: 5,
};

export function normalizeRbacRole(role?: StaffRole | string | null): RbacRole {
  switch (role) {
    case 'super_admin':
    case 'admin':
      return 'super_admin';
    case 'manager':
      return 'manager';
    case 'supervisor':
      return 'supervisor';
    case 'senior_cashier':
      return 'senior_cashier';
    case 'cashier':
    case 'staff':
    default:
      return 'cashier';
  }
}

export function formatRoleLabel(role?: StaffRole | string | null): string {
  return ROLE_LABELS[normalizeRbacRole(role)];
}

const CASHIER_PERMISSIONS: readonly Permission[] = [
  'pos:operate',
  'shift:open_own',
  'shift:eod_own',
];

const SENIOR_CASHIER_PERMISSIONS: readonly Permission[] = [
  ...CASHIER_PERMISSIONS,
  'order:discount',
  'order:void',
];

const SUPERVISOR_PERMISSIONS: readonly Permission[] = [
  ...SENIOR_CASHIER_PERMISSIONS,
  'order:refund',
  'shift:manage',
  'eod:override',
  'security:override',
];

const MANAGER_PERMISSIONS: readonly Permission[] = [
  ...SUPERVISOR_PERMISSIONS,
  'order:tax_override',
  'price:modify',
  'menu:manage',
  'reports:sales_summary',
  'employee:manage',
  'settings:brand',
  'security:audit_view',
];

const SUPER_ADMIN_PERMISSIONS: readonly Permission[] = [
  ...MANAGER_PERMISSIONS,
  'menu:reset_defaults',
  'employee:manage_admins',
  'settings:currency',
];

export const ROLE_PERMISSIONS: Record<RbacRole, ReadonlySet<Permission>> = {
  cashier: new Set(CASHIER_PERMISSIONS),
  senior_cashier: new Set(SENIOR_CASHIER_PERMISSIONS),
  supervisor: new Set(SUPERVISOR_PERMISSIONS),
  manager: new Set(MANAGER_PERMISSIONS),
  super_admin: new Set(SUPER_ADMIN_PERMISSIONS),
};

export function hasPermission(role: RbacRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

/**
 * Senior Cashiers may apply discounts up to 20%; Supervisor+ may authorize up to 100%.
 * Cashiers cannot apply discounts without Supervisor+ override.
 */
export function getMaxDiscountPercent(role: RbacRole): number {
  switch (role) {
    case 'cashier':
      return 0;
    case 'senior_cashier':
      return 20;
    case 'supervisor':
    case 'manager':
    case 'super_admin':
      return 100;
  }
}

export function roleRequiresOpeningFloat(role: RbacRole): boolean {
  return role === 'cashier' || role === 'senior_cashier';
}
