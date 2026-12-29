import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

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

function Clients() {
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [onboardingId, setOnboardingId] = useState('');
  const [onboardResult, setOnboardResult] = useState(null);
  const [copiedPassword, setCopiedPassword] = useState(false);

  const fetchClients = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/clients`);
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to fetch clients.');
      }
      setClients(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      setError(err.message || 'Unable to connect to http://localhost:6098/api/clients');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  const handleOnboardClient = async (client) => {
    if (!client || client.isOnboarded) return;
    setOnboardingId(client._id);
    setError('');
    setOnboardResult(null);
    setCopiedPassword(false);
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
      const generatedPassword = result.generatedPassword || updated.generatedPassword || '';

      setClients((prev) =>
        prev.map((item) =>
          item._id === client._id
            ? {
                ...item,
                isOnboarded: true,
                status: updated.status || 'approved',
                email: updated.email || item.email,
              }
            : item
        )
      );

      setOnboardResult({
        name: updated.name || client.name || client.clientId,
        email: updated.email || client.email,
        clientId: updated.clientId || client.clientId,
        password: generatedPassword,
      });
    } catch (err) {
      setError(err.message || 'Failed to onboard client.');
    } finally {
      setOnboardingId('');
    }
  };

  const handleCopyPassword = async (password) => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopiedPassword(true);
    } catch {
      setCopiedPassword(false);
    }
  };

  const filteredClients = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return clients.filter((client) => {
      const matchesStatus =
        statusFilter === 'all' || (client.status || 'pending') === statusFilter;
      if (!matchesStatus) return false;
      if (!query) return true;

      const searchableFields = [
        client.clientId,
        client.name,
        client.doctorName,
        client.companyName,
        client.email,
        client.mobile,
        client.city,
      ];
      return searchableFields.some(
        (val) => typeof val === 'string' && val.toLowerCase().includes(query)
      );
    });
  }, [clients, searchQuery, statusFilter]);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Clients</h1>
          <p className="page-subtitle">
            Manage registered clients
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={fetchClients}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={fetchClients}>
            Retry
          </button>
        </div>
      )}

      {onboardResult && (
        <div className="info-banner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <strong>{onboardResult.name}</strong> ({onboardResult.clientId || onboardResult.email}) onboarded!
            {onboardResult.password && (
              <span>
                {' '}Generated 6-digit password: <strong className="mono">{onboardResult.password}</strong>
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {onboardResult.password && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => handleCopyPassword(onboardResult.password)}
              >
                {copiedPassword ? 'Copied!' : 'Copy Password'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => setOnboardResult(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <input
              type="text"
              className="input"
              placeholder="Search by Client ID, name, doctor, company, email, mobile, or city..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="filter-group">
            <select
              className="select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="all">All Statuses ({clients.length})</option>
              <option value="pending">
                Pending ({clients.filter((c) => c.status === 'pending').length})
              </option>
              <option value="approved">
                Approved ({clients.filter((c) => c.status === 'approved').length})
              </option>
              <option value="rejected">
                Rejected ({clients.filter((c) => c.status === 'rejected').length})
              </option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Loading clients...</div>
        ) : filteredClients.length === 0 ? (
          <div className="empty-state">
            {clients.length === 0
              ? 'No clients returned from the API.'
              : 'No clients match your search or filter.'}
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Client ID</th>
                  <th>Name / Doctor</th>
                  <th>Company</th>
                  <th>Contact</th>
                  <th>City</th>
                  <th>Status</th>
                  <th>Payment</th>
                  <th>Onboarded</th>
                  <th>Created</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((client) => (
                  <tr
                    key={client._id}
                    className="clickable-row"
                    onClick={() => navigate(`/clients/${client._id}`)}
                  >
                    <td className="mono">{client.clientId || '—'}</td>
                    <td>
                      <div className="primary-cell">{client.name || '—'}</div>
                      {client.doctorName && (
                        <div className="secondary-cell">Dr. {client.doctorName}</div>
                      )}
                    </td>
                    <td>{client.companyName || '—'}</td>
                    <td>
                      <div className="primary-cell">{client.mobile || '—'}</div>
                      <div className="secondary-cell">{client.email || '—'}</div>
                    </td>
                    <td>{client.city || '—'}</td>
                    <td>
                      <span className={`badge badge-${client.status || 'pending'}`}>
                        {client.status || 'pending'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-payment-${client.paymentStatus || 'pending'}`}>
                        {client.paymentStatus || 'pending'}
                      </span>
                    </td>
                    <td>
                      {client.isOnboarded ? (
                        <span className="badge badge-approved">Yes</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-success"
                          disabled={onboardingId === client._id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOnboardClient(client);
                          }}
                          title="Set Onboarded to Yes and generate 6-digit password"
                        >
                          {onboardingId === client._id ? 'Onboarding...' : 'No · Onboard'}
                        </button>
                      )}
                    </td>
                    <td className="secondary-cell">{formatDate(client.createdAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/clients/${client._id}`);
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
    </div>
  );
}

export default Clients;
