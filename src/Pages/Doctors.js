import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';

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

function Doctors() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialClientId = searchParams.get('clientId') || '';

  const [selectedClientId, setSelectedClientId] = useState(initialClientId);
  const [clients, setClients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedDoctor, setSelectedDoctor] = useState(null);

  useEffect(() => {
    const paramClientId = searchParams.get('clientId') || '';
    setSelectedClientId(paramClientId);
  }, [searchParams]);

  const fetchClients = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/clients`);
      const result = await response.json();
      if (response.ok && result.success && Array.isArray(result.data)) {
        setClients(result.data);
      }
    } catch {
      // Non-blocking: doctors can still load even if client dropdown fails
    }
  }, []);

  const fetchDoctors = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const url = new URL(`${API_BASE_URL}/doctors/getalldoctors`);
      if (selectedClientId.trim()) {
        url.searchParams.set('clientId', selectedClientId.trim());
      }
      url.searchParams.set('limit', '200');

      const response = await fetch(url.toString());
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to fetch doctors.');
      }
      setDoctors(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      setError(err.message || 'Unable to connect to http://localhost:6098/api/doctors/getalldoctors');
    } finally {
      setLoading(false);
    }
  }, [selectedClientId]);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  useEffect(() => {
    fetchDoctors();
  }, [fetchDoctors]);

  const handleClientChange = (value) => {
    setSelectedClientId(value);
    if (value) {
      setSearchParams({ clientId: value });
    } else {
      setSearchParams({});
    }
  };

  const filteredDoctors = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return doctors.filter((doc) => {
      const matchesStatus =
        statusFilter === 'all' || (doc.status || 'active') === statusFilter;
      if (!matchesStatus) return false;
      if (!query) return true;

      const searchableFields = [
        doc.name,
        doc.clientId,
        doc.specialization,
        doc.qualification,
        doc.email,
        doc.phone,
        doc.address,
      ];
      return searchableFields.some(
        (val) => typeof val === 'string' && val.toLowerCase().includes(query)
      );
    });
  }, [doctors, searchQuery, statusFilter]);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Doctors</h1>
          <p className="page-subtitle">
            {selectedClientId
              ? `Showing doctors for Client ID: ${selectedClientId}`
              : 'Showing doctors across all clients (select a Client ID to filter)'}
          </p>
        </div>
        <div className="header-actions">
          {selectedClientId && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handleClientChange('')}
            >
              Clear Client Filter
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={fetchDoctors}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={fetchDoctors}>
            Retry
          </button>
        </div>
      )}

      <div className="card">
        <div className="toolbar">
          <div className="filter-group" style={{ minWidth: '240px' }}>
            <select
              className="select"
              value={selectedClientId}
              onChange={(e) => handleClientChange(e.target.value)}
              aria-label="Filter by Client ID"
            >
              <option value="">All Clients</option>
              {clients
                .filter((c) => c.clientId)
                .map((c) => (
                  <option key={c._id} value={c.clientId}>
                    {c.clientId} — {c.companyName || c.name || 'Unnamed Client'}
                  </option>
                ))}
            </select>
          </div>

          <div className="search-box">
            <input
              type="text"
              className="input"
              placeholder="Search by doctor name, specialization, phone, email, or client ID..."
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
              <option value="all">All Statuses ({doctors.length})</option>
              <option value="active">
                Active ({doctors.filter((d) => (d.status || 'active') === 'active').length})
              </option>
              <option value="inactive">
                Inactive ({doctors.filter((d) => d.status === 'inactive').length})
              </option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Loading doctors...</div>
        ) : filteredDoctors.length === 0 ? (
          <div className="empty-state">
            {selectedClientId
              ? `No doctors found for Client ID "${selectedClientId}".`
              : 'No doctors found.'}
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Client ID</th>
                  <th>Doctor Name</th>
                  <th>Specialization</th>
                  <th>Experience</th>
                  <th>Contact</th>
                  <th>Fee</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredDoctors.map((doc) => (
                  <tr
                    key={doc._id}
                    className="clickable-row"
                    onClick={() => setSelectedDoctor(doc)}
                  >
                    <td className="mono">{doc.clientId || '—'}</td>
                    <td>
                      <div className="primary-cell">{doc.name || '—'}</div>
                      {doc.qualification && (
                        <div className="secondary-cell">{doc.qualification}</div>
                      )}
                    </td>
                    <td>{doc.specialization || '—'}</td>
                    <td>
                      {doc.experience !== undefined && doc.experience !== null
                        ? `${doc.experience} yrs`
                        : '—'}
                    </td>
                    <td>
                      <div className="primary-cell">{doc.phone || '—'}</div>
                      <div className="secondary-cell">{doc.email || '—'}</div>
                    </td>
                    <td>
                      {doc.consultationFee !== undefined && doc.consultationFee !== null
                        ? `₹${doc.consultationFee}`
                        : '—'}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          (doc.status || 'active') === 'active'
                            ? 'badge-approved'
                            : 'badge-rejected'
                        }`}
                      >
                        {doc.status || 'active'}
                      </span>
                    </td>
                    <td>
                      <div className="status-actions">
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            const params = new URLSearchParams({ doctorId: doc._id });
                            if (doc.clientId) params.set('clientId', doc.clientId);
                            navigate(`/bookings?${params.toString()}`);
                          }}
                        >
                          Bookings
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDoctor(doc);
                          }}
                        >
                          Details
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

      {selectedDoctor && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedDoctor(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="doctor-details-title"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="doctor-details-title" className="modal-title">
                  {selectedDoctor.name || 'Doctor Details'}
                </h2>
                <p className="modal-subtitle mono">
                  Client ID: {selectedDoctor.clientId || '—'}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSelectedDoctor(null)}
                aria-label="Close details"
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              <div className="details-grid">
                <div className="detail-item">
                  <span className="detail-label">Client ID</span>
                  <span className="detail-value mono">{selectedDoctor.clientId || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Doctor ID</span>
                  <span className="detail-value mono">{selectedDoctor._id || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Name</span>
                  <span className="detail-value">{selectedDoctor.name || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Specialization</span>
                  <span className="detail-value">{selectedDoctor.specialization || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Qualification</span>
                  <span className="detail-value">{selectedDoctor.qualification || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Experience</span>
                  <span className="detail-value">
                    {selectedDoctor.experience !== undefined && selectedDoctor.experience !== null
                      ? `${selectedDoctor.experience} years`
                      : '—'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Consultation Fee</span>
                  <span className="detail-value">
                    {selectedDoctor.consultationFee !== undefined &&
                    selectedDoctor.consultationFee !== null
                      ? `₹${selectedDoctor.consultationFee}`
                      : '—'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Status</span>
                  <span className="detail-value">
                    <span
                      className={`badge ${
                        (selectedDoctor.status || 'active') === 'active'
                          ? 'badge-approved'
                          : 'badge-rejected'
                      }`}
                    >
                      {selectedDoctor.status || 'active'}
                    </span>
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Phone</span>
                  <span className="detail-value">{selectedDoctor.phone || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Email</span>
                  <span className="detail-value">{selectedDoctor.email || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Available Days</span>
                  <span className="detail-value">
                    {Array.isArray(selectedDoctor.availableDays) &&
                    selectedDoctor.availableDays.length > 0
                      ? selectedDoctor.availableDays.join(', ')
                      : '—'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Available Time</span>
                  <span className="detail-value">{selectedDoctor.availableTime || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Address</span>
                  <span className="detail-value">{selectedDoctor.address || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Validity</span>
                  <span className="detail-value">{selectedDoctor.validity || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Created At</span>
                  <span className="detail-value">{formatDate(selectedDoctor.createdAt)}</span>
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const params = new URLSearchParams({ doctorId: selectedDoctor._id });
                  if (selectedDoctor.clientId) params.set('clientId', selectedDoctor.clientId);
                  navigate(`/bookings?${params.toString()}`);
                }}
              >
                View Doctor Bookings
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedDoctor(null)}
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

export default Doctors;
