import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

const API_BASE_URL = 'http://localhost:6098/api';
const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const PLAN_COLORS = ['#16a34a', '#2563eb', '#7c3aed', '#d97706', '#0891b2', '#db2777'];

function formatCurrency(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}

function buildSmoothPath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

function Dashboard() {
  const navigate = useNavigate();

  const [clients, setClients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [bookingChartMode, setBookingChartMode] = useState('byDoctor');
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState(null);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [clientsRes, doctorsRes, bookingsRes, ordersRes] = await Promise.all([
        fetch(`${API_BASE_URL}/clients`),
        fetch(`${API_BASE_URL}/doctors/getalldoctors?limit=200`),
        fetch(`${API_BASE_URL}/appointment-slots/getallbookings?page=1&limit=200`),
        fetch(`${API_BASE_URL}/pricing/orders`),
      ]);

      const [clientsJson, doctorsJson, bookingsJson, ordersJson] = await Promise.all([
        clientsRes.json(),
        doctorsRes.json(),
        bookingsRes.json(),
        ordersRes.json(),
      ]);

      setClients(clientsRes.ok && clientsJson.success && Array.isArray(clientsJson.data) ? clientsJson.data : []);
      setDoctors(doctorsRes.ok && doctorsJson.success && Array.isArray(doctorsJson.data) ? doctorsJson.data : []);
      setBookings(bookingsRes.ok && bookingsJson.success && Array.isArray(bookingsJson.bookings) ? bookingsJson.bookings : []);
      setOrders(ordersRes.ok && ordersJson.success && Array.isArray(ordersJson.orders) ? ordersJson.orders : []);

      if (!clientsRes.ok && !doctorsRes.ok && !bookingsRes.ok && !ordersRes.ok) {
        throw new Error('Unable to connect to the backend API at http://localhost:6098.');
      }
    } catch (err) {
      setError(err.message || 'Failed to load dashboard analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // KPI Metrics
  const approvedClients = clients.filter((c) => c.status === 'approved').length;
  const pendingClients = clients.filter((c) => c.status === 'pending').length;
  const onboardedClients = clients.filter((c) => c.isOnboarded).length;
  const activeDoctors = doctors.filter((d) => (d.status || 'active') === 'active').length;

  const paidOrders = useMemo(
    () => orders.filter((o) => (o.paymentStatus || '').toLowerCase() === 'paid'),
    [orders]
  );
  const failedOrPendingOrders = orders.filter(
    (o) => (o.paymentStatus || 'pending').toLowerCase() !== 'paid'
  ).length;
  const activeSubscriptions = orders.filter(
    (o) => (o.status || '').toLowerCase() === 'active'
  ).length;

  const planRevenue = useMemo(
    () => paidOrders.reduce((sum, o) => sum + (Number(o.pricing?.totalAmount) || 0), 0),
    [paidOrders]
  );

  const bookingRevenue = useMemo(
    () => bookings.reduce((sum, b) => sum + (Number(b.amountPaid) || 0), 0),
    [bookings]
  );

  const paidBookingsCount = bookings.filter(
    (b) => (b.paymentStatus || '').toLowerCase() === 'paid'
  ).length;

  // Monthly Revenue Over Time (12 months of current year, combining plan purchases + bookings)
  const monthlyRevenue = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const totals = Array(12).fill(0);

    for (const order of paidOrders) {
      const dt = new Date(order.createdAt);
      if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === currentYear) {
        totals[dt.getMonth()] += Number(order.pricing?.totalAmount) || 0;
      }
    }

    for (const b of bookings) {
      const dt = new Date(b.createdAt || b.appointmentDate);
      if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === currentYear) {
        totals[dt.getMonth()] += Number(b.amountPaid) || 0;
      }
    }

    return MONTH_NAMES.map((label, idx) => ({
      label,
      value: totals[idx],
    }));
  }, [paidOrders, bookings]);

  // Revenue by Plan (Donut chart)
  const planBreakdown = useMemo(() => {
    const map = new Map();
    for (const order of paidOrders) {
      const name = order.planName || order.planId || 'Other';
      map.set(name, (map.get(name) || 0) + (Number(order.pricing?.totalAmount) || 0));
    }
    const entries = Array.from(map.entries()).map(([name, value], idx) => ({
      name,
      value,
      color: PLAN_COLORS[idx % PLAN_COLORS.length],
    }));
    const total = entries.reduce((sum, e) => sum + e.value, 0);
    return { entries, total };
  }, [paidOrders]);

  // Doctor Bookings Bar Chart Data
  const doctorBookingsData = useMemo(() => {
    if (bookingChartMode === 'byMonth') {
      const currentYear = new Date().getFullYear();
      const counts = Array(12).fill(0);
      for (const b of bookings) {
        const dt = new Date(b.appointmentDate || b.createdAt);
        if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === currentYear) {
          counts[dt.getMonth()] += 1;
        }
      }
      return MONTH_NAMES.map((label, idx) => ({
        label,
        subLabel: `${label} ${currentYear}`,
        count: counts[idx],
      }));
    }

    // Group by doctor
    const map = new Map();
    for (const b of bookings) {
      const name = b.slotDetails?.doctorName || b.doctorName || 'Unassigned';
      const id = b.slotDetails?.doctorId || name;
      if (!map.has(id)) {
        map.set(id, {
          id,
          label: name.length > 14 ? `${name.slice(0, 13)}…` : name,
          subLabel: name,
          count: 0,
        });
      }
      map.get(id).count += 1;
    }

    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [bookings, bookingChartMode]);

  // Line Chart SVG geometry
  const lineChart = useMemo(() => {
    const width = 640;
    const height = 220;
    const padLeft = 56;
    const padRight = 18;
    const padTop = 16;
    const padBottom = 30;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const maxVal = Math.max(100, ...monthlyRevenue.map((m) => m.value));
    const stepX = innerW / Math.max(1, monthlyRevenue.length - 1);

    const points = monthlyRevenue.map((m, idx) => ({
      x: padLeft + idx * stepX,
      y: padTop + innerH - (m.value / maxVal) * innerH,
      label: m.label,
      value: m.value,
    }));

    const pathD = buildSmoothPath(points);
    const areaD =
      points.length > 0
        ? `${pathD} L ${points[points.length - 1].x} ${padTop + innerH} L ${points[0].x} ${padTop + innerH} Z`
        : '';

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      y: padTop + innerH - ratio * innerH,
      val: Math.round(maxVal * ratio),
    }));

    return { width, height, padLeft, padBottom, padTop, innerH, points, pathD, areaD, yTicks };
  }, [monthlyRevenue]);

  // Donut Chart SVG geometry
  const donutSegments = useMemo(() => {
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    if (planBreakdown.total <= 0) return [];
    let offset = 0;
    return planBreakdown.entries.map((entry) => {
      const fraction = entry.value / planBreakdown.total;
      const dash = fraction * circumference;
      const seg = {
        ...entry,
        dashArray: `${Math.max(0, dash - 3)} ${circumference}`,
        dashOffset: -offset,
      };
      offset += dash;
      return seg;
    });
  }, [planBreakdown]);

  const maxBarCount = Math.max(1, ...doctorBookingsData.map((d) => d.count));

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-subtitle">Your command center — key metrics at a glance.</p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={fetchDashboardData}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/clients')}
          >
            Manage Clients
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={fetchDashboardData}>
            Retry
          </button>
        </div>
      )}

      {/* 8 KPI Cards (2 rows x 4 columns) */}
      <div className="kpi-grid-8">
        <div className="kpi-card clickable-card" onClick={() => navigate('/clients')}>
          <div className="kpi-top">
            <span className="kpi-label">TOTAL CLIENTS</span>
            <span className="kpi-icon">🏢</span>
          </div>
          <div className="kpi-value">{loading ? '—' : clients.length}</div>
          <div className="kpi-delta text-success">
            {approvedClients} approved • {onboardedClients} onboarded
          </div>
        </div>

        <div className="kpi-card clickable-card" onClick={() => navigate('/clients')}>
          <div className="kpi-top">
            <span className="kpi-label">PENDING CLIENTS</span>
            <span className="kpi-icon">👥</span>
          </div>
          <div className="kpi-value">{loading ? '—' : pendingClients}</div>
          <div className="kpi-delta text-warning">Awaiting approval</div>
        </div>

        <div className="kpi-card clickable-card" onClick={() => navigate('/plans')}>
          <div className="kpi-top">
            <span className="kpi-label">PLAN REVENUE</span>
            <span className="kpi-icon">💳</span>
          </div>
          <div className="kpi-value">{loading ? '—' : formatCurrency(planRevenue)}</div>
          <div className="kpi-delta text-success">{paidOrders.length} paid purchases</div>
        </div>

        <div className="kpi-card clickable-card" onClick={() => navigate('/doctors')}>
          <div className="kpi-top">
            <span className="kpi-label">ACTIVE DOCTORS</span>
            <span className="kpi-icon">🩺</span>
          </div>
          <div className="kpi-value">{loading ? '—' : activeDoctors}</div>
          <div className="kpi-delta text-info">{doctors.length} total registered</div>
        </div>

        <div className="kpi-card clickable-card" onClick={() => navigate('/bookings')}>
          <div className="kpi-top">
            <span className="kpi-label">DOCTOR BOOKINGS</span>
            <span className="kpi-icon">📅</span>
          </div>
          <div className="kpi-value">{loading ? '—' : bookings.length}</div>
          <div className="kpi-delta text-success">{paidBookingsCount} paid appointments</div>
        </div>

        <div className="kpi-card clickable-card" onClick={() => navigate('/bookings')}>
          <div className="kpi-top">
            <span className="kpi-label">BOOKING REVENUE</span>
            <span className="kpi-icon">₹</span>
          </div>
          <div className="kpi-value">{loading ? '—' : formatCurrency(bookingRevenue)}</div>
          <div className="kpi-delta text-success">Collected from appointments</div>
        </div>

        <div className="kpi-card clickable-card" onClick={() => navigate('/plans')}>
          <div className="kpi-top">
            <span className="kpi-label">PENDING / FAILED ORDERS</span>
            <span className="kpi-icon">⚠️</span>
          </div>
          <div className="kpi-value">{loading ? '—' : failedOrPendingOrders}</div>
          <div className="kpi-delta text-warning">Plan checkout orders</div>
        </div>

        <div className="kpi-card clickable-card" onClick={() => navigate('/plans')}>
          <div className="kpi-top">
            <span className="kpi-label">ACTIVE SUBSCRIPTIONS</span>
            <span className="kpi-icon">📈</span>
          </div>
          <div className="kpi-value">{loading ? '—' : activeSubscriptions}</div>
          <div className="kpi-delta text-success">Active client plans</div>
        </div>
      </div>

      {/* Middle Analytics Row: Revenue Over Time + Revenue by Plan */}
      <div className="analytics-row">
        <div className="card analytics-card">
          <div className="card-header">
            <h2 className="card-title">Revenue Over Time ({new Date().getFullYear()})</h2>
            <span className="secondary-cell">Plan purchases + booking collections</span>
          </div>
          <div className="chart-body">
            {loading ? (
              <div className="empty-state">Loading revenue chart...</div>
            ) : (
              <div className="svg-chart-wrap">
                <svg
                  viewBox={`0 0 ${lineChart.width} ${lineChart.height}`}
                  className="line-chart-svg"
                  role="img"
                  aria-label="Revenue Over Time line chart"
                >
                  <defs>
                    <linearGradient id="revAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563eb" stopOpacity="0.18" />
                      <stop offset="100%" stopColor="#2563eb" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {lineChart.yTicks.map((tick, i) => (
                    <g key={i}>
                      <line
                        x1={lineChart.padLeft}
                        y1={tick.y}
                        x2={lineChart.width - 18}
                        y2={tick.y}
                        stroke="#e2e8f0"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={lineChart.padLeft - 8}
                        y={tick.y + 4}
                        textAnchor="end"
                        className="chart-axis-text"
                      >
                        {tick.val >= 1000 ? `₹${Math.round(tick.val / 1000)}k` : `₹${tick.val}`}
                      </text>
                    </g>
                  ))}

                  {lineChart.areaD && <path d={lineChart.areaD} fill="url(#revAreaGrad)" />}
                  {lineChart.pathD && (
                    <path
                      d={lineChart.pathD}
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  )}

                  {lineChart.points.map((pt, idx) => (
                    <g
                      key={pt.label}
                      onMouseEnter={() => setHoveredMonthIdx(idx)}
                      onMouseLeave={() => setHoveredMonthIdx(null)}
                      style={{ cursor: 'pointer' }}
                    >
                      <text
                        x={pt.x}
                        y={lineChart.height - 8}
                        textAnchor="middle"
                        className="chart-axis-text"
                      >
                        {pt.label}
                      </text>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={hoveredMonthIdx === idx ? 5 : 3}
                        fill={hoveredMonthIdx === idx ? '#1d4ed8' : '#2563eb'}
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                    </g>
                  ))}
                </svg>

                {hoveredMonthIdx !== null && lineChart.points[hoveredMonthIdx] && (
                  <div className="chart-tooltip-bar">
                    <strong>{lineChart.points[hoveredMonthIdx].label}:</strong>{' '}
                    {formatCurrency(lineChart.points[hoveredMonthIdx].value)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="card analytics-card">
          <div className="card-header">
            <h2 className="card-title">Revenue by Plan</h2>
            <button type="button" className="btn-link" onClick={() => navigate('/plans')}>
              Details →
            </button>
          </div>
          <div className="donut-body">
            {loading ? (
              <div className="empty-state">Loading plan analytics...</div>
            ) : planBreakdown.entries.length === 0 ? (
              <div className="empty-state">No paid plan purchases yet.</div>
            ) : (
              <>
                <div className="donut-wrap">
                  <svg viewBox="0 0 160 160" className="donut-svg" aria-label="Revenue by plan">
                    <circle
                      cx="80"
                      cy="80"
                      r="58"
                      fill="none"
                      stroke="#e2e8f0"
                      strokeWidth="22"
                    />
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.name}
                        cx="80"
                        cy="80"
                        r="58"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="22"
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                        transform="rotate(-90 80 80)"
                      />
                    ))}
                  </svg>
                </div>
                <div className="donut-legend">
                  {planBreakdown.entries.map((entry) => (
                    <div key={entry.name} className="legend-item">
                      <span className="legend-dot" style={{ backgroundColor: entry.color }} />
                      <span className="legend-name">{entry.name}</span>
                      <span className="legend-val">{formatCurrency(entry.value)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Full-Width Bar Chart: Doctor Bookings Graph */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Doctor Bookings Graph</h2>
            <span className="secondary-cell">
              {bookingChartMode === 'byDoctor'
                ? 'Top doctors by appointment booking count'
                : `Monthly appointment bookings (${new Date().getFullYear()})`}
            </span>
          </div>
          <div className="header-actions">
            <button
              type="button"
              className={`btn btn-sm ${bookingChartMode === 'byDoctor' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setBookingChartMode('byDoctor')}
            >
              By Doctor
            </button>
            <button
              type="button"
              className={`btn btn-sm ${bookingChartMode === 'byMonth' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setBookingChartMode('byMonth')}
            >
              By Month
            </button>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => navigate('/bookings')}
            >
              All Bookings →
            </button>
          </div>
        </div>

        <div className="chart-body">
          {loading ? (
            <div className="empty-state">Loading doctor bookings graph...</div>
          ) : doctorBookingsData.length === 0 ? (
            <div className="empty-state">No appointment bookings found.</div>
          ) : (
            <div className="bar-chart-container">
              <div className="bar-chart-grid">
                {doctorBookingsData.map((item, idx) => {
                  const pct = Math.max(6, Math.round((item.count / maxBarCount) * 100));
                  return (
                    <div
                      key={item.id || item.label}
                      className="bar-column"
                      onMouseEnter={() => setHoveredBarIdx(idx)}
                      onMouseLeave={() => setHoveredBarIdx(null)}
                      onClick={() => {
                        if (bookingChartMode === 'byDoctor' && item.id && item.id !== item.subLabel) {
                          navigate(`/bookings?doctorId=${encodeURIComponent(item.id)}`);
                        } else {
                          navigate('/bookings');
                        }
                      }}
                      title={`${item.subLabel}: ${item.count} bookings`}
                    >
                      <div className="bar-value-label">
                        {hoveredBarIdx === idx || doctorBookingsData.length <= 8 ? item.count : ''}
                      </div>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <div className="bar-x-label">{item.label}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
