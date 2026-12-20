import { all, nowIso, run } from '../db/connection.js';
import type { SessionUser } from '../types/domain.js';

export interface ActivityLogEntry {
  id: number;
  user_id: number | null;
  actor: string | null;
  action: string;
  entity: string | null;
  entity_id: number | null;
  details: string | null;
  ip_address: string | null;
  created_at: string;
}

/**
 * Append an audit record. Required by the "Activity Logging" functional
 * requirement: every login, scan and visitor-status change is recorded.
 */
export function recordActivity(input: {
  user?: SessionUser | null;
  actorLabel?: string;
  action: string;
  entity?: string;
  entityId?: number;
  details?: string;
  ip?: string;
}): void {
  run(
    `INSERT INTO activity_logs (user_id, actor, action, entity, entity_id, details, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.user?.id ?? null,
      input.actorLabel ?? input.user?.name ?? 'anonymous',
      input.action,
      input.entity ?? null,
      input.entityId ?? null,
      input.details ?? null,
      input.ip ?? null,
      nowIso(),
    ],
  );
}

export function listActivity(limit = 100): ActivityLogEntry[] {
  return all<ActivityLogEntry>(
    `SELECT * FROM activity_logs ORDER BY datetime(created_at) DESC, id DESC LIMIT ?`,
    [limit],
  );
}
