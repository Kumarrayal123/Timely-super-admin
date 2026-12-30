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
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}

function getInitial(name, fallback = 'C') {
  const cleaned = typeof name === 'string' ? name.trim() : '';
  return cleaned ? cleaned.charAt(0).toUpperCase() : fallback;
}

function escapeCsvCell(value) {
  const str = value == null ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function Coupons() {
  const [coupons, setCoupons] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bannerMessage, setBannerMessage] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCouponCode, setSelectedCouponCode] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Create / Edit Coupon Modal
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [couponFormError, setCouponFormError] = useState('');
  const [formState, setFormState] = useState({
    code: '',
    type: 'percent',
    value: '',
    label: '',
    minAmount: '0',
    maxDiscount: '',
    usageLimit: '',
    expiresAt: '',
    isActive: true,
  });

  // Modal to inspect clients for a specific coupon
  const [inspectCoupon, setInspectCoupon] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [couponsRes, ordersRes] = await Promise.all([
        fetch(`${API_BASE_URL}/pricing/coupons`),
        fetch(`${API_BASE_URL}/pricing/orders`),
      ]);
      const [couponsJson, ordersJson] = await Promise.all([
        couponsRes.json(),
        ordersRes.json(),
      ]);

      if (!couponsRes.ok || !couponsJson.success) {
        throw new Error(couponsJson.message || 'Failed to fetch coupons.');
      }
      if (!ordersRes.ok || !ordersJson.success) {
        throw new Error(ordersJson.message || 'Failed to fetch orders.');
      }

      setCoupons(Array.isArray(couponsJson.coupons) ? couponsJson.coupons : []);
      setOrders(Array.isArray(ordersJson.orders) ? ordersJson.orders : []);
    } catch (err) {
      setError(err.message || 'Unable to connect to http://localhost:6098/api/pricing');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // All orders where a coupon was applied
  const couponOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.pricing?.couponCode && String(o.pricing.couponCode).trim().length > 0
      ),
    [orders]
  );

  // Map coupon code -> list of orders using it
  const ordersByCouponCode = useMemo(() => {
    const map = new Map();
    for (const order of couponOrders) {
      const code = String(order.pricing.couponCode).trim().toUpperCase();
      if (!map.has(code)) map.set(code, []);
      map.get(code).push(order);
    }
    return map;
  }, [couponOrders]);

  const totalDiscountGiven = useMemo(
    () =>
      couponOrders.reduce(
        (sum, o) => sum + (Number(o.pricing?.couponDiscount) || 0),
        0
      ),
    [couponOrders]
  );

  const activeCouponsCount = useMemo(
    () => coupons.filter((c) => c.isActive !== false).length,
    [coupons]
  );
  const inactiveCouponsCount = coupons.length - activeCouponsCount;

  const filteredCoupons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return coupons.filter((c) => {
      const isActive = c.isActive !== false;
      if (statusFilter === 'active' && !isActive) return false;
      if (statusFilter === 'inactive' && isActive) return false;
      if (!q) return true;
      return (
        (c.code || '').toLowerCase().includes(q) ||
        (c.label || '').toLowerCase().includes(q)
      );
    });
  }, [coupons, searchQuery, statusFilter]);

  const filteredUsedOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return couponOrders.filter((order) => {
      const code = String(order.pricing?.couponCode || '').trim().toUpperCase();
      if (selectedCouponCode !== 'all' && code !== selectedCouponCode) {
        return false;
      }
      if (!q) return true;
      const fields = [
        code,
        order.orderNumber,
        order.customerName,
        order.clinicName,
        order.clientId,
        order.mobile,
        order.email,
        order.city,
        order.planName,
      ];
      return fields.some(
        (val) => typeof val === 'string' && val.toLowerCase().includes(q)
      );
    });
  }, [couponOrders, selectedCouponCode, searchQuery]);

  const openCreateModal = () => {
    setFormState({
      code: '',
      type: 'percent',
      value: '',
      label: '',
      minAmount: '0',
      maxDiscount: '',
      usageLimit: '',
      expiresAt: '',
      isActive: true,
    });
    setCouponFormError('');
    setCouponModalOpen(true);
  };

  const openEditModal = (coupon) => {
    setFormState({
      code: coupon.code || '',
      type: coupon.type || 'percent',
      value: coupon.value !== undefined ? String(coupon.value) : '',
      label: coupon.label || '',
      minAmount: coupon.minAmount !== undefined ? String(coupon.minAmount) : '0',
      maxDiscount:
        coupon.maxDiscount !== null && coupon.maxDiscount !== undefined
          ? String(coupon.maxDiscount)
          : '',
      usageLimit:
        coupon.usageLimit !== null && coupon.usageLimit !== undefined
          ? String(coupon.usageLimit)
          : '',
      expiresAt: coupon.expiresAt
        ? new Date(coupon.expiresAt).toISOString().slice(0, 10)
        : '',
      isActive: coupon.isActive !== false,
    });
    setCouponFormError('');
    setCouponModalOpen(true);
  };

  const handleSaveCoupon = async (e) => {
    e.preventDefault();
    setSavingCoupon(true);
    setCouponFormError('');
    setBannerMessage('');

    try {
      const payload = {
        code: formState.code.trim().toUpperCase(),
        type: formState.type,
        value: Number(formState.value),
        label: formState.label.trim(),
        minAmount: Number(formState.minAmount || 0),
        maxDiscount: formState.maxDiscount ? Number(formState.maxDiscount) : null,
        usageLimit: formState.usageLimit ? Number(formState.usageLimit) : null,
        expiresAt: formState.expiresAt || null,
        isActive: formState.isActive,
      };

      const response = await fetch(`${API_BASE_URL}/pricing/coupons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to save coupon.');
      }

      setBannerMessage(`Coupon "${result.coupon.code}" saved successfully.`);
      setCouponModalOpen(false);
      await fetchData();
    } catch (err) {
      setCouponFormError(err.message || 'Unable to save coupon.');
    } finally {
      setSavingCoupon(false);
    }
  };

  const inspectOrders = useMemo(() => {
    if (!inspectCoupon) return [];
    return ordersByCouponCode.get(String(inspectCoupon.code).toUpperCase()) || [];
  }, [inspectCoupon, ordersByCouponCode]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedCouponCode !== 'all' ||
    statusFilter !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCouponCode('all');
    setStatusFilter('all');
  };

  const handleExportCsv = () => {
    if (filteredUsedOrders.length === 0) return;
    const headers = [
      'Coupon Code',
      'Customer Name',
      'Clinic Name',
      'Client ID',
      'Mobile',
      'Email',
      'City',
      'Plan',
      'Duration (Months)',
      'Order #',
      'Discount Saved',
      'Total Paid',
      'Payment Status',
      'Used At',
    ];
    const rows = filteredUsedOrders.map((o) => [
      o.pricing?.couponCode || '',
      o.customerName || '',
      o.clinicName || '',
      o.clientId || '',
      o.mobile || '',
      o.email || '',
      o.city || '',
      o.planName || o.planId || '',
      o.periodMonths ?? '',
      o.orderNumber || '',
      o.pricing?.couponDiscount ?? 0,
      o.pricing?.totalAmount ?? 0,
      o.paymentStatus || 'pending',
      o.createdAt ? new Date(o.createdAt).toISOString() : '',
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `coupon-usage-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page-container">
      {/* Top Bar: Title Left + Compact Filters & Actions Right */}
      <div className="clients-topbar">
        <h1 className="clients-title">
          Coupons &amp; <span className="clients-title-accent">Usage</span>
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter coupons by status"
          >
            <option value="all">Status: All ({coupons.length})</option>
            <option value="active">Active ({activeCouponsCount})</option>
            <option value="inactive">Inactive ({inactiveCouponsCount})</option>
          </select>

          <select
            className="clients-control-select"
            value={selectedCouponCode}
            onChange={(e) => setSelectedCouponCode(e.target.value)}
            aria-label="Filter client usage by coupon code"
          >
            <option value="all">Code: All</option>
            {coupons.map((c) => (
              <option key={c._id || c.code} value={String(c.code).toUpperCase()}>
                {c.code}
              </option>
            ))}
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
            onClick={openCreateModal}
            style={{ borderColor: '#d5cef0', color: '#26204a', background: '#f3f1fb', fontWeight: 600 }}
          >
            + Add Coupon
          </button>

          <button
            type="button"
            className="clients-icon-btn"
            onClick={fetchData}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>

          <button
            type="button"
            className="clients-export-btn"
            onClick={handleExportCsv}
            disabled={loading || filteredUsedOrders.length === 0}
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
          <button type="button" className="btn btn-sm btn-secondary" onClick={fetchData}>
            Retry
          </button>
        </div>
      )}

      {bannerMessage && <div className="info-banner">{bannerMessage}</div>}

      {/* 4 KPI Stats Cards */}
      <div className="clients-kpi-grid">
        <div
          className={`clients-kpi-card${statusFilter === 'all' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter('all')}
          title="Show all coupons"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">TOTAL COUPONS</span>
            <span className="clients-kpi-badge blue" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                <line x1="7" y1="7" x2="7.01" y2="7" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : coupons.length}</div>
          <div className="clients-kpi-sub">configured discount codes</div>
        </div>

        <div
          className={`clients-kpi-card${statusFilter === 'active' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter((prev) => (prev === 'active' ? 'all' : 'active'))}
          title="Filter by active coupons"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">ACTIVE COUPONS</span>
            <span className="clients-kpi-badge green" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : activeCouponsCount}</div>
          <div className="clients-kpi-sub">available for checkout</div>
        </div>

        <div className="clients-kpi-card">
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">TOTAL REDEMPTIONS</span>
            <span className="clients-kpi-badge indigo" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : couponOrders.length}</div>
          <div className="clients-kpi-sub">orders with coupon applied</div>
        </div>

        <div className="clients-kpi-card">
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">TOTAL DISCOUNT GIVEN</span>
            <span className="clients-kpi-badge amber" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="1" x2="12" y2="23" />
                <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">
            {loading ? '—' : formatCurrency(totalDiscountGiven)}
          </div>
          <div className="clients-kpi-sub">savings claimed by clients</div>
        </div>
      </div>

      {/* Coupons Table */}
      <div className="clients-table-card">
        <div className="card-header">
          <h2 className="card-title">Coupons ({filteredCoupons.length})</h2>
        </div>

        {loading ? (
          <div className="empty-state">Loading coupons...</div>
        ) : filteredCoupons.length === 0 ? (
          <div className="empty-state">No coupons found.</div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>CODE</th>
                  <th>LABEL</th>
                  <th>DISCOUNT</th>
                  <th>MIN / MAX</th>
                  <th>USED COUNT</th>
                  <th>EXPIRES AT</th>
                  <th>STATUS</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {filteredCoupons.map((coupon) => {
                  const codeKey = String(coupon.code || '').toUpperCase();
                  const matchedOrders = ordersByCouponCode.get(codeKey) || [];
                  const discountText =
                    coupon.type === 'percent'
                      ? `${coupon.value}% OFF`
                      : `${formatCurrency(coupon.value)} OFF`;
                  const isActive = coupon.isActive !== false;
                  return (
                    <tr key={coupon._id || coupon.code}>
                      <td className="mono primary-cell" style={{ color: '#26204a' }}>
                        {coupon.code}
                      </td>
                      <td>{coupon.label || '—'}</td>
                      <td>
                        <span className="clients-pill blue">{discountText}</span>
                      </td>
                      <td>
                        <div className="primary-cell">
                          Min: {formatCurrency(coupon.minAmount)}
                        </div>
                        <div className="secondary-cell">
                          Max:{' '}
                          {coupon.maxDiscount !== null && coupon.maxDiscount !== undefined
                            ? formatCurrency(coupon.maxDiscount)
                            : 'No cap'}
                        </div>
                      </td>
                      <td>
                        <div className="primary-cell">
                          {matchedOrders.length} order(s)
                        </div>
                        <div className="secondary-cell">
                          Counter: {coupon.usedCount || 0}
                          {coupon.usageLimit ? ` / ${coupon.usageLimit}` : ' / ∞'}
                        </div>
                      </td>
                      <td className="secondary-cell">
                        {coupon.expiresAt ? formatDate(coupon.expiresAt) : 'No expiry'}
                      </td>
                      <td>
                        <span className={`clients-pill ${isActive ? 'green' : 'red'}`}>
                          <span className="clients-pill-dot" />
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>
                        <div className="status-actions">
                          <button
                            type="button"
                            className="clients-pill blue"
                            style={{ border: 'none', cursor: 'pointer' }}
                            onClick={() => setInspectCoupon(coupon)}
                          >
                            Used Clients ({matchedOrders.length})
                          </button>
                          <button
                            type="button"
                            className="clients-details-btn"
                            onClick={() => openEditModal(coupon)}
                          >
                            Edit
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

      {/* Coupons Used Client Details Table */}
      <div className="clients-table-card">
        <div className="card-header">
          <h2 className="card-title">
            Coupon Used Client Details ({filteredUsedOrders.length})
          </h2>
        </div>

        {loading ? (
          <div className="empty-state">Loading client coupon usage...</div>
        ) : filteredUsedOrders.length === 0 ? (
          <div className="empty-state">No clients have used coupons matching your filter.</div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>COUPON CODE</th>
                  <th>CLIENT / CUSTOMER</th>
                  <th>CLIENT ID</th>
                  <th>CONTACT</th>
                  <th>PLAN &amp; DURATION</th>
                  <th>DISCOUNT SAVED</th>
                  <th>TOTAL PAID</th>
                  <th>USED AT</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsedOrders.map((order) => (
                  <tr key={order._id}>
                    <td className="mono">
                      <span className="clients-pill green">
                        {order.pricing?.couponCode}
                      </span>
                    </td>
                    <td>
                      <div className="client-name-cell">
                        <span className="client-avatar" aria-hidden="true">
                          {getInitial(order.customerName || order.clinicName)}
                        </span>
                        <div>
                          <div className="primary-cell">{order.customerName || '—'}</div>
                          <div className="secondary-cell">{order.clinicName || '—'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="mono">{order.clientId || '—'}</td>
                    <td>
                      <div className="primary-cell">{order.mobile || '—'}</div>
                      <div className="secondary-cell">
                        {order.email || '—'}
                        {order.city ? ` • ${order.city}` : ''}
                      </div>
                    </td>
                    <td>
                      <div className="primary-cell">{order.planName || order.planId || '—'}</div>
                      <div className="secondary-cell">
                        {order.periodMonths ? `${order.periodMonths} month(s)` : '—'} •{' '}
                        {order.orderNumber || '—'}
                      </div>
                    </td>
                    <td className="primary-cell text-warning">
                      -{formatCurrency(order.pricing?.couponDiscount)}
                    </td>
                    <td>
                      <div className="primary-cell text-success">
                        {formatCurrency(order.pricing?.totalAmount)}
                      </div>
                      <div className="secondary-cell">{order.paymentStatus || 'pending'}</div>
                    </td>
                    <td className="secondary-cell">{formatDate(order.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filteredUsedOrders.length > 0 && (
          <div className="clients-table-footer">
            <span>
              Showing <strong>{filteredUsedOrders.length}</strong> of <strong>{couponOrders.length}</strong> redemptions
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

      {/* Modal: Clients Who Used Specific Coupon */}
      {inspectCoupon && (
        <div
          className="modal-backdrop"
          onClick={() => setInspectCoupon(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="inspect-coupon-title"
        >
          <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="inspect-coupon-title" className="modal-title">
                  Clients Using Coupon: {inspectCoupon.code}
                </h2>
                <p className="modal-subtitle">
                  {inspectCoupon.label} • {inspectOrders.length} redemption(s)
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setInspectCoupon(null)}
                aria-label="Close coupon usage modal"
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              {inspectOrders.length === 0 ? (
                <div className="empty-state">
                  No clients have redeemed {inspectCoupon.code} yet.
                </div>
              ) : (
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Order #</th>
                        <th>Client ID</th>
                        <th>Customer / Clinic</th>
                        <th>Mobile / Email</th>
                        <th>Plan</th>
                        <th>Discount</th>
                        <th>Total</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inspectOrders.map((order) => (
                        <tr key={order._id}>
                          <td className="mono">{order.orderNumber || '—'}</td>
                          <td className="mono">{order.clientId || '—'}</td>
                          <td>
                            <div className="primary-cell">{order.customerName || '—'}</div>
                            <div className="secondary-cell">{order.clinicName || '—'}</div>
                          </td>
                          <td>
                            <div className="primary-cell">{order.mobile || '—'}</div>
                            <div className="secondary-cell">{order.email || '—'}</div>
                          </td>
                          <td>
                            {order.planName || order.planId || '—'} (
                            {order.periodMonths || 1}m)
                          </td>
                          <td className="text-warning">
                            -{formatCurrency(order.pricing?.couponDiscount)}
                          </td>
                          <td className="text-success">
                            {formatCurrency(order.pricing?.totalAmount)}
                          </td>
                          <td className="secondary-cell">{formatDate(order.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <div />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setInspectCoupon(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Coupon */}
      {couponModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setCouponModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="coupon-form-title"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="coupon-form-title" className="modal-title">
                  Save Coupon
                </h2>
                <p className="modal-subtitle">Create or update a discount coupon code</p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setCouponModalOpen(false)}
                aria-label="Close coupon form"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCoupon}>
              <div className="modal-body">
                {couponFormError && (
                  <div className="alert alert-error" style={{ marginBottom: '14px' }}>
                    <span>{couponFormError}</span>
                  </div>
                )}

                <div className="details-grid">
                  <div className="detail-item">
                    <label htmlFor="coupon-code" className="detail-label">
                      Coupon Code *
                    </label>
                    <input
                      id="coupon-code"
                      type="text"
                      className="input"
                      required
                      placeholder="e.g. TIMELY20"
                      value={formState.code}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, code: e.target.value.toUpperCase() }))
                      }
                    />
                  </div>
                  <div className="detail-item">
                    <label htmlFor="coupon-label" className="detail-label">
                      Label *
                    </label>
                    <input
                      id="coupon-label"
                      type="text"
                      className="input"
                      required
                      placeholder="e.g. 20% Off Launch Offer"
                      value={formState.label}
                      onChange={(e) => setFormState((s) => ({ ...s, label: e.target.value }))}
                    />
                  </div>
                  <div className="detail-item">
                    <label htmlFor="coupon-type" className="detail-label">
                      Discount Type *
                    </label>
                    <select
                      id="coupon-type"
                      className="select"
                      value={formState.type}
                      onChange={(e) => setFormState((s) => ({ ...s, type: e.target.value }))}
                    >
                      <option value="percent">Percent (%)</option>
                      <option value="flat">Flat (₹)</option>
                    </select>
                  </div>
                  <div className="detail-item">
                    <label htmlFor="coupon-value" className="detail-label">
                      Discount Value *
                    </label>
                    <input
                      id="coupon-value"
                      type="number"
                      min="0"
                      required
                      className="input"
                      value={formState.value}
                      onChange={(e) => setFormState((s) => ({ ...s, value: e.target.value }))}
                    />
                  </div>
                  <div className="detail-item">
                    <label htmlFor="coupon-min" className="detail-label">
                      Min Order Amount (₹)
                    </label>
                    <input
                      id="coupon-min"
                      type="number"
                      min="0"
                      className="input"
                      value={formState.minAmount}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, minAmount: e.target.value }))
                      }
                    />
                  </div>
                  <div className="detail-item">
                    <label htmlFor="coupon-max" className="detail-label">
                      Max Discount (₹)
                    </label>
                    <input
                      id="coupon-max"
                      type="number"
                      min="0"
                      className="input"
                      placeholder="Optional"
                      value={formState.maxDiscount}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, maxDiscount: e.target.value }))
                      }
                    />
                  </div>
                  <div className="detail-item">
                    <label htmlFor="coupon-limit" className="detail-label">
                      Usage Limit
                    </label>
                    <input
                      id="coupon-limit"
                      type="number"
                      min="1"
                      className="input"
                      placeholder="Unlimited"
                      value={formState.usageLimit}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, usageLimit: e.target.value }))
                      }
                    />
                  </div>
                  <div className="detail-item">
                    <label htmlFor="coupon-expiry" className="detail-label">
                      Expires At
                    </label>
                    <input
                      id="coupon-expiry"
                      type="date"
                      className="input"
                      value={formState.expiresAt}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, expiresAt: e.target.value }))
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setCouponModalOpen(false)}
                  disabled={savingCoupon}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingCoupon}>
                  {savingCoupon ? 'Saving...' : 'Save Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Coupons;
