import { useEffect, useState } from 'react';
import type { ComponentType } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  IconGauge,
  IconHistory,
  IconKey,
  IconList,
  IconLogout,
  IconMenu,
  IconQr,
  IconScan,
  IconUserCog,
  IconUserPlus,
  IconUsers,
} from './Icons';
import { Button } from './ui';

interface NavItem {
  to: string;
  label: string;
  Icon: ComponentType<{ size?: number }>;
  roles: Array<'admin' | 'security'>;
  section: string;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', Icon: IconGauge, roles: ['admin'], section: 'Overview' },
  { to: '/invitations/new', label: 'New invitation', Icon: IconUserPlus, roles: ['admin'], section: 'Visitors' },
  { to: '/invitations', label: 'Visitors & logs', Icon: IconList, roles: ['admin', 'security'], section: 'Visitors' },
  { to: '/visitors', label: 'Directory', Icon: IconUsers, roles: ['admin'], section: 'Visitors' },
  { to: '/scanner', label: 'Scanner', Icon: IconScan, roles: ['admin', 'security'], section: 'Entrance' },
  { to: '/activity', label: 'Activity log', Icon: IconHistory, roles: ['admin'], section: 'Administration' },
  { to: '/staff', label: 'Staff accounts', Icon: IconKey, roles: ['admin'], section: 'Administration' },
];

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/invitations': 'Visitors & logs',
  '/invitations/new': 'New invitation',
  '/visitors': 'Visitor directory',
  '/scanner': 'Entrance scanner',
  '/activity': 'Activity log',
  '/staff': 'Staff accounts',
  '/account': 'My account',
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** Persistent shell: sidebar navigation, top bar and the routed page body. */
export function AppLayout() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Reception staff work to the clock; the header carries the current time so
  // check-in decisions do not depend on glancing at the taskbar.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!user) return null;

  const visible = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const sections = Array.from(new Set(visible.map((item) => item.section)));

  const heading =
    PAGE_TITLES[location.pathname] ??
    (location.pathname.startsWith('/invitations/') ? 'Invitation record' : 'Visitor record');

  async function handleLogout() {
    await logout();
    toast.info('Signed out.');
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      {menuOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside className={`sidebar ${menuOpen ? 'is-open' : ''}`}>
        <div className="sidebar__brand">
          <span className="sidebar__logo">
            <IconQr size={16} />
          </span>
          <div style={{ minWidth: 0 }}>
            <p className="sidebar__title">Visitor Portal</p>
            <p className="sidebar__subtitle">Visitor management</p>
          </div>
        </div>

        <nav className="sidebar__nav" aria-label="Main navigation">
          {sections.map((section) => (
            <div className="sidebar__group" key={section}>
              <p className="sidebar__section-label">{section}</p>
              {visible
                .filter((item) => item.section === section)
                .map(({ to, label, Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/invitations'}
                    className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}
                  >
                    <span className="nav-link__icon">
                      <Icon size={17} />
                    </span>
                    {label}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>

        <div className="sidebar__footer">
          <div className="user-chip">
            <span className="avatar">{initials(user.name)}</span>
            <div style={{ minWidth: 0 }}>
              <p className="user-chip__name truncate">{user.name}</p>
              <p className="user-chip__role">
                {user.role === 'admin' ? 'Administrator' : 'Security Personnel'}
              </p>
            </div>
          </div>
          <div className="row" style={{ gap: 'var(--space-1)' }}>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => navigate('/account')}
              icon={<IconUserCog size={15} />}
              block
            >
              Account
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleLogout}
              icon={<IconLogout size={15} />}
              block
            >
              Sign out
            </Button>
          </div>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <button
            className="topbar__menu"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
          >
            <IconMenu size={18} />
          </button>
          <h1 className="topbar__heading">{heading}</h1>
          <div className="spacer" />
          <span className="topbar__clock">
            {now.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' })}
            {' · '}
            {now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })}
          </span>
        </header>

        <main id="main-content" className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
