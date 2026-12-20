import bcrypt from 'bcryptjs';
import { all, get, nowIso, run, transaction } from './connection.js';
import { dayBounds, generateQrToken } from '../services/invitation.service.js';
import type { InvitationStatus } from '../types/domain.js';

/* -------------------------------------------------------------------------- */
/* Default staff accounts                                                      */
/* -------------------------------------------------------------------------- */

export const DEFAULT_ACCOUNTS = [
  {
    name: 'Administrator',
    email: 'admin',
    password: 'admin',
    role: 'admin' as const,
  },
];

/* -------------------------------------------------------------------------- */
/* Sample data                                                                 */
/* -------------------------------------------------------------------------- */

interface SeedVisitor {
  name: string;
  phone: string;
  email: string;
  organization: string;
}

const SAMPLE_VISITORS: SeedVisitor[] = [
  { name: 'Ahmed Al Rashdi', phone: '+968 9123 4567', email: 'ahmed.rashdi@omantel.om', organization: 'Omantel' },
  { name: 'Fatma Al Zadjali', phone: '+968 9234 5678', email: 'f.zadjali@bankmuscat.com', organization: 'Bank Muscat' },
  { name: 'Khalid Al Balushi', phone: '+968 9345 6789', email: 'khalid.b@pdo.co.om', organization: 'Petroleum Development Oman' },
  { name: 'Aisha Al Habsi', phone: '+968 9456 7890', email: 'aisha.habsi@squ.edu.om', organization: 'Sultan Qaboos University' },
  { name: 'Yousuf Al Kindi', phone: '+968 9567 8901', email: 'y.kindi@ooredoo.om', organization: 'Ooredoo Oman' },
  { name: 'Maryam Al Saidi', phone: '+968 9678 9012', email: 'maryam.saidi@moh.gov.om', organization: 'Ministry of Health' },
  { name: 'Hamed Al Amri', phone: '+968 9789 0123', email: 'hamed.amri@nama.om', organization: 'Nama Group' },
  { name: 'Laila Al Farsi', phone: '+968 9890 1234', email: 'laila.farsi@asyad.om', organization: 'Asyad Group' },
];

interface SeedInvitation {
  visitorIndex: number;
  purpose: string;
  hostName: string;
  department: string;
  /** Offset in days from today: -3 = three days ago, 1 = tomorrow. */
  dayOffset: number;
  status: InvitationStatus;
  checkInHour?: number;
  visitMinutes?: number;
}

const SAMPLE_INVITATIONS: SeedInvitation[] = [
  { visitorIndex: 0, purpose: 'Network infrastructure review meeting', hostName: 'Dr. Salma Al Riyami', department: 'IT Department', dayOffset: -5, status: 'checked_out', checkInHour: 9, visitMinutes: 95 },
  { visitorIndex: 1, purpose: 'Corporate account presentation', hostName: 'Mr. Nasser Al Wahaibi', department: 'Finance', dayOffset: -5, status: 'checked_out', checkInHour: 11, visitMinutes: 60 },
  { visitorIndex: 2, purpose: 'Health and safety audit', hostName: 'Eng. Hilal Al Mahrouqi', department: 'Operations', dayOffset: -4, status: 'checked_out', checkInHour: 8, visitMinutes: 180 },
  { visitorIndex: 3, purpose: 'Research collaboration discussion', hostName: 'Dr. Salma Al Riyami', department: 'Academic Affairs', dayOffset: -3, status: 'checked_out', checkInHour: 10, visitMinutes: 75 },
  { visitorIndex: 4, purpose: 'Service contract renewal', hostName: 'Mr. Nasser Al Wahaibi', department: 'Procurement', dayOffset: -3, status: 'expired' },
  { visitorIndex: 5, purpose: 'Health awareness campaign planning', hostName: 'Ms. Huda Al Lawati', department: 'Student Affairs', dayOffset: -2, status: 'checked_out', checkInHour: 13, visitMinutes: 50 },
  { visitorIndex: 6, purpose: 'Electrical maintenance inspection', hostName: 'Eng. Hilal Al Mahrouqi', department: 'Facilities', dayOffset: -2, status: 'checked_out', checkInHour: 15, visitMinutes: 120 },
  { visitorIndex: 7, purpose: 'Logistics partnership meeting', hostName: 'Mr. Nasser Al Wahaibi', department: 'Administration', dayOffset: -1, status: 'checked_out', checkInHour: 9, visitMinutes: 85 },
  { visitorIndex: 0, purpose: 'Follow-up on fibre installation', hostName: 'Dr. Salma Al Riyami', department: 'IT Department', dayOffset: -1, status: 'cancelled' },
  { visitorIndex: 2, purpose: 'Quarterly supplier review', hostName: 'Ms. Huda Al Lawati', department: 'Procurement', dayOffset: 0, status: 'checked_in', checkInHour: 9 },
  { visitorIndex: 3, purpose: 'Guest lecture on cyber security', hostName: 'Dr. Salma Al Riyami', department: 'Academic Affairs', dayOffset: 0, status: 'checked_out', checkInHour: 8, visitMinutes: 110 },
  { visitorIndex: 5, purpose: 'Vaccination drive coordination', hostName: 'Ms. Huda Al Lawati', department: 'Student Affairs', dayOffset: 0, status: 'pending' },
  { visitorIndex: 1, purpose: 'Payroll system demonstration', hostName: 'Mr. Nasser Al Wahaibi', department: 'Finance', dayOffset: 0, status: 'pending' },
  { visitorIndex: 4, purpose: 'Annual maintenance agreement signing', hostName: 'Eng. Hilal Al Mahrouqi', department: 'Facilities', dayOffset: 1, status: 'pending' },
  { visitorIndex: 7, purpose: 'Campus expansion site survey', hostName: 'Eng. Hilal Al Mahrouqi', department: 'Operations', dayOffset: 2, status: 'pending' },
];

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

function dateForOffset(offset: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset));
}

function isoDay(offset: number): string {
  return dateForOffset(offset).toISOString().slice(0, 10);
}

function isoAt(offset: number, hour: number, minute = 0): string {
  const base = dateForOffset(offset);
  base.setUTCHours(hour, minute, 0, 0);
  return base.toISOString();
}

/* -------------------------------------------------------------------------- */
/* Seeding                                                                     */
/* -------------------------------------------------------------------------- */

function seedUsers(): void {
  for (const account of DEFAULT_ACCOUNTS) {
    const exists = get('SELECT id FROM users WHERE email = ? COLLATE NOCASE', [account.email]);
    if (exists) continue;
    run(
      'INSERT INTO users (name, email, password_hash, role, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)',
      [account.name, account.email, bcrypt.hashSync(account.password, 12), account.role, nowIso()],
    );
  }
}

function seedSampleData(): void {
  const admin = get<{ id: number }>(`SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1`);
  if (!admin) return;
  const officer = get<{ id: number }>(`SELECT id FROM users WHERE role = 'security' ORDER BY id LIMIT 1`) ?? admin;

  const visitorIds: number[] = [];
  for (const visitor of SAMPLE_VISITORS) {
    const existing = get<{ id: number }>('SELECT id FROM visitors WHERE phone = ?', [visitor.phone]);
    if (existing) {
      visitorIds.push(existing.id);
      continue;
    }
    const created = run(
      'INSERT INTO visitors (name, phone, email, organization, created_at) VALUES (?, ?, ?, ?, ?)',
      [visitor.name, visitor.phone, visitor.email, visitor.organization, nowIso()],
    );
    visitorIds.push(created.lastInsertRowid);
  }

  for (const sample of SAMPLE_INVITATIONS) {
    const visitorId = visitorIds[sample.visitorIndex];
    const visitDate = isoDay(sample.dayOffset);
    const bounds = dayBounds(visitDate);

    const invitation = run(
      `INSERT INTO invitations
         (visitor_id, created_by, purpose, host_name, department,
          visit_date, valid_from, valid_until, qr_token, status, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        visitorId,
        admin.id,
        sample.purpose,
        sample.hostName,
        sample.department,
        visitDate,
        bounds.start,
        bounds.end,
        generateQrToken(),
        sample.status,
        null,
        isoAt(sample.dayOffset - 1, 12),
      ],
    );

    if (sample.status === 'checked_in' || sample.status === 'checked_out') {
      const checkIn = isoAt(sample.dayOffset, sample.checkInHour ?? 9, 15);
      const checkOut =
        sample.status === 'checked_out'
          ? new Date(new Date(checkIn).getTime() + (sample.visitMinutes ?? 60) * 60_000).toISOString()
          : null;

      run(
        `INSERT INTO visit_logs
           (invitation_id, visitor_id, checked_in_by, checked_out_by, check_in_time, check_out_time, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invitation.lastInsertRowid,
          visitorId,
          officer.id,
          checkOut ? officer.id : null,
          checkIn,
          checkOut,
          sample.status === 'checked_out' ? 'checked_out' : 'checked_in',
          checkIn,
        ],
      );
    }
  }

  run(
    `INSERT INTO activity_logs (user_id, actor, action, entity, entity_id, details, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [admin.id, 'System', 'DATABASE_SEEDED', 'system', null, 'Demonstration data created', '127.0.0.1', nowIso()],
  );
}

/** Seeds only when the database has no user accounts yet. */
export function ensureSeeded(): void {
  const userCount = get<{ c: number }>('SELECT COUNT(*) AS c FROM users')?.c ?? 0;
  if (userCount > 0) return;

  transaction(() => {
    seedUsers();
    seedSampleData();
  });

  console.log('[seed] Database initialised with default accounts and sample visitor records.');
}

/** Forced re-seed used by `npm run seed`. */
export function seedNow(): void {
  transaction(() => {
    seedUsers();
    const invitationCount = get<{ c: number }>('SELECT COUNT(*) AS c FROM invitations')?.c ?? 0;
    if (invitationCount === 0) seedSampleData();
  });

  const users = all<{ email: string; role: string }>('SELECT email, role FROM users ORDER BY role');
  console.log('[seed] Accounts available:');
  for (const user of users) console.log(`  - ${user.role.padEnd(8)} ${user.email}`);
  console.log('[seed] Default login: admin / admin');
}

// Allow `tsx src/db/seed.ts` to run the seeder directly.
if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('db/seed.ts')) {
  seedNow();
}
