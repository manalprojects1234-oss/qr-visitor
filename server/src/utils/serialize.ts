import type { InvitationDetailRow } from '../types/domain.js';
import { config } from '../config.js';

/** Public shape of an invitation as consumed by the SPA. */
export interface InvitationDto {
  id: number;
  purpose: string;
  hostName: string | null;
  department: string | null;
  visitDate: string;
  validFrom: string;
  validUntil: string;
  status: InvitationDetailRow['status'];
  notes: string | null;
  createdAt: string;
  createdBy: string;
  qrToken: string;
  /** URL encoded inside the QR image; opening it shows the visitor's pass. */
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

function durationMinutes(checkIn: string | null, checkOut: string | null): number | null {
  if (!checkIn || !checkOut) return null;
  const ms = new Date(checkOut).getTime() - new Date(checkIn).getTime();
  if (Number.isNaN(ms) || ms < 0) return null;
  return Math.round(ms / 60000);
}

export function toInvitationDto(row: InvitationDetailRow): InvitationDto {
  return {
    id: row.id,
    purpose: row.purpose,
    hostName: row.host_name,
    department: row.department,
    visitDate: row.visit_date,
    validFrom: row.valid_from,
    validUntil: row.valid_until,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    createdBy: row.created_by_name,
    qrToken: row.qr_token,
    qrPayload: `${config.clientOrigin}/pass/${row.qr_token}`,
    visitor: {
      id: row.visitor_id,
      name: row.visitor_name,
      phone: row.visitor_phone,
      email: row.visitor_email,
      organization: row.visitor_organization,
    },
    visit: {
      checkInTime: row.check_in_time,
      checkOutTime: row.check_out_time,
      checkedInBy: row.checked_in_by_name,
      checkedOutBy: row.checked_out_by_name,
      durationMinutes: durationMinutes(row.check_in_time, row.check_out_time),
    },
  };
}

/**
 * Reduced projection handed to the visitor's public pass page — it deliberately
 * omits internal notes, the creator and anything not printed on a visitor badge.
 */
export function toPublicPassDto(row: InvitationDetailRow) {
  return {
    visitorName: row.visitor_name,
    organization: row.visitor_organization,
    purpose: row.purpose,
    hostName: row.host_name,
    department: row.department,
    visitDate: row.visit_date,
    validFrom: row.valid_from,
    validUntil: row.valid_until,
    status: row.status,
    qrPayload: `${config.clientOrigin}/pass/${row.qr_token}`,
    checkInTime: row.check_in_time,
    checkOutTime: row.check_out_time,
  };
}
