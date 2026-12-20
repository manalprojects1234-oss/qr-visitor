# QR Code Visitor Invitation Portal

A complete, working visitor-management web application: an administrator creates a
digital visitor invitation, the system generates a unique QR code, security
personnel scan and verify it at the entrance with the browser camera, and the
visitor's check-in / check-out is recorded into a searchable log with dashboard
statistics and CSV export.

---

## 1. Quick start

Requirements: **Node.js 22 or newer** (tested on Node 24) and npm. Nothing else —
no database server, no native build tools.

```bash
cd qr-visitor-portal
npm run install:all
npm run dev
```

Then open **http://localhost:5173**.

| Role | Username | Password |
| --- | --- | --- |
| Administrator | `admin` | `admin` |

Security Personnel accounts are created by the administrator from **Staff**.

The database file is created and seeded automatically on first start with sample
visitors, invitations and visit logs so the dashboard has data to display.

### Other commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the API (port 4000) and the SPA (port 5173) together |
| `npm run dev:server` | API only |
| `npm run dev:client` | SPA only |
| `npm run build` | Compiles the API to `server/dist` and the SPA to `client/dist` |
| `npm start` | Runs the production build — the API also serves the SPA on port 4000 |
| `npm run seed` | Re-seeds default accounts / sample data if missing |
| `npm run reset` | Deletes the database so the next start rebuilds it |
| `npm run lint` | Runs oxlint over both packages (correctness, accessibility, performance) |
| `npm run typecheck` | Runs the TypeScript compiler over both packages without emitting |

---

## 2. What the system does

```
Administrator logs in
      ↓
Create Invitation  →  unique QR code generated  →  link sent to the visitor
      ↓
Visitor arrives and presents the QR code
      ↓
Security scans it  →  invitation verified  →  Check-In recorded
      ↓
Visitor leaves     →  scanned again        →  Check-Out recorded
      ↓
Visitors & Logs  →  search / filter / sort  →  Dashboard statistics  →  CSV export
```

### Pages

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Landing page describing the portal |
| `/login` | Public | Staff authentication |
| `/pass/:token` | Public | The visitor's own pass (no login — visitors are not users) |
| `/dashboard` | Admin | Statistics, trends, peak hours, recent activity |
| `/invitations/new` | Admin | Create Invitation + QR generation |
| `/invitations` | Admin + Security | Visitors & Logs (search, filter, sort, export) |
| `/invitations/:id` | Admin + Security | Invitation details, QR code, visit timeline |
| `/visitors` | Admin | Visitor directory |
| `/visitors/:id` | Admin | One visitor's complete visit history |
| `/scanner` | Admin + Security | Browser-camera QR verification and check-in/out |
| `/activity` | Admin | Audit log of logins, scans and status changes |
| `/staff` | Admin | Create and disable staff accounts |
| `/account` | Any signed-in user | Profile and password change |

### Role-Based Access Control

| Capability | Administrator | Security Personnel |
| --- | :---: | :---: |
| Create invitations / generate QR | ✔ | ✘ |
| Dashboard statistics | ✔ | ✘ |
| Full visitor history, search, filter, sort | ✔ | ✘ |
| CSV export | ✔ | ✘ |
| Visitor directory | ✔ | ✘ |
| Staff accounts and audit log | ✔ | ✘ |
| Scan and verify QR codes | ✔ | ✔ |
| Check-in / check-out | ✔ | ✔ |
| Visitor list | Everything | Pending and on-site only |

RBAC is enforced **twice**: `<ProtectedRoute roles={[...]}>` hides the interface,
and `requireRole(...)` on the API rejects the request. The client guard is
convenience; the server guard is the security boundary.

---

## 3. Architecture

```
qr-visitor-portal/
├── server/                      Express + TypeScript API
│   ├── data/                    SQLite database file (auto-created)
│   └── src/
│       ├── config.ts            Environment configuration
│       ├── app.ts               Express app, middleware chain, static SPA
│       ├── index.ts             Server bootstrap and graceful shutdown
│       ├── db/
│       │   ├── schema.ts        Table definitions (users, visitors,
│       │   │                    invitations, visit_logs, activity_logs)
│       │   ├── connection.ts    Shared connection + run/get/all/transaction
│       │   ├── seed.ts          Default accounts and demonstration data
│       │   └── reset.ts         Deletes the database file
│       ├── middleware/          auth (JWT + RBAC), csrf, validate, errors
│       ├── routes/              auth, invitations, scan, dashboard,
│       │                        visitors, users, public
│       ├── services/            invitation, dashboard, activity log
│       └── utils/               http errors, CSV writer, serializers
├── client/                      React + TypeScript + Vite SPA
│   ├── public/favicon.svg
│   └── src/
│       ├── main.tsx             Entry point
│       ├── App.tsx              Route map
│       ├── api/client.ts        fetch wrapper (cookies + CSRF + errors)
│       ├── context/             AuthContext, ToastContext
│       ├── components/          AppLayout, ProtectedRoute, QrCode, ui.tsx
│       ├── hooks/               useDebounced
│       ├── pages/               One file per screen
│       ├── styles/              base.css, operate.css, styles/pages/*.css
│       └── utils/format.ts      Shared date / duration formatting
└── tests/api-tests.ps1          Automated end-to-end API test suite
```

### Technology

| Layer | Technology | Why |
| --- | --- | --- |
| UI | React 18 + TypeScript | Reusable components, static type checking |
| Build | Vite 6 | Fast dev server, optimised production build |
| Styling | Plain organised CSS | `base.css` (tokens/reset), `operate.css` (components), one file per page |
| Icons | Hand-drawn inline SVG (`components/Icons.tsx`) | One 1.6px stroke grid, no icon package, no unicode glyphs |
| QR generation | `qrcode` | Renders the invitation code onto a canvas |
| QR scanning | `html5-qrcode` | Reads codes from the browser camera — no native app |
| Charts | `recharts` | Dashboard area, pie and bar charts |
| Animation | `framer-motion` | Used in exactly two places — the confirmation dialog and the scanner's result banner — where motion signals a state change |
| Routing | `react-router-dom` | SPA routing with guarded routes |
| API | Express 4 + TypeScript | Small, well-understood HTTP layer |
| Database | SQLite via Node's built-in `node:sqlite` | Real relational storage with **zero** install or native compilation |
| Auth | `jsonwebtoken` + `bcryptjs` | Signed session token, hashed passwords (cost 12) |
| Validation | `zod` | Every request body and query string is schema-validated |

> **Why `node:sqlite`?** It ships inside Node itself, so the whole project runs
> from `npm install` on any machine — no MySQL/PostgreSQL server to install and
> no C++ build toolchain, which is what usually breaks a project demonstration.

### Data model

```
users (id, name, email, password_hash, role, is_active, created_at)
   │ creates
   ▼
invitations (id, visitor_id, created_by, purpose, host_name, department,
             visit_date, valid_from, valid_until, qr_token, status, notes)
   ▲                                   │
   │ belongs to                        │ produces
visitors (id, name, phone, email, organization)
                                       ▼
visit_logs (id, invitation_id, visitor_id, checked_in_by, checked_out_by,
            check_in_time, check_out_time, status)

activity_logs (id, user_id, actor, action, entity, entity_id, details,
               ip_address, created_at)
```

Invitation status: `pending → checked_in → checked_out`, plus `cancelled` and
`expired`. Any pending invitation past its `valid_until` is automatically moved
to `expired` before every read, so the scanner and the logs never disagree.

---

## 4. Security

| Control | Implementation |
| --- | --- |
| Password storage | bcrypt, cost factor 12 — plaintext is never stored |
| Session | JWT in an **HttpOnly** cookie, so page JavaScript cannot read it (OWASP) |
| CSRF | Double-submit cookie; every non-GET request must echo `x-csrf-token`. `/login` is protected too, using a pre-session token from `GET /api/auth/csrf` |
| RBAC | `requireRole()` on the API + `<ProtectedRoute>` in the SPA |
| Input validation | Zod schemas on every body and query string |
| SQL injection | Every query uses bound parameters; sort columns come from an allow-list |
| Rate limiting | 10 login attempts / 15 min per IP; 60 pass lookups / 5 min |
| Account enumeration | Wrong email and wrong password return the identical message |
| QR token strength | 128 bits of `crypto.randomBytes` — not guessable, not sequential |
| Security headers | Helmet, with a strict Content-Security-Policy in production |
| Audit trail | Logins (success and failure), scans, check-in/out, exports, account changes |
| Transport | Set `COOKIE_SECURE=true` and terminate TLS in front of the API |

**Known limitation, by design:** a QR code proves the *invitation* is genuine, not
that the person holding it is the invited visitor. Photo ID or document
verification would be needed to close that gap — this is discussed in Chapter 5
of the report as a limitation and in Chapter 6 as future work.

---

## 5. Configuration

Copy `server/.env.example` to `server/.env` and adjust:

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `4000` | API port |
| `NODE_ENV` | `development` | `production` enables CSP and strict secret checking |
| `CLIENT_ORIGIN` | `http://localhost:5173` | CORS origin **and** the base of the URL inside each QR code |
| `JWT_SECRET` | dev placeholder | Must be a long random string in production (the server refuses to start otherwise) |
| `SESSION_HOURS` | `8` | Session lifetime |
| `DATABASE_FILE` | `data/visitor-portal.db` | SQLite file location |
| `COOKIE_SECURE` | `false` | Set to `true` when served over HTTPS |

---

## 6. Testing

```bash
npm run dev                                                   # in one terminal
powershell -ExecutionPolicy Bypass -File tests\api-tests.ps1  # in another
```

34 automated checks cover the full workflow — authentication, CSRF, RBAC,
invitation creation, QR generation, valid/invalid/expired/cancelled scans,
check-in, duplicate-check-in rejection, check-out, search, filtering, sorting,
CSV export, dashboard statistics and the audit log. The `TC…` labels match the
manual test cases in Appendix C of the report.

Static checks — both must be clean before a release:

```bash
npm run typecheck
```

```bash
npm run lint
```

`oxlint` is configured per package in `.oxlintrc.json`, with the correctness,
accessibility, performance and suspicious rule sets enabled.

---

## 7. Using the QR scanner

Browsers only grant camera access on **HTTPS** or on **localhost**. During
development:

- On the same computer: open `http://localhost:5173/scanner` — the camera works.
- From a phone: `npm run dev` also prints a `Network:` address, but a phone
  browser will refuse the camera over plain HTTP. Either serve the built app
  behind HTTPS, or use the **Manual entry** box on the scanner page, which
  accepts the invitation token or the full pass link and follows exactly the
  same verification path.

---

## 8. Deployment

```bash
npm run build
```

Then set `NODE_ENV=production`, a strong `JWT_SECRET`, `COOKIE_SECURE=true` and a
`CLIENT_ORIGIN` matching your public HTTPS address, and run `npm start`. The API
serves the compiled SPA from `client/dist`, so the whole portal runs on a single
origin behind one certificate. Deep links such as `/dashboard` and `/pass/:token`
fall back to `index.html`.

Back up `server/data/visitor-portal.db` — it holds every visitor record.
