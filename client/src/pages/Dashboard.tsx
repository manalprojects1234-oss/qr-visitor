import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import {
  IconBuilding,
  IconCalendar,
  IconCheck,
  IconClock,
  IconDot,
  IconUsers,
} from '../components/Icons';
import { Alert, Card, EmptyState, Spinner, Stat, StatusBadge } from '../components/ui';
import { formatDate, formatDuration, formatTime } from '../utils/format';
import type { DashboardStats } from '../types';
import '../styles/pages/dashboard.css';

/** Muted, print-safe series colours — no neon, no gradients. */
const STATUS_COLORS: Record<string, string> = {
  pending: '#b8860f',
  checked_in: '#2c7a46',
  checked_out: '#3b6a9c',
  cancelled: '#b03a31',
  expired: '#9aa5b2',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  checked_in: 'On site',
  checked_out: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

interface TooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      {label && <p className="chart-tooltip__label">{label}</p>}
      {payload.map((entry) => (
        <div className="chart-tooltip__row" key={entry.name ?? String(entry.value)}>
          <span
            className="legend__swatch"
            style={{ background: entry.color ?? '#2d5f8e' }}
            aria-hidden="true"
          />
          <span>
            {entry.name}: <strong>{entry.value}</strong>
          </span>
        </div>
      ))}
    </div>
  );
}

export function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    api
      .get<{ stats: DashboardStats }>('/dashboard/stats', controller.signal)
      .then((data) => setStats(data.stats))
      .catch((err: Error) => {
        if (err.name !== 'AbortError') setError(err.message);
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  if (loading) return <Spinner label="Loading dashboard statistics…" />;
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!stats) return null;

  const trendData = stats.dailyTrend.map((point) => ({
    ...point,
    label: new Date(point.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
  }));

  const pieData = stats.statusBreakdown.map((slice) => ({
    name: STATUS_LABELS[slice.status] ?? slice.status,
    value: slice.count,
    key: slice.status,
  }));

  const maxOrgVisits = Math.max(1, ...stats.topOrganizations.map((org) => org.visits));

  return (
    <div className="stack">
      <header className="page__header">
        <h1>Visitor overview</h1>
        <p className="page__description">
          Current presence on site, today's traffic and the last seven days of activity.
        </p>
      </header>

      <div className="grid grid--stats">
        <Stat
          label="On site now"
          value={stats.today.currentlyInside}
          hint="Checked in, not yet out"
          icon={<IconDot size={7} />}
          live
        />
        <Stat
          label="Expected today"
          value={stats.today.invitations}
          hint={`${stats.today.checkIns} arrived · ${stats.today.checkOuts} left`}
          icon={<IconCalendar size={14} />}
        />
        <Stat
          label="Awaiting arrival"
          value={stats.totals.pending}
          hint="Passes not yet used"
          icon={<IconClock size={14} />}
        />
        <Stat
          label="Completed visits"
          value={stats.totals.checkedOut}
          hint={`Median stay ${formatDuration(stats.averageVisitMinutes)}`}
          icon={<IconCheck size={14} />}
        />
        <Stat
          label="Known visitors"
          value={stats.totals.visitors}
          hint={`${stats.totals.invitations} invitations issued`}
          icon={<IconUsers size={14} />}
        />
      </div>

      <div className="dashboard__charts">
        <Card
          title="Invitations and arrivals"
          subtitle="Last 7 days"
          actions={
            <Link className="btn btn--sm" to="/invitations">
              Open logs
            </Link>
          }
        >
          <div className="chart-frame">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 4, right: 6, left: -22, bottom: 0 }}>
                <CartesianGrid stroke="#eef1f4" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#e4e9ee' }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={34} />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="invitations"
                  name="Invitations"
                  stroke="#2d5f8e"
                  strokeWidth={1.8}
                  fill="#2d5f8e"
                  fillOpacity={0.08}
                />
                <Area
                  type="monotone"
                  dataKey="checkIns"
                  name="Arrivals"
                  stroke="#14837a"
                  strokeWidth={1.8}
                  fill="#14837a"
                  fillOpacity={0.1}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="legend">
            <span className="legend__item">
              <span className="legend__swatch" style={{ background: '#2d5f8e' }} />
              Invitations created
            </span>
            <span className="legend__item">
              <span className="legend__swatch" style={{ background: '#14837a' }} />
              Visitors checked in
            </span>
          </div>
        </Card>

        <Card title="Invitation status" subtitle="All records">
          <div className="chart-frame">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={54}
                  outerRadius={82}
                  paddingAngle={1}
                  stroke="#fff"
                  strokeWidth={1.5}
                >
                  {pieData.map((slice) => (
                    <Cell key={slice.key} fill={STATUS_COLORS[slice.key] ?? '#9aa5b2'} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="legend">
            {pieData.map((slice) => (
              <span className="legend__item" key={slice.key}>
                <span
                  className="legend__swatch"
                  style={{ background: STATUS_COLORS[slice.key] ?? '#9aa5b2' }}
                />
                {slice.name}
                <span className="legend__count">{slice.value}</span>
              </span>
            ))}
          </div>
        </Card>
      </div>

      <div className="dashboard__lower">
        <Card title="Arrivals by hour" subtitle="All recorded check-ins">
          <div className="chart-frame chart-frame--short">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.peakHours} margin={{ top: 4, right: 6, left: -22, bottom: 0 }}>
                <CartesianGrid stroke="#eef1f4" vertical={false} />
                <XAxis dataKey="hour" tickLine={false} axisLine={{ stroke: '#e4e9ee' }} interval={1} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={34} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(45,95,142,0.05)' }} />
                <Bar dataKey="checkIns" name="Arrivals" fill="#4a7fae" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Visiting organizations" subtitle="By number of invitations">
          {stats.topOrganizations.length === 0 ? (
            <EmptyState icon={<IconBuilding size={20} />} title="No organization data yet" />
          ) : (
            <div>
              {stats.topOrganizations.map((org) => (
                <div className="org-row" key={org.organization}>
                  <span className="truncate">{org.organization}</span>
                  <span className="org-row__track">
                    <span
                      className="org-row__fill"
                      style={{ width: `${(org.visits / maxOrgVisits) * 100}%` }}
                    />
                  </span>
                  <span className="org-row__count">{org.visits}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card
        title="Latest invitations"
        subtitle="Eight most recent"
        flush
        actions={
          <Link className="btn btn--sm" to="/invitations">
            View all
          </Link>
        }
      >
        {stats.recentVisits.length === 0 ? (
          <EmptyState
            title="No invitations yet"
            description="Create the first visitor invitation to start building the log."
            action={
              <Link className="btn btn--primary btn--sm" to="/invitations/new">
                New invitation
              </Link>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table" style={{ minWidth: 720 }}>
              <thead>
                <tr>
                  <th>Visitor</th>
                  <th>Organization</th>
                  <th>Visit date</th>
                  <th>In</th>
                  <th>Out</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentVisits.map((visit) => (
                  <tr key={visit.id}>
                    <td className="cell-primary">
                      <Link to={`/invitations/${visit.id}`}>{visit.visitorName}</Link>
                    </td>
                    <td>{visit.organization ?? <span className="cell-muted">—</span>}</td>
                    <td>{formatDate(visit.visitDate)}</td>
                    <td>{formatTime(visit.checkInTime)}</td>
                    <td>{formatTime(visit.checkOutTime)}</td>
                    <td>
                      <StatusBadge status={visit.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
