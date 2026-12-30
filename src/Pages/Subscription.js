import React, { useEffect, useState, useCallback, useMemo } from 'react';

const API_BASE_URL = 'http://localhost:6098/api';
const EXPIRING_SOON_DAYS = 30;

function formatDate(dateValue) {
  if (!dateValue) return '—';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatCurrency(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}

function getInitial(name, fallback = 'S') {
  const cleaned = typeof name === 'string' ? name.trim() : '';
  return cleaned ? cleaned.charAt(0).toUpperCase() : fallback;
}

function getExpiryPillClass(category) {
  if (category === 'active') return 'green';
  if (category === 'expiring' || category === 'pending') return 'amber';
  return 'red';
}

function escapeCsvCell(value) {
  const str = value == null ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getEffectiveEndDate(order) {
  if (order.endDate) {
    const d = new Date(order.endDate);
    if (!Number.isNaN(d.getTime())) return d;
  }
  const base = order.startDate || order.createdAt;
  if (!base) return null;
  const d = new Date(base);
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + (Number(order.periodMonths) || 1));
  return d;
}

function getDaysRemaining(endDate) {
  if (!endDate) return null;
  const now = new Date();
  const diffMs = endDate.getTime() - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

function getExpiryState(order) {
  const endDate = getEffectiveEndDate(order);
  const daysLeft = getDaysRemaining(endDate);
  const status = (order.status || 'pending').toLowerCase();

  if (status === 'cancelled') {
    return { category: 'cancelled', label: 'Cancelled', badgeClass: 'badge-rejected', endDate, daysLeft };
  }
  if (status === 'pending' && order.paymentStatus !== 'paid') {
    return { category: 'pending', label: 'Pending Payment', badgeClass: 'badge-pending', endDate, daysLeft };
  }
  if (daysLeft !== null && daysLeft <= 0) {
    return {
      category: 'expired',
      label: daysLeft === 0 ? 'Expires Today' : `Expired ${Math.abs(daysLeft)}d ago`,
      badgeClass: 'badge-rejected',
      endDate,
      daysLeft,
    };
  }
  if (daysLeft !== null && daysLeft <= EXPIRING_SOON_DAYS) {
    return {
      category: 'expiring',
      label: `${daysLeft}d left`,
      badgeClass: 'badge-pending',
      endDate,
      daysLeft,
    };
  }
  return {
    category: 'active',
    label: daysLeft !== null ? `${daysLeft}d left` : 'Active',
    badgeClass: 'badge-approved',
    endDate,
    daysLeft,
  };
}

const RENEWAL_DURATIONS = [
  { value: 1, label: '1 Month' },
  { value: 6, label: '6 Months' },
  { value: 12, label: '12 Months (1 Year)' },
  { value: 48, label: '48 Months (4 Years)' },
];

function calculateRenewalQuote(order, periodMonths, plans) {
  if (!order) return null;

  const targetPlanId = String(order.planId || '').trim().toLowerCase();
  const targetPlanName = String(order.planName || '').trim().toLowerCase();
  const matchedPlan = (plans || []).find((plan) => {
    const id = String(plan.id || plan.planId || '').trim().toLowerCase();
    const name = String(plan.name || '').trim().toLowerCase();
    return (targetPlanId && id === targetPlanId) || (targetPlanName && name === targetPlanName);
  });

  let monthlyPrice = 0;
  if (matchedPlan && Number(matchedPlan.price?.now) > 0) {
    monthlyPrice = Number(matchedPlan.price.now) * 30;
  } else if (Number(order.pricing?.monthlyPrice) > 0) {
    monthlyPrice = Number(order.pricing.monthlyPrice);
  } else if (Number(order.pricing?.dailyRateNow) > 0) {
    monthlyPrice = Number(order.pricing.dailyRateNow) * 30;
  } else if (Number(order.pricing?.basePrice) > 0 && Number(order.periodMonths) > 0) {
    monthlyPrice = Number(order.pricing.basePrice) / Number(order.periodMonths);
  }

  if (!Number.isFinite(monthlyPrice) || monthlyPrice <= 0) {
    return null;
  }

  const months = Number(periodMonths) || 1;
  const gstRate = Number(order.pricing?.gstRate ?? 0.18);
  const basePrice = monthlyPrice * months;
  const gstAmount = Math.round(basePrice * gstRate);
  const totalAmount = basePrice + gstAmount;

  return {
    monthlyPrice,
    basePrice,
    gstRate,
    gstAmount,
    totalAmount,
  };
}

function Subscription() {
  const [orders, setOrders] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bannerMessage, setBannerMessage] = useState('');

  const [filterTab, setFilterTab] = useState('all'); // all | expiring | expired | active | pending
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [renewTarget, setRenewTarget] = useState(null);
  const [renewMonths, setRenewMonths] = useState(12);
  const [renewNotes, setRenewNotes] = useState('');
  const [renewing, setRenewing] = useState(false);
  const [renewError, setRenewError] = useState('');

  const fetchSubscriptions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ordersRes, plansRes] = await Promise.all([
        fetch(`${API_BASE_URL}/pricing/orders`),
        fetch(`${API_BASE_URL}/pricing/plans`).catch(() => null),
      ]);
      const result = await ordersRes.json();
      if (!ordersRes.ok || !result.success) {
        throw new Error(result.message || 'Failed to fetch subscription details.');
      }
      setOrders(Array.isArray(result.orders) ? result.orders : []);

      if (plansRes && plansRes.ok) {
        const plansResult = await plansRes.json();
        if (plansResult.success && Array.isArray(plansResult.plans)) {
          setPlans(plansResult.plans);
        }
      }
    } catch (err) {
      setError(err.message || 'Unable to connect to http://localhost:6098/api/pricing/orders');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSubscriptions();
  }, [fetchSubscriptions]);

  const enrichedOrders = useMemo(
    () =>
      orders.map((order) => ({
        ...order,
        _expiry: getExpiryState(order),
      })),
    [orders]
  );

  const counts = useMemo(() => {
    const expiring = enrichedOrders.filter((o) => o._expiry.category === 'expiring').length;
    const expired = enrichedOrders.filter((o) => o._expiry.category === 'expired').length;
    const active = enrichedOrders.filter((o) => o._expiry.category === 'active').length;
    const pending = enrichedOrders.filter((o) => o._expiry.category === 'pending').length;
    return {
      all: enrichedOrders.length,
      expiring,
      expired,
      active,
      pending,
    };
  }, [enrichedOrders]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return enrichedOrders.filter((order) => {
      if (filterTab !== 'all' && order._expiry.category !== filterTab) return false;
      if (!query) return true;

      const searchable = [
        order.orderNumber,
        order.customerName,
        order.clinicName,
        order.clientId,
        order.planName,
        order.planId,
        order.mobile,
        order.email,
      ];
      return searchable.some(
        (val) => typeof val === 'string' && val.toLowerCase().includes(query)
      );
    });
  }, [enrichedOrders, filterTab, searchQuery]);

  const openRenewModal = (order) => {
    setRenewTarget(order);
    setRenewMonths(Number(order.periodMonths) || 12);
    setRenewNotes('');
    setRenewError('');
  };

  const previewNewEndDate = useMemo(() => {
    if (!renewTarget) return null;
    const now = new Date();
    const currentEnd = renewTarget._expiry?.endDate;
    const base = currentEnd && currentEnd > now ? new Date(currentEnd) : now;
    const next = new Date(base);
    next.setMonth(next.getMonth() + Number(renewMonths || 1));
    return next;
  }, [renewTarget, renewMonths]);

  const renewalQuote = useMemo(
    () => (renewTarget ? calculateRenewalQuote(renewTarget, renewMonths, plans) : null),
    [renewTarget, renewMonths, plans]
  );

  const handleConfirmRenewal = async (e) => {
    e.preventDefault();
    if (!renewTarget) return;
    setRenewing(true);
    setRenewError('');
    setBannerMessage('');

    try {
      const response = await fetch(`${API_BASE_URL}/pricing/orders/${renewTarget._id}/renew`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodMonths: Number(renewMonths),
          notes: renewNotes,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to renew subscription.');
      }

      const updatedOrder = result.order;
      setOrders((prev) =>
        prev.map((o) => (o._id === updatedOrder._id ? updatedOrder : o))
      );
      setBannerMessage(
        `Renewed ${updatedOrder.customerName || updatedOrder.orderNumber} (${
          updatedOrder.planName || updatedOrder.planId
        }) for ${renewMonths} month(s). New expiry: ${formatDate(updatedOrder.endDate)}.`
      );
      setRenewTarget(null);
    } catch (err) {
      setRenewError(err.message || 'Unable to renew subscription.');
    } finally {
      setRenewing(false);
    }
  };

  const hasActiveFilters = filterTab !== 'all' || searchQuery.trim() !== '';

  const handleResetFilters = () => {
    setFilterTab('all');
    setSearchQuery('');
  };

  const handleExportCsv = () => {
    if (filteredOrders.length === 0) return;
    const headers = [
      'Order #',
      'Client ID',
      'Customer Name',
      'Clinic Name',
      'Mobile',
      'Email',
      'Plan',
      'Duration (Months)',
      'Amount',
      'Start Date',
      'Expiry Date',
      'Status / Time Left',
    ];
    const rows = filteredOrders.map((o) => [
      o.orderNumber || '',
      o.clientId || '',
      o.customerName || '',
      o.clinicName || '',
      o.mobile || '',
      o.email || '',
      o.planName || o.planId || '',
      o.periodMonths ?? '',
      o.pricing?.totalAmount ?? 0,
      formatDate(o.startDate || o.createdAt),
      formatDate(o._expiry?.endDate),
      o._expiry?.label || '',
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `subscriptions-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page-container">
      {/* Top Bar: Title Left + Compact Filters & Export Right */}
      <div className="clients-topbar">
        <h1 className="clients-title">
          Subscriptions &amp; <span className="clients-title-accent">Renewals</span>
        </h1>

        <div className="clients-toolbar-controls">
          <div className="clients-search-wrap">
            <span className="clients-search-icon" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </span>
            <input
              type="text"
              className="clients-control-input"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <select
            className="clients-control-select"
            value={filterTab}
            onChange={(e) => setFilterTab(e.target.value)}
            aria-label="Filter subscriptions"
          >
            <option value="all">Status: All ({counts.all})</option>
            <option value="active">Active ({counts.active})</option>
            <option value="expiring">Expiring Soon ({counts.expiring})</option>
            <option value="expired">Expired ({counts.expired})</option>
            <option value="pending">Pending ({counts.pending})</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              className="clients-icon-btn"
              onClick={handleResetFilters}
            >
              Clear
            </button>
          )}

          <button
            type="button"
            className="clients-icon-btn"
            onClick={fetchSubscriptions}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>

          <button
            type="button"
            className="clients-export-btn"
            onClick={handleExportCsv}
            disabled={loading || filteredOrders.length === 0}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Export
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={fetchSubscriptions}>
            Retry
          </button>
        </div>
      )}

      {bannerMessage && <div className="info-banner">{bannerMessage}</div>}

      {/* 4 KPI Stats Cards */}
      <div className="clients-kpi-grid">
        <div
          className={`clients-kpi-card${filterTab === 'all' ? ' is-active' : ''}`}
          onClick={() => setFilterTab('all')}
          title="Show all subscriptions"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">TOTAL SUBSCRIPTIONS</span>
            <span className="clients-kpi-badge blue" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
                <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : counts.all}</div>
          <div className="clients-kpi-sub">all user plan records</div>
        </div>

        <div
          className={`clients-kpi-card${filterTab === 'active' ? ' is-active' : ''}`}
          onClick={() => setFilterTab((prev) => (prev === 'active' ? 'all' : 'active'))}
          title="Filter by active plans"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">ACTIVE PLANS</span>
            <span className="clients-kpi-badge green" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : counts.active}</div>
          <div className="clients-kpi-sub">&gt; {EXPIRING_SOON_DAYS} days remaining</div>
        </div>

        <div
          className={`clients-kpi-card${filterTab === 'expiring' ? ' is-active' : ''}`}
          onClick={() => setFilterTab((prev) => (prev === 'expiring' ? 'all' : 'expiring'))}
          title="Filter by expiring soon"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">EXPIRING SOON</span>
            <span className="clients-kpi-badge amber" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : counts.expiring}</div>
          <div className="clients-kpi-sub">needs renewal (&le; {EXPIRING_SOON_DAYS} days)</div>
        </div>

        <div
          className={`clients-kpi-card${filterTab === 'expired' ? ' is-active' : ''}`}
          onClick={() => setFilterTab((prev) => (prev === 'expired' ? 'all' : 'expired'))}
          title="Filter by expired plans"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">EXPIRED PLANS</span>
            <span className="clients-kpi-badge indigo" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : counts.expired}</div>
          <div className="clients-kpi-sub">ready for renewal</div>
        </div>
      </div>

      {/* Table Card */}
      <div className="clients-table-card">
        <div className="month-pills-bar" style={{ borderBottom: '1px solid #f1f5f9' }}>
          {[
            { id: 'all', label: `All (${counts.all})` },
            { id: 'expiring', label: `Expiring Soon (${counts.expiring})` },
            { id: 'expired', label: `Expired (${counts.expired})` },
            { id: 'active', label: `Active (${counts.active})` },
            { id: 'pending', label: `Pending (${counts.pending})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`month-pill ${filterTab === tab.id ? 'active' : ''}`}
              onClick={() => setFilterTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="empty-state">Loading subscription plans...</div>
        ) : filteredOrders.length === 0 ? (
          <div className="empty-state">No subscriptions match your filter.</div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ORDER # / CLIENT ID</th>
                  <th>USER / CLINIC</th>
                  <th>PLAN &amp; DURATION</th>
                  <th>AMOUNT</th>
                  <th>START DATE</th>
                  <th>EXPIRY DATE</th>
                  <th>TIME LEFT</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => {
                  const needsRenewal =
                    order._expiry.category === 'expiring' ||
                    order._expiry.category === 'expired';
                  return (
                    <tr
                      key={order._id}
                      className="clickable-row"
                      onClick={() => setSelectedOrder(order)}
                    >
                      <td>
                        <div className="mono" style={{ fontWeight: 600, color: '#26204a' }}>
                          {order.orderNumber || '—'}
                        </div>
                        <div className="secondary-cell mono">{order.clientId || 'No Client ID'}</div>
                      </td>
                      <td>
                        <div className="client-name-cell">
                          <span className="client-avatar" aria-hidden="true">
                            {getInitial(order.customerName || order.clinicName)}
                          </span>
                          <div>
                            <div className="primary-cell">{order.customerName || '—'}</div>
                            <div className="secondary-cell">
                              {order.clinicName ? `${order.clinicName} • ` : ''}
                              {order.mobile || '—'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="primary-cell">{order.planName || order.planId || '—'}</div>
                        <div className="secondary-cell">
                          {order.periodMonths ? `${order.periodMonths} month(s)` : '—'}
                        </div>
                      </td>
                      <td style={{ fontWeight: 600, color: '#26204a' }}>
                        {formatCurrency(order.pricing?.totalAmount)}
                      </td>
                      <td className="secondary-cell">
                        {formatDate(order.startDate || order.createdAt)}
                      </td>
                      <td className="primary-cell">{formatDate(order._expiry.endDate)}</td>
                      <td>
                        <span className={`clients-pill ${getExpiryPillClass(order._expiry.category)}`}>
                          <span className="clients-pill-dot" />
                          {order._expiry.label}
                        </span>
                      </td>
                      <td>
                        <div className="status-actions">
                          <button
                            type="button"
                            className={needsRenewal ? 'clients-onboard-btn' : 'clients-pill blue'}
                            style={needsRenewal ? undefined : { border: 'none', cursor: 'pointer' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              openRenewModal(order);
                            }}
                          >
                            Renew
                          </button>
                          <button
                            type="button"
                            className="clients-details-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedOrder(order);
                            }}
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filteredOrders.length > 0 && (
          <div className="clients-table-footer">
            <span>
              Showing <strong>{filteredOrders.length}</strong> of <strong>{orders.length}</strong> subscriptions
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                className="clients-icon-btn"
                onClick={handleResetFilters}
              >
                Reset all filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Renewal Modal */}
      {renewTarget && (
        <div
          className="modal-backdrop"
          onClick={() => setRenewTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="renew-modal-title"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="renew-modal-title" className="modal-title">
                  Renew Subscription
                </h2>
                <p className="modal-subtitle">
                  {renewTarget.customerName || 'Customer'} •{' '}
                  {renewTarget.planName || renewTarget.planId}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setRenewTarget(null)}
                aria-label="Close renewal modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmRenewal}>
              <div className="modal-body">
                {renewError && (
                  <div className="alert alert-error" style={{ marginBottom: '14px' }}>
                    <span>{renewError}</span>
                  </div>
                )}

                <div className="details-grid" style={{ marginBottom: '18px' }}>
                  <div className="detail-item">
                    <span className="detail-label">Order # / Client ID</span>
                    <span className="detail-value mono">
                      {renewTarget.orderNumber || '—'} • {renewTarget.clientId || '—'}
                    </span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Current Status</span>
                    <span className="detail-value">
                      <span className={`badge ${renewTarget._expiry.badgeClass}`}>
                        {renewTarget._expiry.label}
                      </span>
                    </span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Current Expiry Date</span>
                    <span className="detail-value">{formatDate(renewTarget._expiry.endDate)}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">New Expiry Date</span>
                    <span className="detail-value text-success">
                      {formatDate(previewNewEndDate)}
                    </span>
                  </div>
                </div>

                <div className="details-grid">
                  <div className="detail-item">
                    <label htmlFor="renew-months" className="detail-label">
                      Renewal Duration
                    </label>
                    <select
                      id="renew-months"
                      className="select"
                      value={renewMonths}
                      onChange={(e) => setRenewMonths(Number(e.target.value))}
                    >
                      {RENEWAL_DURATIONS.map((opt) => {
                        const optQuote = calculateRenewalQuote(renewTarget, opt.value, plans);
                        return (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                            {optQuote ? ` — ${formatCurrency(optQuote.totalAmount)}` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Renewal Price</span>
                    <span className="detail-value text-success">
                      {renewalQuote ? formatCurrency(renewalQuote.totalAmount) : '—'}
                    </span>
                    {renewalQuote && (
                      <span className="cell-sub">
                        Base {formatCurrency(renewalQuote.basePrice)} +{' '}
                        {Math.round(renewalQuote.gstRate * 100)}% GST (
                        {formatCurrency(renewalQuote.gstAmount)})
                      </span>
                    )}
                  </div>
                  <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                    <label htmlFor="renew-notes" className="detail-label">
                      Renewal Note (Optional)
                    </label>
                    <input
                      id="renew-notes"
                      type="text"
                      className="input"
                      placeholder="e.g. Paid via bank transfer / Admin renewal"
                      value={renewNotes}
                      onChange={(e) => setRenewNotes(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setRenewTarget(null)}
                  disabled={renewing}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={renewing}>
                  {renewing
                    ? 'Renewing...'
                    : `Confirm Renewal (+${renewMonths} mo${
                        renewalQuote ? ` • ${formatCurrency(renewalQuote.totalAmount)}` : ''
                      })`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subscription Details Modal */}
      {selectedOrder && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedOrder(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sub-details-title"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="sub-details-title" className="modal-title">
                  {selectedOrder.customerName || 'Subscription Details'}
                </h2>
                <p className="modal-subtitle mono">
                  {selectedOrder.orderNumber || selectedOrder._id}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close details"
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              <div className="details-grid">
                <div className="detail-item">
                  <span className="detail-label">Plan Name</span>
                  <span className="detail-value">
                    {selectedOrder.planName || selectedOrder.planId || '—'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Duration</span>
                  <span className="detail-value">
                    {selectedOrder.periodMonths ? `${selectedOrder.periodMonths} month(s)` : '—'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Client ID</span>
                  <span className="detail-value mono">{selectedOrder.clientId || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Clinic Name</span>
                  <span className="detail-value">{selectedOrder.clinicName || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Mobile / Email</span>
                  <span className="detail-value">
                    {selectedOrder.mobile || '—'} • {selectedOrder.email || '—'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">City</span>
                  <span className="detail-value">{selectedOrder.city || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Start Date</span>
                  <span className="detail-value">
                    {formatDate(selectedOrder.startDate || selectedOrder.createdAt)}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Expiry Date</span>
                  <span className="detail-value">{formatDate(selectedOrder._expiry?.endDate)}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Expiry Status</span>
                  <span className="detail-value">
                    <span className={`badge ${selectedOrder._expiry?.badgeClass || 'badge-neutral'}`}>
                      {selectedOrder._expiry?.label || '—'}
                    </span>
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Total Amount</span>
                  <span className="detail-value text-success">
                    {formatCurrency(selectedOrder.pricing?.totalAmount)}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Notes</span>
                  <span className="detail-value">{selectedOrder.notes || '—'}</span>
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const target = selectedOrder;
                  setSelectedOrder(null);
                  openRenewModal(target);
                }}
              >
                Renew Plan
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedOrder(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Subscription;
