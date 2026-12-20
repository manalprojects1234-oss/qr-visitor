export type UserRole = 'admin' | 'security';

export type InvitationStatus = 'pending' | 'checked_in' | 'checked_out' | 'cancelled' | 'expired';

export type VisitStatus = 'checked_in' | 'checked_out';

export interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface VisitorRow {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  organization: string | null;
  created_at: string;
}

export interface InvitationRow {
  id: number;
  visitor_id: number;
  created_by: number;
  purpose: string;
  host_name: string | null;
  department: string | null;
  visit_date: string;
  valid_from: string;
  valid_until: string;
  qr_token: string;
  status: InvitationStatus;
  notes: string | null;
  created_at: string;
}

/** Invitation joined with its visitor, creator and latest visit log. */
export interface InvitationDetailRow extends InvitationRow {
  visitor_name: string;
  visitor_phone: string;
  visitor_email: string | null;
  visitor_organization: string | null;
  created_by_name: string;
  check_in_time: string | null;
  check_out_time: string | null;
  checked_in_by_name: string | null;
  checked_out_by_name: string | null;
}

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}
