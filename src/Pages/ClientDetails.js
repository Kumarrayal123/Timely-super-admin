import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { downloadQuotationPdf, downloadInvoicePdf } from '../utils/quotationPdf';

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

function ClientDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [client, setClient] = useState(null);
  const [clientOrders, setClientOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [actionMessage, setActionMessage] = useState('');

  const fetchClientDetails = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [response, ordersRes] = await Promise.all([
        fetch(`${API_BASE_URL}/clients/${id}`),
        fetch(`${API_BASE_URL}/pricing/orders`).catch(() => null),
      ]);
      const result = await response.json();
      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.message || 'Failed to load client details.');
      }
      const loadedClient = result.data;
      setClient(loadedClient);

      if (ordersRes && ordersRes.ok) {
        const ordersJson = await ordersRes.json();
        if (ordersJson.success && Array.isArray(ordersJson.orders)) {
          const cid = (loadedClient.clientId || '').trim().toUpperCase();
          const email = (loadedClient.email || '').trim().toLowerCase();
          const mobile = (loadedClient.mobile || '').trim();
          const matched = ordersJson.orders.filter((o) => {
            if (cid && o.clientId && String(o.clientId).trim().toUpperCase() === cid) return true;
            if (email && o.email && String(o.email).trim().toLowerCase() === email) return true;
            if (mobile && o.mobile && String(o.mobile).trim() === mobile) return true;
            return false;
          });
          setClientOrders(matched);
        }
      }
    } catch (err) {
      setError(err.message || 'Unable to fetch client details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchClientDetails();
  }, [fetchClientDetails]);

  const handleUpdateStatus = async (nextStatus) => {
    if (!client) return;
    setStatusUpdating(true);
    setActionMessage('');
    try {
      const response = await fetch(`${API_BASE_URL}/clients/${client._id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to update client status.');
      }
      setClient(result.data);
      setActionMessage(`Client marked as ${nextStatus}.`);
    } catch (err) {
      setActionMessage(err.message || 'Failed to update status.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleOnboardClient = async () => {
    if (!client || client.isOnboarded) return;
    setStatusUpdating(true);
    setActionMessage('');
    try {
      const response = await fetch(`${API_BASE_URL}/clients/${client._id}/onboard`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: client.email,
          paymentStatus: client.paymentStatus,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to onboard client.');
      }
      const updated = result.data || {};
      const generatedPassword = result.generatedPassword || updated.generatedPassword;
      setClient((prev) => ({ ...prev, ...updated, isOnboarded: true }));
      setActionMessage(
        generatedPassword
          ? `Client onboarded! Generated 6-digit password: ${generatedPassword}`
          : 'Client onboarded successfully.'
      );
    } catch (err) {
      setActionMessage(err.message || 'Failed to onboard client.');
    } finally {
      setStatusUpdating(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {client ? client.name || client.companyName || 'Client Details' : 'Client Details'}
          </h1>
          <p className="page-subtitle mono">{client?.clientId || id}</p>
        </div>
        <div className="header-actions">
          {client?.clientId && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate(`/doctors?clientId=${encodeURIComponent(client.clientId)}`)}
            >
              View Doctors
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/clients')}
          >
            ← Back to Clients
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={fetchClientDetails}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={fetchClientDetails}>
            Retry
          </button>
        </div>
      )}

      {actionMessage && <div className="info-banner">{actionMessage}</div>}

      <div className="card">
        {loading ? (
          <div className="empty-state">Loading client details...</div>
        ) : !client ? (
          <div className="empty-state">Client not found.</div>
        ) : (
          <>
            <div className="card-header">
              <h2 className="card-title">Client Information</h2>
              <div className="status-actions">
                {!client.isOnboarded && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={statusUpdating}
                    onClick={handleOnboardClient}
                  >
                    {statusUpdating ? 'Onboarding...' : 'Onboard Client'}
                  </button>
                )}
                {(client.status || 'pending') === 'approved' ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    disabled={statusUpdating}
                    onClick={() => handleUpdateStatus('inactive')}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                    </svg>
                    {statusUpdating ? 'Updating...' : 'Set Inactive'}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-sm btn-success"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      disabled={statusUpdating}
                      onClick={() => handleUpdateStatus('approved')}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      {statusUpdating ? 'Updating...' : 'Approve Client'}
                    </button>
                    {(client.status || 'pending') === 'pending' && (
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                        disabled={statusUpdating}
                        onClick={() => handleUpdateStatus('rejected')}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <line x1="18" y1="6" x2="6" y2="18" />
                          <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                        {statusUpdating ? 'Updating...' : 'Reject Client'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="modal-body">
              <div className="details-grid">
                <div className="detail-item">
                  <span className="detail-label">Client ID</span>
                  <span className="detail-value mono">{client.clientId || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Database ID</span>
                  <span className="detail-value mono">{client._id || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Name</span>
                  <span className="detail-value">{client.name || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Doctor Name</span>
                  <span className="detail-value">{client.doctorName || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Company Name</span>
                  <span className="detail-value">{client.companyName || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">City</span>
                  <span className="detail-value">{client.city || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Mobile</span>
                  <span className="detail-value">{client.mobile || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Email</span>
                  <span className="detail-value">{client.email || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Approval Status</span>
                  <span className="detail-value">
                    <span className={`badge badge-${client.status || 'pending'}`}>
                      {client.status || 'pending'}
                    </span>
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Payment Status</span>
                  <span className="detail-value">
                    <span className={`badge badge-payment-${client.paymentStatus || 'pending'}`}>
                      {client.paymentStatus || 'pending'}
                    </span>
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Onboarded</span>
                  <span className="detail-value">{client.isOnboarded ? 'Yes' : 'No'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Last Login</span>
                  <span className="detail-value">{formatDate(client.lastLogin)}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Created At</span>
                  <span className="detail-value">{formatDate(client.createdAt)}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Updated At</span>
                  <span className="detail-value">{formatDate(client.updatedAt)}</span>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {!loading && client && (
        <div className="card" style={{ marginTop: '20px' }}>
          <div className="card-header">
            <h2 className="card-title">Purchased Plan &amp; Subscription Orders</h2>
          </div>
          <div className="modal-body">
            {clientOrders.length === 0 ? (
              <div className="empty-state" style={{ padding: '20px 0' }}>
                No plan orders found for this client.
              </div>
            ) : (
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>ORDER #</th>
                      <th>PLAN</th>
                      <th>PERIOD</th>
                      <th>TOTAL AMOUNT</th>
                      <th>METHOD</th>
                      <th>PAYMENT</th>
                      <th>STATUS</th>
                      <th>VALIDITY</th>
                      <th>DOCUMENTS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientOrders.map((order) => (
                      <tr key={order._id}>
                        <td className="mono">{order.orderNumber || '—'}</td>
                        <td>{order.planName || order.planId || '—'}</td>
                        <td>{order.periodMonths ? `${order.periodMonths} month(s)` : '—'}</td>
                        <td>
                          {order.pricing?.totalAmount != null
                            ? `₹${Number(order.pricing.totalAmount).toLocaleString('en-IN')}`
                            : '—'}
                        </td>
                        <td style={{ textTransform: 'capitalize' }}>{order.paymentMethod || '—'}</td>
                        <td>
                          <span className={`badge badge-payment-${order.paymentStatus || 'pending'}`}>
                            {order.paymentStatus || 'pending'}
                          </span>
                        </td>
                        <td>
                          <span className={`badge badge-${order.status === 'active' ? 'approved' : 'pending'}`}>
                            {order.status || 'pending'}
                          </span>
                        </td>
                        <td>
                          {order.startDate
                            ? `${formatDate(order.startDate)} → ${formatDate(order.endDate)}`
                            : '—'}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-sm btn-secondary"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                              title="Download / Print Quotation PDF"
                              onClick={() =>
                                downloadQuotationPdf({
                                  quotationNumber: order.orderNumber
                                    ? `QTN-${order.orderNumber}`
                                    : undefined,
                                  createdAt: order.createdAt,
                                  client: {
                                    clientId: client.clientId || order.clientId,
                                    name: client.name || order.customerName,
                                    doctorName: client.doctorName || '',
                                    companyName: client.companyName || order.clinicName,
                                    mobile: client.mobile || order.mobile,
                                    email: client.email || order.email,
                                    city: client.city || order.city,
                                  },
                                  plan: {
                                    planId: order.planId,
                                    name: order.planName || order.planId,
                                  },
                                  periodMonths: order.periodMonths || 1,
                                  pricing: order.pricing || {},
                                  products: order.products || [],
                                  notes: order.notes || '',
                                })
                              }
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                <polyline points="14 2 14 8 20 8" />
                                <line x1="16" y1="13" x2="8" y2="13" />
                                <line x1="16" y1="17" x2="8" y2="17" />
                              </svg>
                              Quote PDF
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                              title="Download / Print Tax Invoice PDF"
                              onClick={() =>
                                downloadInvoicePdf({
                                  invoiceNumber: order.orderNumber
                                    ? `INV-${order.orderNumber}`
                                    : undefined,
                                  createdAt: order.createdAt,
                                  client: {
                                    clientId: client.clientId || order.clientId,
                                    name: client.name || order.customerName,
                                    doctorName: client.doctorName || '',
                                    companyName: client.companyName || order.clinicName,
                                    mobile: client.mobile || order.mobile,
                                    email: client.email || order.email,
                                    city: client.city || order.city,
                                  },
                                  plan: {
                                    planId: order.planId,
                                    name: order.planName || order.planId,
                                  },
                                  periodMonths: order.periodMonths || 1,
                                  pricing: order.pricing || {},
                                  products: order.products || [],
                                  paymentStatus: order.paymentStatus || client.paymentStatus || 'pending',
                                  paymentMethod: order.paymentMethod || 'admin',
                                  razorpayPaymentId: order.razorpayPaymentId || '',
                                  startDate: order.startDate || null,
                                  endDate: order.endDate || null,
                                  notes: order.notes || '',
                                })
                              }
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
                                <path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" />
                                <path d="M12 17V7" />
                              </svg>
                              Bill / Invoice PDF
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default ClientDetails;
