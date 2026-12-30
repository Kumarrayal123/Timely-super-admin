import React, { useEffect, useState, useCallback, useMemo } from 'react';

const API_BASE_URL = 'http://localhost:6098/api';

function formatDate(dateValue) {
  if (!dateValue) return '—';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateParts(dateValue) {
  if (!dateValue) return { date: '—', time: '' };
  const dt = new Date(dateValue);
  if (Number.isNaN(dt.getTime())) return { date: '—', time: '' };
  return {
    date: dt.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    time: dt.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

function formatCurrency(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN')}`;
}

function getInitial(name, fallback = 'C') {
  const cleaned = typeof name === 'string' ? name.trim() : '';
  return cleaned ? cleaned.charAt(0).toUpperCase() : fallback;
}

function getPaymentPillClass(paymentStatus) {
  const p = (paymentStatus || 'pending').toLowerCase();
  if (p === 'paid') return 'green';
  if (p === 'failed') return 'red';
  return 'amber';
}

function getOrderStatusPillClass(status) {
  const s = (status || 'pending').toLowerCase();
  if (s === 'active') return 'green';
  if (s === 'cancelled' || s === 'expired') return 'red';
  return 'amber';
}

function escapeCsvCell(value) {
  const str = value == null ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function Plans() {
  const [plans, setPlans] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');

  const [selectedPlan, setSelectedPlan] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);

  const fetchPlansAndOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [plansRes, ordersRes] = await Promise.all([
        fetch(`${API_BASE_URL}/pricing/plans`),
        fetch(`${API_BASE_URL}/pricing/orders`),
      ]);

      const plansJson = await plansRes.json();
      const ordersJson = await ordersRes.json();

      if (!plansRes.ok || !plansJson.success) {
        throw new Error(plansJson.message || 'Failed to fetch plans.');
      }
      if (!ordersRes.ok || !ordersJson.success) {
        throw new Error(ordersJson.message || 'Failed to fetch purchased orders.');
      }

      setPlans(Array.isArray(plansJson.plans) ? plansJson.plans : []);
      setOrders(Array.isArray(ordersJson.orders) ? ordersJson.orders : []);
    } catch (err) {
      setError(err.message || 'Unable to connect to http://localhost:6098/api/pricing');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlansAndOrders();
  }, [fetchPlansAndOrders]);

  const paidOrders = useMemo(
    () => orders.filter((o) => (o.paymentStatus || '').toLowerCase() === 'paid'),
    [orders]
  );

  const totalRevenue = useMemo(
    () => paidOrders.reduce((sum, o) => sum + (Number(o.pricing?.totalAmount) || 0), 0),
    [paidOrders]
  );

  const totalGst = useMemo(
    () => paidOrders.reduce((sum, o) => sum + (Number(o.pricing?.gstAmount) || 0), 0),
    [paidOrders]
  );

  const totalDiscounts = useMemo(
    () =>
      paidOrders.reduce(
        (sum, o) =>
          sum +
          (Number(o.pricing?.planDiscount) || 0) +
          (Number(o.pricing?.couponDiscount) || 0),
        0
      ),
    [paidOrders]
  );

  const activeSubscriptions = useMemo(
    () => orders.filter((o) => (o.status || '').toLowerCase() === 'active').length,
    [orders]
  );

  const revenueByPlan = useMemo(() => {
    const map = new Map();
    for (const order of orders) {
      const key = order.planName || order.planId || 'Other';
      if (!map.has(key)) {
        map.set(key, { planName: key, totalOrders: 0, paidOrders: 0, revenue: 0 });
      }
      const entry = map.get(key);
      entry.totalOrders += 1;
      if ((order.paymentStatus || '').toLowerCase() === 'paid') {
        entry.paidOrders += 1;
        entry.revenue += Number(order.pricing?.totalAmount) || 0;
      }
    }
    return Array.from(map.values());
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const pay = (order.paymentStatus || 'pending').toLowerCase();
      const ordStatus = (order.status || 'pending').toLowerCase();
      if (paymentFilter !== 'all' && pay !== paymentFilter) return false;
      if (statusFilter !== 'all' && ordStatus !== statusFilter) return false;
      if (planFilter !== 'all' && (order.planId || '') !== planFilter) return false;

      if (!query) return true;
      const searchable = [
        order.orderNumber,
        order.customerName,
        order.clinicName,
        order.mobile,
        order.email,
        order.clientId,
        order.planName,
        order.city,
      ];
      return searchable.some(
        (val) => typeof val === 'string' && val.toLowerCase().includes(query)
      );
    });
  }, [orders, searchQuery, paymentFilter, statusFilter, planFilter]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    paymentFilter !== 'all' ||
    statusFilter !== 'all' ||
    planFilter !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setPaymentFilter('all');
    setStatusFilter('all');
    setPlanFilter('all');
  };

  const handleExportCsv = () => {
    if (filteredOrders.length === 0) return;
    const headers = [
      'Order #',
      'Customer Name',
      'Clinic Name',
      'Mobile',
      'Email',
      'Client ID',
      'Plan',
      'Duration (Months)',
      'Total Amount',
      'GST Amount',
      'Payment Status',
      'Subscription Status',
      'Purchased At',
    ];
    const rows = filteredOrders.map((o) => [
      o.orderNumber || '',
      o.customerName || '',
      o.clinicName || '',
      o.mobile || '',
      o.email || '',
      o.clientId || '',
      o.planName || o.planId || '',
      o.periodMonths ?? '',
      o.pricing?.totalAmount ?? 0,
      o.pricing?.gstAmount ?? 0,
      o.paymentStatus || 'pending',
      o.status || 'pending',
      o.createdAt ? new Date(o.createdAt).toISOString() : '',
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `plan-purchases-${new Date().toISOString().slice(0, 10)}.csv`);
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
          Plans &amp; <span className="clients-title-accent">Purchases</span>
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
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            aria-label="Filter by plan"
          >
            <option value="all">Plan: All ({plans.length})</option>
            {plans.map((p) => {
              const pid = p.id || p.planId || '';
              return (
                <option key={pid || p.name} value={pid}>
                  {p.name}
                </option>
              );
            })}
          </select>

          <select
            className="clients-control-select"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            aria-label="Filter by payment status"
          >
            <option value="all">Payment: All ({orders.length})</option>
            <option value="paid">
              Paid ({orders.filter((o) => o.paymentStatus === 'paid').length})
            </option>
            <option value="pending">
              Pending ({orders.filter((o) => o.paymentStatus === 'pending').length})
            </option>
            <option value="failed">
              Failed ({orders.filter((o) => o.paymentStatus === 'failed').length})
            </option>
          </select>

          <select
            className="clients-control-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by subscription status"
          >
            <option value="all">Status: All</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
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
            onClick={fetchPlansAndOrders}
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
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={fetchPlansAndOrders}
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 KPI Stats Cards */}
      <div className="clients-kpi-grid">
        <div
          className={`clients-kpi-card${paymentFilter === 'paid' ? ' is-active' : ''}`}
          onClick={() => setPaymentFilter((prev) => (prev === 'paid' ? 'all' : 'paid'))}
          title="Filter by paid purchases"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">TOTAL REVENUE (PAID)</span>
            <span className="clients-kpi-badge green" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="1" x2="12" y2="23" />
                <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">
            {loading ? '—' : formatCurrency(totalRevenue)}
          </div>
          <div className="clients-kpi-sub">{paidOrders.length} paid purchases</div>
        </div>

        <div className="clients-kpi-card">
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">GST COLLECTED (18%)</span>
            <span className="clients-kpi-badge blue" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">
            {loading ? '—' : formatCurrency(totalGst)}
          </div>
          <div className="clients-kpi-sub">from paid orders</div>
        </div>

        <div
          className={`clients-kpi-card${statusFilter === 'active' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter((prev) => (prev === 'active' ? 'all' : 'active'))}
          title="Filter by active subscriptions"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">ACTIVE SUBSCRIPTIONS</span>
            <span className="clients-kpi-badge indigo" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : activeSubscriptions}</div>
          <div className="clients-kpi-sub">out of {orders.length} total orders</div>
        </div>

        <div className="clients-kpi-card">
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">DISCOUNTS GIVEN</span>
            <span className="clients-kpi-badge amber" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                <line x1="7" y1="7" x2="7.01" y2="7" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">
            {loading ? '—' : formatCurrency(totalDiscounts)}
          </div>
          <div className="clients-kpi-sub">plan + coupon discounts</div>
        </div>
      </div>

      {/* Revenue Breakdown by Plan */}
      {revenueByPlan.length > 0 && (
        <div className="clients-table-card">
          <div className="card-header">
            <h2 className="card-title">Revenue Breakdown by Plan</h2>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>PLAN NAME</th>
                  <th>TOTAL ORDERS</th>
                  <th>PAID ORDERS</th>
                  <th>TOTAL REVENUE</th>
                </tr>
              </thead>
              <tbody>
                {revenueByPlan.map((item) => (
                  <tr key={item.planName}>
                    <td className="primary-cell">{item.planName}</td>
                    <td>{item.totalOrders}</td>
                    <td>{item.paidOrders}</td>
                    <td className="primary-cell text-success">
                      {formatCurrency(item.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Available Plans */}
      <div className="clients-table-card">
        <div className="card-header">
          <h2 className="card-title">Available Plans ({plans.length})</h2>
        </div>
        {loading ? (
          <div className="empty-state">Loading plans...</div>
        ) : plans.length === 0 ? (
          <div className="empty-state">No plans found.</div>
        ) : (
          <div className="plans-grid">
            {plans.map((plan) => (
              <div
                key={plan.id || plan.planId}
                className={`plan-card ${plan.featured ? 'plan-card-featured' : ''}`}
              >
                <div className="plan-card-top">
                  <div>
                    <div className="plan-name-row">
                      <h3 className="plan-name">{plan.name}</h3>
                      {plan.tag && (
                        <span className="clients-pill green">
                          <span className="clients-pill-dot" />
                          {plan.tag}
                        </span>
                      )}
                    </div>
                    {plan.subName && <div className="secondary-cell">{plan.subName}</div>}
                  </div>
                </div>

                <div className="plan-price-row">
                  <span className="plan-price-now">
                    {formatCurrency(plan.price?.now)}
                  </span>
                  <span className="plan-price-unit">/ {plan.price?.unit || 'day'}</span>
                  {plan.price?.old ? (
                    <span className="plan-price-old">
                      {formatCurrency(plan.price.old)}
                    </span>
                  ) : null}
                </div>

                {plan.blurb && <p className="plan-blurb">{plan.blurb}</p>}

                <div className="plan-card-actions">
                  <button
                    type="button"
                    className="clients-details-btn"
                    onClick={() => setSelectedPlan(plan)}
                  >
                    View Features
                  </button>
                  <button
                    type="button"
                    className="clients-pill blue"
                    style={{ border: 'none', cursor: 'pointer', padding: '6px 12px' }}
                    onClick={() => setPlanFilter(plan.id || plan.planId || 'all')}
                  >
                    Filter Purchases
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Purchased Details (Orders) */}
      <div className="clients-table-card">
        <div className="card-header">
          <h2 className="card-title">Purchased Details ({filteredOrders.length})</h2>
          {planFilter !== 'all' && (
            <button
              type="button"
              className="btn-link"
              onClick={() => setPlanFilter('all')}
            >
              Show All Plans
            </button>
          )}
        </div>

        {loading ? (
          <div className="empty-state">Loading purchases...</div>
        ) : filteredOrders.length === 0 ? (
          <div className="empty-state">No purchased orders match your filters.</div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ORDER #</th>
                  <th>CUSTOMER / CLINIC</th>
                  <th>CLIENT ID</th>
                  <th>PLAN &amp; DURATION</th>
                  <th>REVENUE (TOTAL)</th>
                  <th>PAYMENT</th>
                  <th>STATUS</th>
                  <th>PURCHASED AT</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => {
                  const purchased = formatDateParts(order.createdAt);
                  return (
                    <tr
                      key={order._id}
                      className="clickable-row"
                      onClick={() => setSelectedOrder(order)}
                    >
                      <td className="mono" style={{ fontWeight: 600, color: '#26204a' }}>
                        {order.orderNumber || '—'}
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
                      <td className="mono">{order.clientId || '—'}</td>
                      <td>
                        <div className="primary-cell">{order.planName || order.planId || '—'}</div>
                        <div className="secondary-cell">
                          {order.periodMonths ? `${order.periodMonths} month(s)` : '—'}
                        </div>
                      </td>
                      <td>
                        <div className="primary-cell" style={{ fontWeight: 600, color: '#26204a' }}>
                          {formatCurrency(order.pricing?.totalAmount)}
                        </div>
                        <div className="secondary-cell">
                          GST: {formatCurrency(order.pricing?.gstAmount)}
                        </div>
                      </td>
                      <td>
                        <span className={`clients-pill ${getPaymentPillClass(order.paymentStatus)}`}>
                          <span className="clients-pill-dot" />
                          {order.paymentStatus || 'pending'}
                        </span>
                      </td>
                      <td>
                        <span className={`clients-pill ${getOrderStatusPillClass(order.status)}`}>
                          <span className="clients-pill-dot" />
                          {order.status || 'pending'}
                        </span>
                      </td>
                      <td>
                        <div className="primary-cell">{purchased.date}</div>
                        {purchased.time && (
                          <div className="secondary-cell">{purchased.time}</div>
                        )}
                      </td>
                      <td>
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
              Showing <strong>{filteredOrders.length}</strong> of <strong>{orders.length}</strong> orders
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

      {/* Plan Features Modal */}
      {selectedPlan && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedPlan(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="plan-modal-title"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="plan-modal-title" className="modal-title">
                  {selectedPlan.name}
                </h2>
                <p className="modal-subtitle">
                  {formatCurrency(selectedPlan.price?.now)} / {selectedPlan.price?.unit || 'day'}
                  {selectedPlan.subName ? ` • ${selectedPlan.subName}` : ''}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSelectedPlan(null)}
                aria-label="Close plan details"
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              {selectedPlan.blurb && <p className="plan-blurb">{selectedPlan.blurb}</p>}
              {Array.isArray(selectedPlan.groups) && selectedPlan.groups.length > 0 ? (
                <div className="details-grid">
                  {selectedPlan.groups.map((group, idx) => (
                    <div key={idx} className="detail-item">
                      <span className="detail-label">{group.title || `Group ${idx + 1}`}</span>
                      <ul className="plan-feature-list">
                        {(group.items || []).map((item, itemIdx) => (
                          <li key={itemIdx}>
                            {typeof item === 'string' ? item : item.label || ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">No feature groups configured for this plan.</div>
              )}
            </div>
            <div className="modal-footer">
              <div />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedPlan(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Purchase / Order Details Modal */}
      {selectedOrder && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedOrder(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-modal-title"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="order-modal-title" className="modal-title">
                  Order {selectedOrder.orderNumber || selectedOrder._id}
                </h2>
                <p className="modal-subtitle">
                  {selectedOrder.planName || selectedOrder.planId} •{' '}
                  {selectedOrder.periodMonths ? `${selectedOrder.periodMonths} month(s)` : '—'}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              <div className="details-grid">
                <div className="detail-item">
                  <span className="detail-label">Customer Name</span>
                  <span className="detail-value">{selectedOrder.customerName || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Clinic Name</span>
                  <span className="detail-value">{selectedOrder.clinicName || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Mobile</span>
                  <span className="detail-value">{selectedOrder.mobile || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Email</span>
                  <span className="detail-value">{selectedOrder.email || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Client ID</span>
                  <span className="detail-value mono">{selectedOrder.clientId || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">City</span>
                  <span className="detail-value">{selectedOrder.city || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Base Price</span>
                  <span className="detail-value">
                    {formatCurrency(selectedOrder.pricing?.basePrice)}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Plan Discount</span>
                  <span className="detail-value">
                    {formatCurrency(selectedOrder.pricing?.planDiscount)}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Coupon</span>
                  <span className="detail-value">
                    {selectedOrder.pricing?.couponCode
                      ? `${selectedOrder.pricing.couponCode} (-${formatCurrency(
                          selectedOrder.pricing?.couponDiscount
                        )})`
                      : 'None'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">GST Amount</span>
                  <span className="detail-value">
                    {formatCurrency(selectedOrder.pricing?.gstAmount)}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Total Amount</span>
                  <span className="detail-value text-success">
                    {formatCurrency(selectedOrder.pricing?.totalAmount)}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Total Saved</span>
                  <span className="detail-value">
                    {formatCurrency(selectedOrder.pricing?.totalSaved)}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Payment Status / Method</span>
                  <span className="detail-value">
                    {selectedOrder.paymentStatus || 'pending'} ({selectedOrder.paymentMethod || '—'})
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Subscription Status</span>
                  <span className="detail-value">{selectedOrder.status || 'pending'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Start Date</span>
                  <span className="detail-value">{formatDate(selectedOrder.startDate)}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">End Date</span>
                  <span className="detail-value">{formatDate(selectedOrder.endDate)}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Razorpay Payment ID</span>
                  <span className="detail-value mono">
                    {selectedOrder.razorpayPaymentId || '—'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Purchased At</span>
                  <span className="detail-value">{formatDate(selectedOrder.createdAt)}</span>
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <div />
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

export default Plans;
