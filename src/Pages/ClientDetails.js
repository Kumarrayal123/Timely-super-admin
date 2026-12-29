import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [actionMessage, setActionMessage] = useState('');

  const fetchClientDetails = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/clients/${id}`);
      const result = await response.json();
      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.message || 'Failed to load client details.');
      }
      setClient(result.data);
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
                {client.status !== 'approved' && (
                  <button
                    type="button"
                    className="btn btn-sm btn-success"
                    disabled={statusUpdating}
                    onClick={() => handleUpdateStatus('approved')}
                  >
                    {statusUpdating ? 'Updating...' : 'Approve Client'}
                  </button>
                )}
                {client.status !== 'rejected' && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    disabled={statusUpdating}
                    onClick={() => handleUpdateStatus('rejected')}
                  >
                    {statusUpdating ? 'Updating...' : 'Reject Client'}
                  </button>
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
    </div>
  );
}

export default ClientDetails;
