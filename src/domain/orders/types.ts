import {
  Order,
  OrderAuditAction,
  OrderAuditEntry,
  OrderStatus,
  OrderTotals,
  PaymentStatus,
  StaffRole,
} from '../../types/pos';

export interface OrderActorContext {
  employeeId?: string;
  employeeRole?: StaffRole;
  shiftId?: string;
  branchId?: string;
  registerNumber?: string;
  currencyCode?: string;
  nowMs?: number;
  timestamp?: string;
}

export type OrderTransitionFailureReason =
  | 'order_locked'
  | 'empty_order'
  | 'insufficient_payment'
  | 'duplicate_payment'
  | 'not_completed'
  | 'already_refunded'
  | 'missing_reason';

export interface OrderTransitionResult {
  ok: boolean;
  reason?: OrderTransitionFailureReason;
  order: Order;
  auditEntries: OrderAuditEntry[];
  balanceDue?: number;
}

export interface PaymentValidationResult {
  ok: boolean;
  reason?: Extract<
    OrderTransitionFailureReason,
    'order_locked' | 'empty_order' | 'insufficient_payment' | 'duplicate_payment'
  >;
  idempotencyKey?: string;
  balanceDue: number;
  paymentStatus: PaymentStatus;
}

export type AuditActionFilter = OrderAuditAction | 'all';
export type OrderStatusFilter = OrderStatus | 'all';
export type { OrderTotals };
