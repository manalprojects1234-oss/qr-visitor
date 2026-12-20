export type UserRole = 'admin' | 'security';

export type InvitationStatus = 'pending' | 'checked_in' | 'checked_out' | 'cancelled' | 'expired';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface Invitation {
  id: number;
  purpose: string;
  hostName: string | null;
  department: string | null;
  visitDate: string;
  validFrom: string;
  validUntil: string;
  status: InvitationStatus;
  notes: string | null;
  createdAt: string;
  createdBy: string;
  qrToken: string;
  qrPayload: string;
  visitor: {
    id: number;
    name: string;
    phone: string;
    email: string | null;
    organization: string | null;
  };
  visit: {
    checkInTime: string | null;
    checkOutTime: string | null;
    checkedInBy: string | null;
    checkedOutBy: string | null;
    durationMinutes: number | null;
  };
}

export interface InvitationPage {
  items: Invitation[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  scopedToActive: boolean;
}

export type ScanOutcome =
  | 'valid_for_check_in'
  | 'valid_for_check_out'
  | 'not_found'
  | 'cancelled'
  | 'expired'
  | 'not_yet_valid'
  | 'already_completed';

export interface ScanResult {
  outcome: ScanOutcome;
  message: string;
  invitation: Invitation | null;
}

export interface DashboardStats {
  totals: {
    invitations: number;
    visitors: number;
    pending: number;
    checkedIn: number;
    checkedOut: number;
    cancelled: number;
    expired: number;
  };
  today: {
    invitations: number;
    checkIns: number;
    checkOuts: number;
    currentlyInside: number;
  };
  statusBreakdown: { status: string; count: number }[];
  dailyTrend: { date: string; invitations: number; checkIns: number }[];
  peakHours: { hour: string; checkIns: number }[];
  topOrganizations: { organization: string; visits: number }[];
  averageVisitMinutes: number;
  recentVisits: {
    id: number;
    visitorName: string;
    organization: string | null;
    status: string;
    checkInTime: string | null;
    checkOutTime: string | null;
    visitDate: string;
  }[];
}

export interface VisitorSummary {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  organization: string | null;
  createdAt: string;
  totalInvitations: number;
  completedVisits: number;
  currentlyInside: boolean;
  lastVisit: string | null;
}

export interface ActivityEntry {
  id: number;
  actor: string | null;
  userId: number | null;
  action: string;
  entity: string | null;
  entityId: number | null;
  details: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface VisitorPass {
  visitorName: string;
  organization: string | null;
  purpose: string;
  hostName: string | null;
  department: string | null;
  visitDate: string;
  validFrom: string;
  validUntil: string;
  status: InvitationStatus;
  qrPayload: string;
  checkInTime: string | null;
  checkOutTime: string | null;
}

export interface StaffUser extends AuthUser {
  createdAt: string;
  isActive: boolean;
}
