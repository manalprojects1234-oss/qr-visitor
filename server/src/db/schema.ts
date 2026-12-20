/**
 * Logical data structure of the QR Code Visitor Invitation Portal.
 *
 * Four core entities (User, Visitor, Invitation, Visit Log) plus an
 * `activity_logs` table that satisfies the auditing requirement from the
 * security requirements table in Chapter 3.
 *
 * The schema is kept in TypeScript (rather than a .sql file) so that the
 * compiled `dist/` build never depends on copying loose assets.
 */
export const SCHEMA_SQL = /* sql */ `
PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- USERS: authenticated Administrator / Security Personnel accounts
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT    NOT NULL,
  email          TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash  TEXT    NOT NULL,
  role           TEXT    NOT NULL CHECK (role IN ('admin', 'security')),
  is_active      INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT    NOT NULL
);

-- ---------------------------------------------------------------------------
-- VISITORS: people invited to the premises (no login account)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS visitors (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  phone         TEXT    NOT NULL,
  email         TEXT,
  organization  TEXT,
  created_at    TEXT    NOT NULL
);

-- ---------------------------------------------------------------------------
-- INVITATIONS: an authorised visit, carrying the unique QR token
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invitations (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  visitor_id   INTEGER NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  created_by   INTEGER NOT NULL REFERENCES users(id),
  purpose      TEXT    NOT NULL,
  host_name    TEXT,
  department   TEXT,
  visit_date   TEXT    NOT NULL,
  valid_from   TEXT    NOT NULL,
  valid_until  TEXT    NOT NULL,
  qr_token     TEXT    NOT NULL UNIQUE,
  status       TEXT    NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'checked_in', 'checked_out', 'cancelled', 'expired')),
  notes        TEXT,
  created_at   TEXT    NOT NULL
);

-- ---------------------------------------------------------------------------
-- VISIT LOGS: the operational record of arrival / departure
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS visit_logs (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  invitation_id   INTEGER NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
  visitor_id      INTEGER NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  checked_in_by   INTEGER REFERENCES users(id),
  checked_out_by  INTEGER REFERENCES users(id),
  check_in_time   TEXT,
  check_out_time  TEXT,
  status          TEXT    NOT NULL DEFAULT 'checked_in'
                    CHECK (status IN ('checked_in', 'checked_out')),
  created_at      TEXT    NOT NULL
);

-- ---------------------------------------------------------------------------
-- ACTIVITY LOGS: audit trail for logins, scans and status changes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS activity_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor       TEXT,
  action      TEXT    NOT NULL,
  entity      TEXT,
  entity_id   INTEGER,
  details     TEXT,
  ip_address  TEXT,
  created_at  TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_invitations_status     ON invitations(status);
CREATE INDEX IF NOT EXISTS idx_invitations_visit_date ON invitations(visit_date);
CREATE INDEX IF NOT EXISTS idx_invitations_visitor    ON invitations(visitor_id);
CREATE INDEX IF NOT EXISTS idx_invitations_token      ON invitations(qr_token);
CREATE INDEX IF NOT EXISTS idx_visit_logs_invitation  ON visit_logs(invitation_id);
CREATE INDEX IF NOT EXISTS idx_visit_logs_visitor     ON visit_logs(visitor_id);
CREATE INDEX IF NOT EXISTS idx_activity_created       ON activity_logs(created_at);
`;
