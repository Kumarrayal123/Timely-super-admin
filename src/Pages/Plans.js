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

function formatCurrency(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN')}`;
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

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Plans, Purchases & Revenue</h1>
          <p className="page-subtitle">
            Subscription plans, purchased orders, and revenue overview 
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={fetchPlansAndOrders}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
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

      {/* Revenue KPI Summary */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Revenue (Paid)</div>
          <div className="stat-value text-success">
            {loading ? '—' : formatCurrency(totalRevenue)}
          </div>
          <div className="stat-meta">{paidOrders.length} paid purchases</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">GST Collected (18%)</div>
          <div className="stat-value text-info">
            {loading ? '—' : formatCurrency(totalGst)}
          </div>
          <div className="stat-meta">From paid orders</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Subscriptions</div>
          <div className="stat-value">{loading ? '—' : activeSubscriptions}</div>
          <div className="stat-meta">Out of {orders.length} total orders</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Discounts Given</div>
          <div className="stat-value text-warning">
            {loading ? '—' : formatCurrency(totalDiscounts)}
          </div>
          <div className="stat-meta">Plan + coupon discounts</div>
        </div>
      </div>

      {/* Revenue Breakdown by Plan */}
      {revenueByPlan.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Revenue Breakdown by Plan</h2>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Plan Name</th>
                  <th>Total Orders</th>
                  <th>Paid Orders</th>
                  <th>Total Revenue</th>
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
      <div className="card">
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
                      {plan.tag && <span className="badge badge-approved">{plan.tag}</span>}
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
                    className="btn btn-sm btn-secondary"
                    onClick={() => setSelectedPlan(plan)}
                  >
                    View Features
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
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
      <div className="card">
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

        <div className="toolbar">
          <div className="search-box">
            <input
              type="text"
              className="input"
              placeholder="Search by order #, customer, clinic, mobile, email, client ID, or plan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="filter-group">
            <select
              className="select"
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              aria-label="Filter by payment status"
            >
              <option value="all">All Payments ({orders.length})</option>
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
          </div>

          <div className="filter-group">
            <select
              className="select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by subscription status"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="cancelled">Cancelled</option>
              <option value="expired">Expired</option>
            </select>
          </div>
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
                  <th>Order #</th>
                  <th>Customer / Clinic</th>
                  <th>Client ID</th>
                  <th>Plan & Duration</th>
                  <th>Revenue (Total)</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Purchased At</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => (
                  <tr
                    key={order._id}
                    className="clickable-row"
                    onClick={() => setSelectedOrder(order)}
                  >
                    <td className="mono">{order.orderNumber || '—'}</td>
                    <td>
                      <div className="primary-cell">{order.customerName || '—'}</div>
                      <div className="secondary-cell">
                        {order.clinicName ? `${order.clinicName} • ` : ''}
                        {order.mobile || '—'}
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
                      <div className="primary-cell">
                        {formatCurrency(order.pricing?.totalAmount)}
                      </div>
                      <div className="secondary-cell">
                        GST: {formatCurrency(order.pricing?.gstAmount)}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge badge-payment-${order.paymentStatus || 'pending'}`}
                      >
                        {order.paymentStatus || 'pending'}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          order.status === 'active'
                            ? 'badge-approved'
                            : order.status === 'cancelled' || order.status === 'expired'
                            ? 'badge-rejected'
                            : 'badge-pending'
                        }`}
                      >
                        {order.status || 'pending'}
                      </span>
                    </td>
                    <td className="secondary-cell">{formatDate(order.createdAt)}</td>
                    <td>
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
