export {
  DEFAULT_SESSION_TTL_MS,
  authenticateEmployee,
  authorizeOperation,
  authorizeSupervisorOverride,
  createDefaultEmployees,
  createSecurityAuditEntry,
  manageEmployeeAccount,
  verifyAuthSession,
} from './authService';
export {
  constantTimeEqual,
  hashPin,
  sha256Hex,
  signSessionPayload,
  verifyPin,
  verifySessionSignature,
} from './crypto';
export {
  ALL_RBAC_ROLES,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  ROLE_RANK,
  formatRoleLabel,
  getMaxDiscountPercent,
  hasPermission,
  normalizeRbacRole,
  roleRequiresOpeningFloat,
} from './permissions';
export type {
  AuthFailureReason,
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
