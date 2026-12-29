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

function Subscription() {
  const [orders, setOrders] = useState([]);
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
      const response = await fetch(`${API_BASE_URL}/pricing/orders`);
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to fetch subscription details.');
      }
      setOrders(Array.isArray(result.orders) ? result.orders : []);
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

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Subscriptions & Renewals</h1>
          <p className="page-subtitle">
            Track user plan details, expiring subscriptions (≤ {EXPIRING_SOON_DAYS} days), and renew plans
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={fetchSubscriptions}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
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

      <div className="stats-grid">
        <div className="stat-card clickable-card" onClick={() => setFilterTab('all')}>
          <div className="stat-label">Total Subscriptions</div>
          <div className="stat-value">{loading ? '—' : counts.all}</div>
          <div className="stat-meta">All user plan records</div>
        </div>
        <div className="stat-card clickable-card" onClick={() => setFilterTab('active')}>
          <div className="stat-label">Active Plans</div>
          <div className="stat-value text-success">{loading ? '—' : counts.active}</div>
          <div className="stat-meta">&gt; {EXPIRING_SOON_DAYS} days remaining</div>
        </div>
        <div className="stat-card clickable-card" onClick={() => setFilterTab('expiring')}>
          <div className="stat-label">Expiring Soon</div>
          <div className="stat-value text-warning">{loading ? '—' : counts.expiring}</div>
          <div className="stat-meta">Needs renewal (≤ {EXPIRING_SOON_DAYS} days)</div>
        </div>
        <div className="stat-card clickable-card" onClick={() => setFilterTab('expired')}>
          <div className="stat-label">Expired Plans</div>
          <div className="stat-value" style={{ color: 'var(--danger)' }}>
            {loading ? '—' : counts.expired}
          </div>
          <div className="stat-meta">Ready for renewal</div>
        </div>
      </div>

      <div className="card">
        <div className="month-pills-bar" style={{ borderBottom: '1px solid var(--border-color)' }}>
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

        <div className="toolbar">
          <div className="search-box">
            <input
              type="text"
              className="input"
              placeholder="Search by customer, clinic, client ID, mobile, email, plan, or order #..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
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
                  <th>Order # / Client ID</th>
                  <th>User / Clinic</th>
                  <th>Plan & Duration</th>
                  <th>Amount</th>
                  <th>Start Date</th>
                  <th>Expiry Date</th>
                  <th>Time Left</th>
                  <th>Action</th>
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
                        <div className="mono">{order.orderNumber || '—'}</div>
                        <div className="secondary-cell mono">{order.clientId || 'No Client ID'}</div>
                      </td>
                      <td>
                        <div className="primary-cell">{order.customerName || '—'}</div>
                        <div className="secondary-cell">
                          {order.clinicName ? `${order.clinicName} • ` : ''}
                          {order.mobile || '—'}
                        </div>
                      </td>
                      <td>
                        <div className="primary-cell">{order.planName || order.planId || '—'}</div>
                        <div className="secondary-cell">
                          {order.periodMonths ? `${order.periodMonths} month(s)` : '—'}
                        </div>
                      </td>
                      <td>{formatCurrency(order.pricing?.totalAmount)}</td>
                      <td className="secondary-cell">
                        {formatDate(order.startDate || order.createdAt)}
                      </td>
                      <td className="primary-cell">{formatDate(order._expiry.endDate)}</td>
                      <td>
                        <span className={`badge ${order._expiry.badgeClass}`}>
                          {order._expiry.label}
                        </span>
                      </td>
                      <td>
                        <div className="status-actions">
                          <button
                            type="button"
                            className={`btn btn-sm ${
                              needsRenewal ? 'btn-primary' : 'btn-secondary'
                            }`}
                            onClick={(e) => {
                              e.stopPropagation();
                              openRenewModal(order);
                            }}
                          >
                            Renew
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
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
                      <option value={1}>1 Month</option>
                      <option value={6}>6 Months</option>
                      <option value={12}>12 Months (1 Year)</option>
                      <option value={48}>48 Months (4 Years)</option>
                    </select>
                  </div>
                  <div className="detail-item">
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
                  {renewing ? 'Renewing...' : `Confirm Renewal (+${renewMonths} mo)`}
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
