import crypto from 'node:crypto';
import { all, get, nowIso, run, transaction } from '../db/connection.js';
import type {
  InvitationDetailRow,
  InvitationStatus,
  SessionUser,
  VisitorRow,
} from '../types/domain.js';
import { badRequest, conflict, notFound } from '../utils/http.js';

/* -------------------------------------------------------------------------- */
/* Shared SQL                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * One row per invitation, joined with its visitor, its creator and the most
 * recent visit log. Used by the details page, the logs table and the CSV export
 * so every surface shows exactly the same numbers.
 */
const INVITATION_SELECT = /* sql */ `
  SELECT
    i.*,
    v.name          AS visitor_name,
    v.phone         AS visitor_phone,
    v.email         AS visitor_email,
    v.organization  AS visitor_organization,
    u.name          AS created_by_name,
    l.check_in_time  AS check_in_time,
    l.check_out_time AS check_out_time,
    ci.name AS checked_in_by_name,
    co.name AS checked_out_by_name
  FROM invitations i
  JOIN visitors v ON v.id = i.visitor_id
  JOIN users    u ON u.id = i.created_by
  LEFT JOIN visit_logs l
         ON l.id = (SELECT id FROM visit_logs
                     WHERE invitation_id = i.id
                     ORDER BY id DESC LIMIT 1)
  LEFT JOIN users ci ON ci.id = l.checked_in_by
  LEFT JOIN users co ON co.id = l.checked_out_by
`;

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

/** 32 hex characters — the unique, unguessable payload embedded in the QR code. */
export function generateQrToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

/**
 * Start and end of a visit day **in the server's local timezone**, returned as
 * UTC ISO strings. Interpreting `2026-08-11` as local midnight (rather than UTC
 * midnight) is what makes a pass read "valid until 23:59 on 11 Aug" for staff
 * locally instead of spilling into the small hours of the next day.
 */
export function dayBounds(visitDate: string): { start: string; end: string } {
  const start = new Date(`${visitDate}T00:00:00`);
  const end = new Date(`${visitDate}T23:59:59.999`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw badRequest('The visit date is not a valid calendar date.');
  }
  return { start: start.toISOString(), end: end.toISOString() };
}

/**
 * Any `pending` invitation whose validity window has closed becomes `expired`.
 * Called before every read so the dashboard and logs never show stale statuses.
 */
export function expireOverdueInvitations(): number {
  const result = run(
    `UPDATE invitations
        SET status = 'expired'
      WHERE status = 'pending'
        AND datetime(valid_until) < datetime(?)`,
    [nowIso()],
  );
  return result.changes;
}

export function findInvitationById(id: number): InvitationDetailRow | undefined {
  return get<InvitationDetailRow>(`${INVITATION_SELECT} WHERE i.id = ?`, [id]);
}

export function findInvitationByToken(token: string): InvitationDetailRow | undefined {
  return get<InvitationDetailRow>(`${INVITATION_SELECT} WHERE i.qr_token = ?`, [token]);
}

/* -------------------------------------------------------------------------- */
/* Create                                                                      */
/* -------------------------------------------------------------------------- */

export interface CreateInvitationInput {
  visitorName: string;
  visitorPhone: string;
  visitorEmail?: string | null;
  visitorOrganization?: string | null;
  purpose: string;
  hostName?: string | null;
  department?: string | null;
  visitDate: string; // YYYY-MM-DD
  validFrom?: string | null; // ISO datetime
  validUntil?: string | null; // ISO datetime
  notes?: string | null;
}

/**
 * Creates (or reuses) the visitor record, then issues the invitation together
 * with its unique QR token. Runs inside a transaction so a failure can never
 * leave a visitor without an invitation.
 */
export function createInvitation(
  input: CreateInvitationInput,
  creator: SessionUser,
): InvitationDetailRow {
  const { start: dayStart, end: dayEnd } = dayBounds(input.visitDate);
  const validFrom = input.validFrom || dayStart;
  const validUntil = input.validUntil || dayEnd;

  if (new Date(validUntil).getTime() <= new Date(validFrom).getTime()) {
    throw badRequest('The invitation expiry must be later than its start time.');
  }

  return transaction(() => {
    const phone = input.visitorPhone.trim();
    let visitor = get<VisitorRow>('SELECT * FROM visitors WHERE phone = ?', [phone]);

    if (visitor) {
      // Keep the stored visitor profile in step with the latest submission.
      run(
        `UPDATE visitors
            SET name = ?, email = COALESCE(?, email), organization = COALESCE(?, organization)
          WHERE id = ?`,
        [
          input.visitorName.trim(),
          input.visitorEmail?.trim() || null,
          input.visitorOrganization?.trim() || null,
          visitor.id,
        ],
      );
    } else {
      const created = run(
        `INSERT INTO visitors (name, phone, email, organization, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [
          input.visitorName.trim(),
          phone,
          input.visitorEmail?.trim() || null,
          input.visitorOrganization?.trim() || null,
          nowIso(),
        ],
      );
      visitor = get<VisitorRow>('SELECT * FROM visitors WHERE id = ?', [created.lastInsertRowid]);
    }

    if (!visitor) throw new Error('Failed to persist the visitor record');

    const inserted = run(
      `INSERT INTO invitations
         (visitor_id, created_by, purpose, host_name, department,
          visit_date, valid_from, valid_until, qr_token, status, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      [
        visitor.id,
        creator.id,
        input.purpose.trim(),
        input.hostName?.trim() || null,
        input.department?.trim() || null,
        input.visitDate,
        validFrom,
        validUntil,
        generateQrToken(),
        input.notes?.trim() || null,
        nowIso(),
      ],
    );

    const invitation = findInvitationById(inserted.lastInsertRowid);
    if (!invitation) throw new Error('Failed to read back the created invitation');
    return invitation;
  });
}

/* -------------------------------------------------------------------------- */
/* Search / filter / sort                                                      */
/* -------------------------------------------------------------------------- */

export interface ListInvitationsQuery {
  search?: string;
  status?: InvitationStatus | 'all';
  from?: string;
  to?: string;
  sortBy?: 'created_at' | 'visit_date' | 'visitor_name' | 'status' | 'check_in_time';
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
  /**
   * Set by the route (never by the client) for Security Personnel: they only
   * ever see operational records — invitations still awaiting arrival or with
   * a visitor currently on site.
   */
  onlyActive?: boolean;
}

const SORT_COLUMNS: Record<NonNullable<ListInvitationsQuery['sortBy']>, string> = {
  created_at: 'i.created_at',
  visit_date: 'i.visit_date',
  visitor_name: 'v.name',
  status: 'i.status',
  check_in_time: 'l.check_in_time',
};

function buildFilters(query: ListInvitationsQuery) {
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (query.search && query.search.trim()) {
    const like = `%${query.search.trim()}%`;
    clauses.push(
      `(v.name LIKE ? OR v.phone LIKE ? OR v.email LIKE ? OR v.organization LIKE ?
        OR i.purpose LIKE ? OR i.host_name LIKE ? OR i.department LIKE ?)`,
    );
    params.push(like, like, like, like, like, like, like);
  }

  if (query.status && query.status !== 'all') {
    clauses.push('i.status = ?');
    params.push(query.status);
  }

  if (query.from) {
    clauses.push('date(i.visit_date) >= date(?)');
    params.push(query.from);
  }

  if (query.to) {
    clauses.push('date(i.visit_date) <= date(?)');
    params.push(query.to);
  }

  if (query.onlyActive) {
    clauses.push(`i.status IN ('pending', 'checked_in')`);
  }

  return {
    where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    params,
  };
}

export interface PagedInvitations {
  items: InvitationDetailRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function listInvitations(query: ListInvitationsQuery): PagedInvitations {
  expireOverdueInvitations();

  const { where, params } = buildFilters(query);
  const sortColumn = SORT_COLUMNS[query.sortBy ?? 'created_at'];
  const sortDir = query.sortDir === 'asc' ? 'ASC' : 'DESC';
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, query.pageSize ?? 10));
  const offset = (page - 1) * pageSize;

  const countRow = get<{ total: number }>(
    `SELECT COUNT(*) AS total
       FROM invitations i
       JOIN visitors v ON v.id = i.visitor_id
       LEFT JOIN visit_logs l
              ON l.id = (SELECT id FROM visit_logs WHERE invitation_id = i.id ORDER BY id DESC LIMIT 1)
       ${where}`,
    params,
  );

  const items = all<InvitationDetailRow>(
    `${INVITATION_SELECT} ${where} ORDER BY ${sortColumn} ${sortDir}, i.id ${sortDir} LIMIT ? OFFSET ?`,
    [...params, pageSize, offset],
  );

  const total = countRow?.total ?? 0;
  return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Same filters, no paging — used by the CSV export. */
export function listInvitationsForExport(query: ListInvitationsQuery): InvitationDetailRow[] {
  expireOverdueInvitations();
  const { where, params } = buildFilters(query);
  const sortColumn = SORT_COLUMNS[query.sortBy ?? 'created_at'];
  const sortDir = query.sortDir === 'asc' ? 'ASC' : 'DESC';
  return all<InvitationDetailRow>(
    `${INVITATION_SELECT} ${where} ORDER BY ${sortColumn} ${sortDir}, i.id ${sortDir}`,
    params,
  );
}

/* -------------------------------------------------------------------------- */
/* Verification + check-in / check-out                                         */
/* -------------------------------------------------------------------------- */

export type VerificationOutcome =
  | 'valid_for_check_in'
  | 'valid_for_check_out'
  | 'not_found'
  | 'cancelled'
  | 'expired'
  | 'not_yet_valid'
  | 'already_completed';

export interface VerificationResult {
  outcome: VerificationOutcome;
  message: string;
  invitation?: InvitationDetailRow;
}

/** Accepts either a raw token or the full public invitation URL from the QR image. */
export function extractToken(scanned: string): string {
  const trimmed = scanned.trim();
  const match = trimmed.match(/([a-f0-9]{32})/i);
  return match ? match[1].toLowerCase() : trimmed;
}

export function verifyToken(scanned: string): VerificationResult {
  expireOverdueInvitations();

  const token = extractToken(scanned);
  const invitation = findInvitationByToken(token);

  if (!invitation) {
    return { outcome: 'not_found', message: 'This QR code does not match any invitation.' };
  }

  const now = Date.now();

  if (invitation.status === 'cancelled') {
    return { outcome: 'cancelled', message: 'This invitation has been cancelled.', invitation };
  }

  if (invitation.status === 'checked_out') {
    return {
      outcome: 'already_completed',
      message: 'This visit is already complete — the visitor has checked out.',
      invitation,
    };
  }

  if (invitation.status === 'checked_in') {
    return {
      outcome: 'valid_for_check_out',
      message: 'Visitor is currently checked in. Ready to check out.',
      invitation,
    };
  }

  if (invitation.status === 'expired' || now > new Date(invitation.valid_until).getTime()) {
    return { outcome: 'expired', message: 'This invitation has expired.', invitation };
  }

  if (now < new Date(invitation.valid_from).getTime()) {
    return {
      outcome: 'not_yet_valid',
      message: 'This invitation is not valid yet. Please check the visit date.',
      invitation,
    };
  }

  return { outcome: 'valid_for_check_in', message: 'Invitation verified. Ready to check in.', invitation };
}

export function checkIn(invitationId: number, officer: SessionUser): InvitationDetailRow {
  const invitation = findInvitationById(invitationId);
  if (!invitation) throw notFound('Invitation not found');
  if (invitation.status === 'cancelled') throw conflict('This invitation has been cancelled.');
  if (invitation.status === 'checked_in') throw conflict('This visitor is already checked in.');
  if (invitation.status === 'checked_out') throw conflict('This visit has already been completed.');
  if (invitation.status === 'expired') throw conflict('This invitation has expired.');
  if (Date.now() < new Date(invitation.valid_from).getTime()) {
    throw conflict('This invitation is not valid yet.');
  }

  return transaction(() => {
    const timestamp = nowIso();
    run(
      `INSERT INTO visit_logs
         (invitation_id, visitor_id, checked_in_by, check_in_time, status, created_at)
       VALUES (?, ?, ?, ?, 'checked_in', ?)`,
      [invitation.id, invitation.visitor_id, officer.id, timestamp, timestamp],
    );
    run(`UPDATE invitations SET status = 'checked_in' WHERE id = ?`, [invitation.id]);
    return findInvitationById(invitation.id)!;
  });
}

export function checkOut(invitationId: number, officer: SessionUser): InvitationDetailRow {
  const invitation = findInvitationById(invitationId);
  if (!invitation) throw notFound('Invitation not found');
  if (invitation.status !== 'checked_in') {
    throw conflict('Only a checked-in visitor can be checked out.');
  }

  return transaction(() => {
    const timestamp = nowIso();
    run(
      `UPDATE visit_logs
          SET check_out_time = ?, checked_out_by = ?, status = 'checked_out'
        WHERE id = (SELECT id FROM visit_logs WHERE invitation_id = ? ORDER BY id DESC LIMIT 1)`,
      [timestamp, officer.id, invitation.id],
    );
    run(`UPDATE invitations SET status = 'checked_out' WHERE id = ?`, [invitation.id]);
    return findInvitationById(invitation.id)!;
  });
}

export function cancelInvitation(invitationId: number): InvitationDetailRow {
  const invitation = findInvitationById(invitationId);
  if (!invitation) throw notFound('Invitation not found');
  if (invitation.status === 'checked_in') {
    throw conflict('Check the visitor out before cancelling this invitation.');
  }
  run(`UPDATE invitations SET status = 'cancelled' WHERE id = ?`, [invitationId]);
  return findInvitationById(invitationId)!;
}

export function deleteInvitation(invitationId: number): void {
  const invitation = findInvitationById(invitationId);
  if (!invitation) throw notFound('Invitation not found');
  run('DELETE FROM invitations WHERE id = ?', [invitationId]);
}
