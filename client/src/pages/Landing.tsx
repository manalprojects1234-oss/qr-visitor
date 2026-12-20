import { Link, Navigate } from 'react-router-dom';
import { IconLogIn, IconQr } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import '../styles/pages/landing.css';

/**
 * Public landing page ("Landing / Public Pages" in the system design).
 *
 * The content is limited to what the system documentation defines: the process
 * flow of Chapter 4 and the role responsibilities of the Use Case Diagram.
 */

const STEPS = [
  {
    who: 'Administrator',
    title: 'Create invitation',
    desc: 'Visitor and visit details are recorded before the visitor arrives.',
  },
  {
    who: 'System',
    title: 'Generate QR code',
    desc: 'A unique QR code is generated for the invitation.',
  },
  {
    who: 'Visitor',
    title: 'Present the invitation',
    desc: 'The visitor opens the invitation link and shows the QR code at the entrance.',
  },
  {
    who: 'Security Personnel',
    title: 'Scan and verify',
    desc: 'The code is read with the device camera and the invitation is verified.',
  },
  {
    who: 'Security Personnel',
    title: 'Check-in and check-out',
    desc: 'Arrival and departure times are recorded and the visit status is updated.',
  },
  {
    who: 'Administrator',
    title: 'Visitors and logs',
    desc: 'Records are searched, reviewed on the dashboard and exported to CSV.',
  },
];

const ROLES = [
  {
    role: 'Administrator',
    duties:
      'Manages invitations, visitor logs, dashboard data and the CSV export.',
  },
  {
    role: 'Security Personnel',
    duties: 'Scans and verifies QR codes, and checks visitors in and out.',
  },
  {
    role: 'Visitor',
    duties: 'Receives the invitation and presents the QR code for verification.',
  },
];

export function Landing() {
  const { user } = useAuth();

  // Signed-in staff should never see the public page.
  if (user) return <Navigate to={user.role === 'admin' ? '/dashboard' : '/scanner'} replace />;

  return (
    <div className="landing">
      <nav className="landing__nav">
        <div className="landing__nav-inner">
          <div className="landing__brand">
            <span className="landing__brand-mark">
              <IconQr size={17} />
            </span>
            <div>
              <p className="landing__brand-name">QR Code Visitor Invitation Portal</p>
            </div>
          </div>
          <div className="spacer" />
          <Link className="btn btn--primary btn--sm" to="/login">
            <IconLogIn size={15} />
            Staff sign in
          </Link>
        </div>
      </nav>

      <header className="landing__hero">
        <div className="landing__inner">
          <h1 className="landing__title">
            Digital visitor invitations, verified at the entrance.
          </h1>
          <p className="landing__lead">
            A web-based system for issuing visitor invitations with QR codes, verifying them at the
            entrance, and recording visitor check-in and check-out.
          </p>
          <div className="landing__cta">
            <Link className="btn btn--primary btn--lg" to="/login">
              <IconLogIn size={16} />
              Sign in
            </Link>
          </div>
          <p className="landing__cta-note">
            Accounts are issued by the administrator. Visitors do not sign in — they open the
            invitation link sent to them.
          </p>
        </div>
      </header>

      <section className="landing__section">
        <div className="landing__inner">
          <h2 className="landing__section-title">Visit process</h2>

          <div className="landing__steps">
            {STEPS.map((step, index) => (
              <div className="landing__step" key={step.title}>
                <span className="landing__step-num">{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <p className="landing__step-title">{step.title}</p>
                  <p className="landing__step-who">{step.who}</p>
                </div>
                <p className="landing__step-desc">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="landing__section">
        <div className="landing__inner">
          <h2 className="landing__section-title">System roles</h2>

          <div className="landing__table">
            <table>
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Responsibilities</th>
                </tr>
              </thead>
              <tbody>
                {ROLES.map((row) => (
                  <tr key={row.role}>
                    <td>{row.role}</td>
                    <td>{row.duties}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <footer className="landing__footer">
        <div className="landing__inner landing__footer-grid">
          <p>QR Code Visitor Invitation Portal</p>
        </div>
      </footer>
    </div>
  );
}
