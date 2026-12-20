import { all, get } from '../db/connection.js';
import { expireOverdueInvitations } from './invitation.service.js';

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

/** Last N calendar days (UTC), oldest first — keeps the chart free of gaps. */
function lastDays(count: number): string[] {
  const days: string[] = [];
  const today = new Date();
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

/** Number of invitations currently holding a given status. */
function countBy(status: string): number {
  return get<{ c: number }>('SELECT COUNT(*) AS c FROM invitations WHERE status = ?', [status])?.c ?? 0;
}

export function getDashboardStats(): DashboardStats {
  expireOverdueInvitations();

  const totals = {
    invitations: get<{ c: number }>('SELECT COUNT(*) AS c FROM invitations')?.c ?? 0,
    visitors: get<{ c: number }>('SELECT COUNT(*) AS c FROM visitors')?.c ?? 0,
    pending: countBy('pending'),
    checkedIn: countBy('checked_in'),
    checkedOut: countBy('checked_out'),
    cancelled: countBy('cancelled'),
    expired: countBy('expired'),
  };

  const today = {
    invitations:
      get<{ c: number }>(
        `SELECT COUNT(*) AS c FROM invitations WHERE date(visit_date) = date('now')`,
      )?.c ?? 0,
    checkIns:
      get<{ c: number }>(
        `SELECT COUNT(*) AS c FROM visit_logs WHERE date(check_in_time) = date('now')`,
      )?.c ?? 0,
    checkOuts:
      get<{ c: number }>(
        `SELECT COUNT(*) AS c FROM visit_logs WHERE date(check_out_time) = date('now')`,
      )?.c ?? 0,
    currentlyInside: totals.checkedIn,
  };

  const statusBreakdown = all<{ status: string; count: number }>(
    `SELECT status, COUNT(*) AS count FROM invitations GROUP BY status ORDER BY count DESC`,
  );

  const days = lastDays(7);
  const invitationsPerDay = all<{ d: string; c: number }>(
    `SELECT date(visit_date) AS d, COUNT(*) AS c
       FROM invitations
      WHERE date(visit_date) >= date('now', '-6 days')
      GROUP BY d`,
  );
  const checkInsPerDay = all<{ d: string; c: number }>(
    `SELECT date(check_in_time) AS d, COUNT(*) AS c
       FROM visit_logs
      WHERE check_in_time IS NOT NULL AND date(check_in_time) >= date('now', '-6 days')
      GROUP BY d`,
  );

  const dailyTrend = days.map((date) => ({
    date,
    invitations: invitationsPerDay.find((r) => r.d === date)?.c ?? 0,
    checkIns: checkInsPerDay.find((r) => r.d === date)?.c ?? 0,
  }));

  const hourRows = all<{ h: string; c: number }>(
    `SELECT strftime('%H', check_in_time) AS h, COUNT(*) AS c
       FROM visit_logs
      WHERE check_in_time IS NOT NULL
      GROUP BY h`,
  );
  const peakHours = Array.from({ length: 24 }, (_, i) => {
    const hour = String(i).padStart(2, '0');
    return { hour: `${hour}:00`, checkIns: hourRows.find((r) => r.h === hour)?.c ?? 0 };
  }).filter((_, i) => i >= 6 && i <= 21); // office hours window

  const topOrganizations = all<{ organization: string; visits: number }>(
    `SELECT COALESCE(NULLIF(TRIM(v.organization), ''), 'Not specified') AS organization,
            COUNT(i.id) AS visits
       FROM invitations i
       JOIN visitors v ON v.id = i.visitor_id
      GROUP BY organization
      ORDER BY visits DESC
      LIMIT 5`,
  );

  const avgRow = get<{ avg: number | null }>(
    `SELECT AVG((julianday(check_out_time) - julianday(check_in_time)) * 24 * 60) AS avg
       FROM visit_logs
      WHERE check_in_time IS NOT NULL AND check_out_time IS NOT NULL`,
  );

  const recentVisits = all<{
    id: number;
    visitorName: string;
    organization: string | null;
    status: string;
    checkInTime: string | null;
    checkOutTime: string | null;
    visitDate: string;
  }>(
    `SELECT i.id            AS id,
            v.name          AS visitorName,
            v.organization  AS organization,
            i.status        AS status,
            l.check_in_time AS checkInTime,
            l.check_out_time AS checkOutTime,
            i.visit_date    AS visitDate
       FROM invitations i
       JOIN visitors v ON v.id = i.visitor_id
       LEFT JOIN visit_logs l
              ON l.id = (SELECT id FROM visit_logs WHERE invitation_id = i.id ORDER BY id DESC LIMIT 1)
      ORDER BY i.id DESC
      LIMIT 8`,
  );

  return {
    totals,
    today,
    statusBreakdown,
    dailyTrend,
    peakHours,
    topOrganizations,
    averageVisitMinutes: Math.round(avgRow?.avg ?? 0),
    recentVisits,
  };
}
