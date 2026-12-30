import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

const API_BASE_URL = 'http://localhost:6098/api';
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

function isWithinRange(dateValue, rangeKey) {
  if (rangeKey === 'all') return true;
  if (!dateValue) return false;
  const dt = new Date(dateValue);
  if (Number.isNaN(dt.getTime())) return false;
  const now = new Date();
  if (rangeKey === 'year') {
    return dt.getFullYear() === now.getFullYear();
  }
  const days = rangeKey === '7d' ? 7 : 30;
  const cutoff = now.getTime() - days * 24 * 60 * 60 * 1000;
  return dt.getTime() >= cutoff;
}

function buildSeriesGeometry(values, maxVal, width, height, padX = 10, padTop = 10, padBottom = 10) {
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;
  const stepX = innerW / Math.max(1, values.length - 1);
  const safeMax = Math.max(1, maxVal);

  const points = values.map((val, idx) => ({
    x: padX + idx * stepX,
    y: padTop + innerH - (val / safeMax) * innerH,
    value: val,
  }));

  const pathD = buildSmoothPath(points);
  const areaD =
    points.length > 0
      ? `${pathD} L ${points[points.length - 1].x} ${padTop + innerH} L ${points[0].x} ${padTop + innerH} Z`
      : '';

  return { points, pathD, areaD };
}

function Dashboard() {
  const navigate = useNavigate();

  const [clients, setClients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [timeRange, setTimeRange] = useState('all'); // all | 7d | 30d | year

  // Hover states for interactive section details
  const [hoveredSection, setHoveredSection] = useState(null);
  const [hoveredOnboardingItem, setHoveredOnboardingItem] = useState(null);
  const [hoveredActivityIdx, setHoveredActivityIdx] = useState(null);
  const [hoveredPlatformItem, setHoveredPlatformItem] = useState(null);
  const [hoveredDoctor, setHoveredDoctor] = useState(null);
  const [hoveredSalesIdx, setHoveredSalesIdx] = useState(null);
  const [hoveredEarningItem, setHoveredEarningItem] = useState(null);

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

  // Filtered datasets by selected time range
  const scopedClients = useMemo(
    () => clients.filter((c) => isWithinRange(c.createdAt, timeRange)),
    [clients, timeRange]
  );
  const scopedBookings = useMemo(
    () => bookings.filter((b) => isWithinRange(b.createdAt || b.appointmentDate, timeRange)),
    [bookings, timeRange]
  );
  const scopedOrders = useMemo(
    () => orders.filter((o) => isWithinRange(o.createdAt, timeRange)),
    [orders, timeRange]
  );

  // Core KPIs
  const approvedClients = scopedClients.filter((c) => c.status === 'approved').length;
  const pendingClients = scopedClients.filter((c) => c.status === 'pending').length;
  const onboardedClients = scopedClients.filter((c) => Boolean(c.isOnboarded)).length;
  const activeDoctors = doctors.filter((d) => (d.status || 'active') === 'active').length;

  const paidOrders = useMemo(
    () => scopedOrders.filter((o) => (o.paymentStatus || '').toLowerCase() === 'paid'),
    [scopedOrders]
  );
  const activeSubscriptions = scopedOrders.filter(
    (o) => (o.status || '').toLowerCase() === 'active'
  ).length;

  const planRevenue = useMemo(
    () => paidOrders.reduce((sum, o) => sum + (Number(o.pricing?.totalAmount) || 0), 0),
    [paidOrders]
  );
  const bookingRevenue = useMemo(
    () => scopedBookings.reduce((sum, b) => sum + (Number(b.amountPaid) || 0), 0),
    [scopedBookings]
  );
  const totalRevenue = planRevenue + bookingRevenue;

  const paidBookingsCount = scopedBookings.filter(
    (b) => (b.paymentStatus || '').toLowerCase() === 'paid'
  ).length;

  const onboardingScore =
    scopedClients.length > 0
      ? Math.round((onboardedClients / scopedClients.length) * 100)
      : 0;

  const collectionRate =
    scopedBookings.length > 0
      ? Math.round((paidBookingsCount / scopedBookings.length) * 100)
      : 0;

  // Ring progress SVG
  const ringRadius = 50;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference - (Math.min(100, Math.max(0, onboardingScore)) / 100) * ringCircumference;

  // Monthly multi-series data (last 7 months or current year Jan-Dec)
  const monthlySeries = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const planRevByMo = Array(12).fill(0);
    const bookRevByMo = Array(12).fill(0);
    const totalRevByMo = Array(12).fill(0);
    const bookCountByMo = Array(12).fill(0);
    const paidOrderCountByMo = Array(12).fill(0);
    const pendingOrderCountByMo = Array(12).fill(0);

    for (const o of orders) {
      const dt = new Date(o.createdAt);
      if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === currentYear) {
        const m = dt.getMonth();
        const isPaid = (o.paymentStatus || '').toLowerCase() === 'paid';
        if (isPaid) {
          const amt = Number(o.pricing?.totalAmount) || 0;
          planRevByMo[m] += amt;
          totalRevByMo[m] += amt;
          paidOrderCountByMo[m] += 1;
        } else {
          pendingOrderCountByMo[m] += 1;
        }
      }
    }

    for (const b of bookings) {
      const dt = new Date(b.createdAt || b.appointmentDate);
      if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === currentYear) {
        const m = dt.getMonth();
        const amt = Number(b.amountPaid) || 0;
        bookRevByMo[m] += amt;
        totalRevByMo[m] += amt;
        bookCountByMo[m] += 1;
      }
    }

    // Use a 7-month rolling window ending at current month for crisp readability
    const currentMo = new Date().getMonth();
    const startMo = Math.max(0, currentMo - 6);
    const indices = [];
    for (let i = startMo; i <= Math.max(6, currentMo); i++) {
      indices.push(i);
    }

    return {
      labels: indices.map((i) => MONTH_NAMES[i]),
      planRev: indices.map((i) => planRevByMo[i]),
      bookRev: indices.map((i) => bookRevByMo[i]),
      totalRev: indices.map((i) => totalRevByMo[i]),
      bookCounts: indices.map((i) => bookCountByMo[i]),
      paidOrderCounts: indices.map((i) => paidOrderCountByMo[i]),
      pendingOrderCounts: indices.map((i) => pendingOrderCountByMo[i]),
    };
  }, [orders, bookings]);

  // Activity Trends (Events-style area chart)
  const activityChart = useMemo(() => {
    const w = 260;
    const h = 110;
    const maxVal = Math.max(
      1,
      ...monthlySeries.bookCounts,
      ...monthlySeries.paidOrderCounts,
      ...monthlySeries.pendingOrderCounts
    );
    return {
      w,
      h,
      bookings: buildSeriesGeometry(monthlySeries.bookCounts, maxVal, w, h, 8, 10, 6),
      paidOrders: buildSeriesGeometry(monthlySeries.paidOrderCounts, maxVal, w, h, 8, 10, 6),
      pending: buildSeriesGeometry(monthlySeries.pendingOrderCounts, maxVal, w, h, 8, 10, 6),
    };
  }, [monthlySeries]);

  // Revenue Analytics (Sales Analytics multi-line chart)
  const salesChart = useMemo(() => {
    const w = 480;
    const h = 175;
    const maxVal = Math.max(
      100,
      ...monthlySeries.totalRev,
      ...monthlySeries.planRev,
      ...monthlySeries.bookRev
    );
    return {
      w,
      h,
      total: buildSeriesGeometry(monthlySeries.totalRev, maxVal, w, h, 22, 14, 28),
      plan: buildSeriesGeometry(monthlySeries.planRev, maxVal, w, h, 22, 14, 28),
      booking: buildSeriesGeometry(monthlySeries.bookRev, maxVal, w, h, 22, 14, 28),
    };
  }, [monthlySeries]);

  // Top Doctors Ranked List (Left Bottom Card)
  const topDoctors = useMemo(() => {
    const map = new Map();
    for (const b of scopedBookings) {
      const name = b.slotDetails?.doctorName || b.doctorName || 'Unassigned';
      const id = b.slotDetails?.doctorId || name;
      if (!map.has(id)) {
        map.set(id, { id, name, count: 0, revenue: 0 });
      }
      const entry = map.get(id);
      entry.count += 1;
      entry.revenue += Number(b.amountPaid) || 0;
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);
  }, [scopedBookings]);

  const maxMiniBar = Math.max(1, ...monthlySeries.bookCounts);

  const handleExportSummary = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Time Range', timeRange],
      ['Total Clients', scopedClients.length],
      ['Approved Clients', approvedClients],
      ['Onboarded Clients', onboardedClients],
      ['Pending Clients', pendingClients],
      ['Active Doctors', activeDoctors],
      ['Total Doctors', doctors.length],
      ['Total Bookings', scopedBookings.length],
      ['Paid Bookings', paidBookingsCount],
      ['Plan Revenue', planRevenue],
      ['Booking Revenue', bookingRevenue],
      ['Total Revenue', totalRevenue],
      ['Active Subscriptions', activeSubscriptions],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `dashboard-summary-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page-container">
      {/* Top Header Bar */}
      <div className="clients-topbar">
        <div>
          <h1 className="clients-title">
            Overview <span className="clients-title-accent">Dashboard</span>
          </h1>
          <p className="page-subtitle" style={{ marginTop: '4px' }}>
            Live platform summary — clients, doctors, bookings &amp; revenue.
          </p>
        </div>

        <div className="clients-toolbar-controls">
          <select
            className="clients-control-select"
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
            aria-label="Filter dashboard time range"
          >
            <option value="all">All Time</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="year">This Year</option>
          </select>

          <button
            type="button"
            className="clients-icon-btn"
            onClick={handleExportSummary}
            disabled={loading}
          >
            Export
          </button>

          <button
            type="button"
            className="clients-icon-btn"
            onClick={fetchDashboardData}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>

          <button
            type="button"
            className="clients-export-btn"
            style={{ background: '#26204a', boxShadow: '0 1px 2px rgba(38, 32, 74, 0.25)' }}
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

      {/* Row 1: 3-Column Bento Grid */}
      <div className="dash-bento-top">
        {/* Card 1: Client Onboarding Ring + Breakdown */}
        <div
          className="dash-card"
          onMouseEnter={() => setHoveredSection('onboarding')}
          onMouseLeave={() => {
            setHoveredSection(null);
            setHoveredOnboardingItem(null);
          }}
        >
          <div className="dash-card-header">
            <h2 className="dash-card-title">Client Onboarding</h2>
            <button type="button" className="btn-link" onClick={() => navigate('/clients')}>
              View All →
            </button>
          </div>

          <div className="dash-score-layout">
            <div
              className="dash-ring-wrap"
              onMouseEnter={() =>
                setHoveredOnboardingItem(
                  `${onboardedClients} of ${scopedClients.length} clients onboarded (${onboardingScore}%)`
                )
              }
              onMouseLeave={() => setHoveredOnboardingItem(null)}
              style={{ cursor: 'pointer' }}
            >
              <svg viewBox="0 0 126 126" width="126" height="126" aria-label="Onboarding score">
                <circle
                  cx="63"
                  cy="63"
                  r={ringRadius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="12"
                />
                <circle
                  cx="63"
                  cy="63"
                  r={ringRadius}
                  fill="none"
                  stroke="#26204a"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={loading ? ringCircumference : ringDashOffset}
                  transform="rotate(-90 63 63)"
                />
              </svg>
              <div className="dash-ring-center">
                <span className="dash-ring-sub">Score</span>
                <span className="dash-ring-pct">{loading ? '—' : `${onboardingScore}%`}</span>
              </div>
            </div>

            <div className="dash-channel-list">
              <div
                className="dash-channel-row"
                onMouseEnter={() =>
                  setHoveredOnboardingItem(
                    `Total Clients: ${scopedClients.length} (${approvedClients} approved, ${pendingClients} pending)`
                  )
                }
                onMouseLeave={() => setHoveredOnboardingItem(null)}
                onClick={() => navigate('/clients')}
              >
                <span className="dash-channel-left">
                  <span className="dash-dot-outline" style={{ borderColor: '#26204a' }} />
                  Total Clients
                </span>
                <span className="dash-channel-val">{loading ? '—' : scopedClients.length}</span>
              </div>
              <div
                className="dash-channel-row"
                onMouseEnter={() =>
                  setHoveredOnboardingItem(
                    `Approved: ${approvedClients} of ${scopedClients.length} (${
                      scopedClients.length ? Math.round((approvedClients / scopedClients.length) * 100) : 0
                    }%)`
                  )
                }
                onMouseLeave={() => setHoveredOnboardingItem(null)}
                onClick={() => navigate('/clients')}
              >
                <span className="dash-channel-left">
                  <span className="dash-dot-outline" style={{ borderColor: '#16a34a' }} />
                  Approved
                </span>
                <span className="dash-channel-val">{loading ? '—' : approvedClients}</span>
              </div>
              <div
                className="dash-channel-row"
                onMouseEnter={() =>
                  setHoveredOnboardingItem(
                    `Onboarded: ${onboardedClients} live • ${Math.max(0, scopedClients.length - onboardedClients)} remaining`
                  )
                }
                onMouseLeave={() => setHoveredOnboardingItem(null)}
                onClick={() => navigate('/clients')}
              >
                <span className="dash-channel-left">
                  <span className="dash-dot-outline" style={{ borderColor: '#26204a' }} />
                  Onboarded
                </span>
                <span className="dash-channel-val">{loading ? '—' : onboardedClients}</span>
              </div>
              <div
                className="dash-channel-row"
                onMouseEnter={() =>
                  setHoveredOnboardingItem(`Pending Approval: ${pendingClients} client(s) awaiting review`)
                }
                onMouseLeave={() => setHoveredOnboardingItem(null)}
                onClick={() => navigate('/clients')}
              >
                <span className="dash-channel-left">
                  <span className="dash-dot-outline" style={{ borderColor: '#d97706' }} />
                  Pending
                </span>
                <span className="dash-channel-val">{loading ? '—' : pendingClients}</span>
              </div>
              <div
                className="dash-channel-row"
                onMouseEnter={() =>
                  setHoveredOnboardingItem(`Active Subscriptions: ${activeSubscriptions} out of ${scopedOrders.length} orders`)
                }
                onMouseLeave={() => setHoveredOnboardingItem(null)}
                onClick={() => navigate('/subscription')}
              >
                <span className="dash-channel-left">
                  <span className="dash-dot-outline" style={{ borderColor: '#0891b2' }} />
                  Active Plans
                </span>
                <span className="dash-channel-val">{loading ? '—' : activeSubscriptions}</span>
              </div>
            </div>
          </div>

          {(hoveredSection === 'onboarding' || hoveredOnboardingItem) && (
            <div className="dash-hover-detail">
              <span>
                {hoveredOnboardingItem ||
                  `${onboardedClients} of ${scopedClients.length} clients onboarded • ${pendingClients} pending`}
              </span>
            </div>
          )}
        </div>

        {/* Card 2: Activity Trends (Layered Area Sparkline) */}
        <div
          className="dash-card"
          onMouseEnter={() => setHoveredSection('activity')}
          onMouseLeave={() => {
            setHoveredSection(null);
            setHoveredActivityIdx(null);
          }}
        >
          <div className="dash-card-header">
            <h2 className="dash-card-title">Activity Trends</h2>
            {hoveredActivityIdx !== null && (
              <span className="clients-pill blue">{monthlySeries.labels[hoveredActivityIdx]}</span>
            )}
          </div>

          <div className="dash-events-legend">
            <span style={{ color: '#26204a' }}>Bookings</span>
            <span style={{ color: '#ec4899' }}>Paid Orders</span>
            <span style={{ color: '#f97316' }}>Pending</span>
          </div>

          <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end' }}>
            {loading ? (
              <div className="empty-state" style={{ padding: '20px' }}>Loading trends...</div>
            ) : (
              <svg
                viewBox={`0 0 ${activityChart.w} ${activityChart.h}`}
                style={{ width: '100%', height: 'auto' }}
                role="img"
                aria-label="Activity trends chart"
              >
                <defs>
                  <linearGradient id="actBlue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#26204a" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#26204a" stopOpacity="0.02" />
                  </linearGradient>
                  <linearGradient id="actPink" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ec4899" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#ec4899" stopOpacity="0.02" />
                  </linearGradient>
                  <linearGradient id="actAmber" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f97316" stopOpacity="0.2" />
                    <stop offset="100%" stopColor="#f97316" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {activityChart.bookings.areaD && (
                  <path d={activityChart.bookings.areaD} fill="url(#actBlue)" />
                )}
                {activityChart.bookings.pathD && (
                  <path d={activityChart.bookings.pathD} fill="none" stroke="#26204a" strokeWidth="1.8" />
                )}

                {activityChart.paidOrders.areaD && (
                  <path d={activityChart.paidOrders.areaD} fill="url(#actPink)" />
                )}
                {activityChart.paidOrders.pathD && (
                  <path d={activityChart.paidOrders.pathD} fill="none" stroke="#ec4899" strokeWidth="1.8" />
                )}

                {activityChart.pending.areaD && (
                  <path d={activityChart.pending.areaD} fill="url(#actAmber)" />
                )}
                {activityChart.pending.pathD && (
                  <path d={activityChart.pending.pathD} fill="none" stroke="#f97316" strokeWidth="1.8" />
                )}

                {hoveredActivityIdx !== null && activityChart.bookings.points[hoveredActivityIdx] && (
                  <line
                    x1={activityChart.bookings.points[hoveredActivityIdx].x}
                    y1={6}
                    x2={activityChart.bookings.points[hoveredActivityIdx].x}
                    y2={activityChart.h - 4}
                    stroke="#94a3b8"
                    strokeDasharray="3 3"
                  />
                )}

                {activityChart.bookings.points.map((pt, idx) => {
                  const colW = activityChart.w / Math.max(1, activityChart.bookings.points.length);
                  return (
                    <g
                      key={monthlySeries.labels[idx]}
                      onMouseEnter={() => setHoveredActivityIdx(idx)}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x={pt.x - colW / 2}
                        y={0}
                        width={colW}
                        height={activityChart.h}
                        fill="transparent"
                      />
                      {hoveredActivityIdx === idx && (
                        <>
                          <circle cx={pt.x} cy={pt.y} r="3.5" fill="#26204a" stroke="#fff" strokeWidth="1.2" />
                          <circle
                            cx={activityChart.paidOrders.points[idx].x}
                            cy={activityChart.paidOrders.points[idx].y}
                            r="3.5"
                            fill="#ec4899"
                            stroke="#fff"
                            strokeWidth="1.2"
                          />
                          <circle
                            cx={activityChart.pending.points[idx].x}
                            cy={activityChart.pending.points[idx].y}
                            r="3.5"
                            fill="#f97316"
                            stroke="#fff"
                            strokeWidth="1.2"
                          />
                        </>
                      )}
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          {(hoveredSection === 'activity' || hoveredActivityIdx !== null) && (
            <div className="dash-hover-detail">
              {hoveredActivityIdx !== null ? (
                <>
                  <strong>{monthlySeries.labels[hoveredActivityIdx]}:</strong>
                  <span style={{ color: '#26204a', fontWeight: 600 }}>
                    {monthlySeries.bookCounts[hoveredActivityIdx]} Bookings
                  </span>
                  <span style={{ color: '#ec4899', fontWeight: 600 }}>
                    {monthlySeries.paidOrderCounts[hoveredActivityIdx]} Paid
                  </span>
                  <span style={{ color: '#f97316', fontWeight: 600 }}>
                    {monthlySeries.pendingOrderCounts[hoveredActivityIdx]} Pending
                  </span>
                </>
              ) : (
                <span>Hover chart to inspect monthly bookings &amp; orders</span>
              )}
            </div>
          )}
        </div>

        {/* Card 3: Platform Stats (Key-Value + Progress Bar) */}
        <div
          className="dash-card"
          onMouseEnter={() => setHoveredSection('platform')}
          onMouseLeave={() => {
            setHoveredSection(null);
            setHoveredPlatformItem(null);
          }}
        >
          <div className="dash-card-header">
            <h2 className="dash-card-title">Platform Stats</h2>
            <button type="button" className="btn-link" onClick={() => navigate('/doctors')}>
              Doctors →
            </button>
          </div>

          <div className="dash-kv-list">
            <div
              className="dash-kv-row"
              onMouseEnter={() =>
                setHoveredPlatformItem(
                  `${activeDoctors} active doctors • ${Math.max(0, doctors.length - activeDoctors)} inactive`
                )
              }
              onMouseLeave={() => setHoveredPlatformItem(null)}
              onClick={() => navigate('/doctors')}
            >
              <span className="dash-kv-label">Active Doctors</span>
              <span className="dash-kv-val">
                {loading ? '—' : `${activeDoctors} / ${doctors.length}`}
              </span>
            </div>
            <div
              className="dash-kv-row"
              onMouseEnter={() =>
                setHoveredPlatformItem(
                  `${scopedBookings.length} total bookings (${paidBookingsCount} paid, ${
                    scopedBookings.length - paidBookingsCount
                  } pending)`
                )
              }
              onMouseLeave={() => setHoveredPlatformItem(null)}
              onClick={() => navigate('/bookings')}
            >
              <span className="dash-kv-label">Total Bookings</span>
              <span className="dash-kv-val">{loading ? '—' : scopedBookings.length}</span>
            </div>
            <div
              className="dash-kv-row"
              onMouseEnter={() =>
                setHoveredPlatformItem(
                  `Collected ${formatCurrency(bookingRevenue)} from ${paidBookingsCount} paid appointments`
                )
              }
              onMouseLeave={() => setHoveredPlatformItem(null)}
              onClick={() => navigate('/bookings')}
            >
              <span className="dash-kv-label">Paid Appointments</span>
              <span className="dash-kv-val">{loading ? '—' : paidBookingsCount}</span>
            </div>
            <div
              className="dash-kv-row"
              onMouseEnter={() =>
                setHoveredPlatformItem(
                  `Collection Rate: ${collectionRate}% (${paidBookingsCount} of ${scopedBookings.length})`
                )
              }
              onMouseLeave={() => setHoveredPlatformItem(null)}
            >
              <span className="dash-kv-label">Collection Rate</span>
              <span className="dash-kv-val">{loading ? '—' : `${collectionRate}%`}</span>
            </div>
          </div>

          <div
            className="dash-progress-track"
            style={{ marginTop: '14px' }}
            onMouseEnter={() =>
              setHoveredPlatformItem(`Payment Collection Progress: ${collectionRate}% completed`)
            }
            onMouseLeave={() => setHoveredPlatformItem(null)}
          >
            <div
              className="dash-progress-fill"
              style={{ width: `${loading ? 0 : collectionRate}%` }}
            />
          </div>

          {(hoveredSection === 'platform' || hoveredPlatformItem) && (
            <div className="dash-hover-detail">
              <span>
                {hoveredPlatformItem ||
                  `${activeDoctors} active doctors • ${collectionRate}% booking collection rate`}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: 3-Column Bento Grid */}
      <div className="dash-bento-bottom">
        {/* Card 4: Top Doctors Ranked List */}
        <div
          className="dash-card"
          onMouseEnter={() => setHoveredSection('doctors')}
          onMouseLeave={() => {
            setHoveredSection(null);
            setHoveredDoctor(null);
          }}
        >
          <div className="dash-card-header">
            <h2 className="dash-card-title">Top Doctors</h2>
            <button type="button" className="btn-link" onClick={() => navigate('/bookings')}>
              All →
            </button>
          </div>

          <div className="dash-rank-header">
            <span>Doctor Name</span>
            <span>Bookings</span>
          </div>

          {loading ? (
            <div className="empty-state" style={{ padding: '20px' }}>Loading doctors...</div>
          ) : topDoctors.length === 0 ? (
            <div className="empty-state" style={{ padding: '20px' }}>No bookings yet.</div>
          ) : (
            <div className="dash-rank-list">
              {topDoctors.map((doc) => (
                <div
                  key={doc.id}
                  className="dash-rank-row"
                  onMouseEnter={() => setHoveredDoctor(doc)}
                  onMouseLeave={() => setHoveredDoctor(null)}
                  onClick={() => {
                    if (doc.id && doc.id !== doc.name) {
                      navigate(`/bookings?doctorId=${encodeURIComponent(doc.id)}`);
                    } else {
                      navigate('/bookings');
                    }
                  }}
                >
                  <span className="dash-rank-name">{doc.name}</span>
                  <span className="dash-rank-val">{doc.count}</span>
                </div>
              ))}
            </div>
          )}

          {(hoveredSection === 'doctors' || hoveredDoctor) && (
            <div className="dash-hover-detail">
              {hoveredDoctor ? (
                <>
                  <strong>{hoveredDoctor.name}</strong>
                  <span>
                    {hoveredDoctor.count} bookings • {formatCurrency(hoveredDoctor.revenue)}
                  </span>
                </>
              ) : (
                <span>Hover a doctor to see booking revenue; click to filter bookings</span>
              )}
            </div>
          )}
        </div>

        {/* Card 5: Revenue Analytics (Multi-Line Smooth Chart) */}
        <div
          className="dash-card"
          onMouseEnter={() => setHoveredSection('revenue')}
          onMouseLeave={() => {
            setHoveredSection(null);
            setHoveredSalesIdx(null);
          }}
        >
          <div className="dash-card-header">
            <h2 className="dash-card-title">Revenue Analytics</h2>
            <span className="clients-pill blue">
              {hoveredSalesIdx !== null
                ? `${monthlySeries.labels[hoveredSalesIdx]} ${new Date().getFullYear()}`
                : new Date().getFullYear()}
            </span>
          </div>

          <div className="dash-sales-metrics">
            <div>
              <div className="dash-sales-metric-label">
                <span className="dash-dot-outline" style={{ borderColor: '#ec4899' }} />
                Plan Revenue
              </div>
              <div className="dash-sales-metric-val" style={{ color: '#ec4899' }}>
                {loading
                  ? '—'
                  : formatCurrency(
                      hoveredSalesIdx !== null
                        ? monthlySeries.planRev[hoveredSalesIdx]
                        : planRevenue
                    )}
              </div>
            </div>

            <div>
              <div className="dash-sales-metric-label">
                <span className="dash-dot-outline" style={{ borderColor: '#26204a' }} />
                Booking Revenue
              </div>
              <div className="dash-sales-metric-val" style={{ color: '#26204a' }}>
                {loading
                  ? '—'
                  : formatCurrency(
                      hoveredSalesIdx !== null
                        ? monthlySeries.bookRev[hoveredSalesIdx]
                        : bookingRevenue
                    )}
              </div>
            </div>

            <div>
              <div className="dash-sales-metric-label">
                <span className="dash-dot-outline" style={{ borderColor: '#f97316' }} />
                Total Revenue
              </div>
              <div className="dash-sales-metric-val" style={{ color: '#f97316' }}>
                {loading
                  ? '—'
                  : formatCurrency(
                      hoveredSalesIdx !== null
                        ? monthlySeries.totalRev[hoveredSalesIdx]
                        : totalRevenue
                    )}
              </div>
            </div>
          </div>

          <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end' }}>
            {loading ? (
              <div className="empty-state" style={{ padding: '20px' }}>Loading chart...</div>
            ) : (
              <svg
                viewBox={`0 0 ${salesChart.w} ${salesChart.h}`}
                style={{ width: '100%', height: 'auto' }}
                role="img"
                aria-label="Revenue analytics multi-line chart"
              >
                <line
                  x1="14"
                  y1={salesChart.h - 28}
                  x2={salesChart.w - 14}
                  y2={salesChart.h - 28}
                  stroke="#e2e8f0"
                />
                {salesChart.total.pathD && (
                  <path
                    d={salesChart.total.pathD}
                    fill="none"
                    stroke="#ec4899"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                )}
                {salesChart.plan.pathD && (
                  <path
                    d={salesChart.plan.pathD}
                    fill="none"
                    stroke="#26204a"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                )}
                {salesChart.booking.pathD && (
                  <path
                    d={salesChart.booking.pathD}
                    fill="none"
                    stroke="#f97316"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                )}

                {hoveredSalesIdx !== null && salesChart.total.points[hoveredSalesIdx] && (
                  <line
                    x1={salesChart.total.points[hoveredSalesIdx].x}
                    y1={8}
                    x2={salesChart.total.points[hoveredSalesIdx].x}
                    y2={salesChart.h - 28}
                    stroke="#94a3b8"
                    strokeDasharray="3 3"
                  />
                )}

                {salesChart.total.points.map((pt, idx) => {
                  const colW = salesChart.w / Math.max(1, salesChart.total.points.length);
                  return (
                    <g
                      key={monthlySeries.labels[idx]}
                      onMouseEnter={() => setHoveredSalesIdx(idx)}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x={pt.x - colW / 2}
                        y={0}
                        width={colW}
                        height={salesChart.h}
                        fill="transparent"
                      />
                      {hoveredSalesIdx === idx && (
                        <>
                          <circle cx={pt.x} cy={pt.y} r="4.5" fill="#ec4899" stroke="#fff" strokeWidth="1.5" />
                          <circle
                            cx={salesChart.plan.points[idx].x}
                            cy={salesChart.plan.points[idx].y}
                            r="4.5"
                            fill="#26204a"
                            stroke="#fff"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx={salesChart.booking.points[idx].x}
                            cy={salesChart.booking.points[idx].y}
                            r="4.5"
                            fill="#f97316"
                            stroke="#fff"
                            strokeWidth="1.5"
                          />
                        </>
                      )}
                      <text
                        x={pt.x}
                        y={salesChart.h - 8}
                        textAnchor="middle"
                        className="chart-axis-text"
                        style={
                          hoveredSalesIdx === idx
                            ? { fill: '#26204a', fontWeight: 700 }
                            : undefined
                        }
                      >
                        {monthlySeries.labels[idx]}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          {(hoveredSection === 'revenue' || hoveredSalesIdx !== null) && (
            <div className="dash-hover-detail">
              {hoveredSalesIdx !== null ? (
                <>
                  <strong>{monthlySeries.labels[hoveredSalesIdx]} Breakdown:</strong>
                  <span>Plan: {formatCurrency(monthlySeries.planRev[hoveredSalesIdx])}</span>
                  <span>Booking: {formatCurrency(monthlySeries.bookRev[hoveredSalesIdx])}</span>
                  <strong>Total: {formatCurrency(monthlySeries.totalRev[hoveredSalesIdx])}</strong>
                </>
              ) : (
                <span>Hover any month on the chart to inspect revenue breakdown</span>
              )}
            </div>
          )}
        </div>

        {/* Card 6: Earnings Summary (Stacked Metrics + Mini Dual-Tone Bars) */}
        <div
          className="dash-card"
          onMouseEnter={() => setHoveredSection('earnings')}
          onMouseLeave={() => {
            setHoveredSection(null);
            setHoveredEarningItem(null);
          }}
        >
          <div className="dash-card-header">
            <h2 className="dash-card-title">Earnings Summary</h2>
            <button type="button" className="btn-link" onClick={() => navigate('/plans')}>
              Plans →
            </button>
          </div>

          <div
            className="dash-earning-block"
            onMouseEnter={() =>
              setHoveredEarningItem(
                `Plan Revenue: ${formatCurrency(planRevenue)} across ${paidOrders.length} paid orders`
              )
            }
            onMouseLeave={() => setHoveredEarningItem(null)}
            onClick={() => navigate('/plans')}
          >
            <div className="dash-earning-label">Plan Revenue</div>
            <div className="dash-earning-val">
              {loading ? '—' : formatCurrency(planRevenue)}
            </div>
            <div className="dash-earning-sub">
              {paidOrders.length} paid plan purchases
            </div>
          </div>

          <div
            className="dash-earning-block"
            onMouseEnter={() =>
              setHoveredEarningItem(
                `Booking Revenue: ${formatCurrency(bookingRevenue)} from ${paidBookingsCount} paid appointments`
              )
            }
            onMouseLeave={() => setHoveredEarningItem(null)}
            onClick={() => navigate('/bookings')}
          >
            <div className="dash-earning-label">Booking Revenue</div>
            <div className="dash-earning-val">
              {loading ? '—' : formatCurrency(bookingRevenue)}
            </div>
            <div className="dash-earning-sub">
              {paidBookingsCount} paid appointments
            </div>
          </div>

          <div className="dash-mini-bars" aria-label="Monthly booking volume bars">
            {monthlySeries.bookCounts.map((cnt, idx) => {
              const pct = Math.max(12, Math.round((cnt / maxMiniBar) * 100));
              return (
                <div
                  key={monthlySeries.labels[idx]}
                  className="dash-mini-bar-track"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() =>
                    setHoveredEarningItem(
                      `${monthlySeries.labels[idx]}: ${cnt} bookings • ${formatCurrency(
                        monthlySeries.totalRev[idx]
                      )} revenue`
                    )
                  }
                  onMouseLeave={() => setHoveredEarningItem(null)}
                >
                  <div className="dash-mini-bar-fill" style={{ height: `${pct}%` }} />
                </div>
              );
            })}
          </div>

          {(hoveredSection === 'earnings' || hoveredEarningItem) && (
            <div className="dash-hover-detail">
              <span>
                {hoveredEarningItem ||
                  `Combined Earnings: ${formatCurrency(totalRevenue)} • Hover bars for monthly stats`}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
