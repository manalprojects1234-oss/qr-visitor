import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function NotFound() {
  const { user } = useAuth();
  const home = user ? (user.role === 'admin' ? '/dashboard' : '/scanner') : '/';

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div className="text-center">
        <p
          style={{
            fontSize: '0.6875rem',
            fontWeight: 600,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'var(--ink-400)',
            marginBottom: 6,
          }}
        >
          Error 404
        </p>
        <h1 style={{ marginBottom: 6 }}>Page not found</h1>
        <p className="text-muted text-small" style={{ marginBottom: 20 }}>
          That address does not exist in the portal.
        </p>
        <Link className="btn btn--primary" to={home}>
          Back to the portal
        </Link>
      </div>
    </div>
  );
}
