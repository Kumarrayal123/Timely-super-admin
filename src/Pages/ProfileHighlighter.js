import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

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

function getInitial(name, fallback = 'D') {
  const cleaned = typeof name === 'string' ? name.trim().replace(/^Dr\.?\s+/i, '') : '';
  return cleaned ? cleaned.charAt(0).toUpperCase() : fallback;
}

function escapeCsvCell(value) {
  const str = value == null ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function ProfileHighlighter() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialClientId = searchParams.get('clientId') || '';

  const [selectedClientId, setSelectedClientId] = useState(initialClientId);
  const [clients, setClients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightFilter, setHighlightFilter] = useState('all'); // all | starred | active | inactive
  const [specializationFilter, setSpecializationFilter] = useState('all');
  const [updatingId, setUpdatingId] = useState('');
  const [editingId, setEditingId] = useState('');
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
      // Non-blocking
    }
  }, []);

  const fetchDoctors = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const url = new URL(`${API_BASE_URL}/profile-highlighter`);
      if (selectedClientId.trim()) {
        url.searchParams.set('clientId', selectedClientId.trim());
      }
      url.searchParams.set('limit', '200');

      const response = await fetch(url.toString());
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to fetch profile highlighter doctors.');
      }
      setDoctors(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      setError(err.message || 'Unable to connect to http://localhost:6098/api/profile-highlighter');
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

  const handleToggleStar = async (doctor) => {
    if (!doctor?._id) return;
    setUpdatingId(doctor._id);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/profile-highlighter/${doctor._id}/star`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isHighlighted: !doctor.isHighlighted }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to toggle highlight star.');
      }
      const updated = result.data;
      setDoctors((prev) => prev.map((d) => (d._id === doctor._id ? updated : d)));
      if (selectedDoctor?._id === doctor._id) {
        setSelectedDoctor(updated);
      }
      setEditingId('');
    } catch (err) {
      setError(err.message || 'Failed to update star highlight.');
    } finally {
      setUpdatingId('');
    }
  };

  const handleUpdateHighlighterStatus = async (doctor, nextStatus) => {
    if (!doctor?._id) return;
    setUpdatingId(doctor._id);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/profile-highlighter/${doctor._id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ highlighterStatus: nextStatus }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to update highlighter status.');
      }
      const updated = result.data;
      setDoctors((prev) => prev.map((d) => (d._id === doctor._id ? updated : d)));
      if (selectedDoctor?._id === doctor._id) {
        setSelectedDoctor(updated);
      }
      setEditingId('');
    } catch (err) {
      setError(err.message || 'Failed to update highlighter status.');
    } finally {
      setUpdatingId('');
    }
  };

  const doctorStats = useMemo(() => {
    const total = doctors.length;
    const starred = doctors.filter((d) => Boolean(d.isHighlighted)).length;
    const hlActive = doctors.filter((d) => (d.highlighterStatus || 'inactive') === 'active').length;
    const hlInactive = total - hlActive;

    const specMap = new Map();
    for (const d of doctors) {
      const spec = typeof d.specialization === 'string' ? d.specialization.trim() : '';
      if (spec) {
        specMap.set(spec, (specMap.get(spec) || 0) + 1);
      }
    }

    const specializations = Array.from(specMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));

    return {
      total,
      starred,
      hlActive,
      hlInactive,
      specializations,
    };
  }, [doctors]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    highlightFilter !== 'all' ||
    specializationFilter !== 'all' ||
    selectedClientId !== '';

  const handleResetFilters = () => {
    setSearchQuery('');
    setHighlightFilter('all');
    setSpecializationFilter('all');
    if (selectedClientId) {
      handleClientChange('');
    }
  };

  const filteredDoctors = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return doctors.filter((doc) => {
      const hlStatus = (doc.highlighterStatus || 'inactive').toLowerCase();
      if (highlightFilter === 'starred' && !doc.isHighlighted) return false;
      if (highlightFilter === 'active' && hlStatus !== 'active') return false;
      if (highlightFilter === 'inactive' && hlStatus !== 'inactive') return false;

      const docSpec = typeof doc.specialization === 'string' ? doc.specialization.trim() : '';
      const matchesSpec =
        specializationFilter === 'all' || docSpec === specializationFilter;
      if (!matchesSpec) return false;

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
  }, [doctors, searchQuery, highlightFilter, specializationFilter]);

  const handleExportCsv = () => {
    if (filteredDoctors.length === 0) return;
    const headers = [
      'Client ID',
      'Doctor Name',
      'Qualification',
      'Specialization',
      'Phone',
      'Email',
      'Consultation Fee',
      'Starred',
      'Highlighter Status',
      'Created At',
    ];
    const rows = filteredDoctors.map((d) => [
      d.clientId || '',
      d.name || '',
      d.qualification || '',
      d.specialization || '',
      d.phone || '',
      d.email || '',
      d.consultationFee ?? '',
      d.isHighlighted ? 'Yes' : 'No',
      d.highlighterStatus || 'inactive',
      d.createdAt ? new Date(d.createdAt).toISOString() : '',
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `profile-highlighter-${new Date().toISOString().slice(0, 10)}.csv`);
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
          Profile <span className="clients-title-accent">Highlighter</span>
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
            value={selectedClientId}
            onChange={(e) => handleClientChange(e.target.value)}
            aria-label="Filter by Client ID"
          >
            <option value="">Client: All</option>
            {clients
              .filter((c) => c.clientId)
              .map((c) => (
                <option key={c._id} value={c.clientId}>
                  {c.clientId} — {c.companyName || c.name || 'Unnamed'}
                </option>
              ))}
          </select>

          <select
            className="clients-control-select"
            value={specializationFilter}
            onChange={(e) => setSpecializationFilter(e.target.value)}
            aria-label="Filter by specialization"
          >
            <option value="all">Specialty: All ({doctorStats.specializations.length})</option>
            {doctorStats.specializations.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name} ({s.count})
              </option>
            ))}
          </select>

          <select
            className="clients-control-select"
            value={highlightFilter}
            onChange={(e) => setHighlightFilter(e.target.value)}
            aria-label="Filter by highlighter status"
          >
            <option value="all">Highlight: All ({doctorStats.total})</option>
            <option value="starred">Starred ({doctorStats.starred})</option>
            <option value="active">Active ({doctorStats.hlActive})</option>
            <option value="inactive">Inactive ({doctorStats.hlInactive})</option>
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
            onClick={fetchDoctors}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>

          <button
            type="button"
            className="clients-export-btn"
            onClick={handleExportCsv}
            disabled={loading || filteredDoctors.length === 0}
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
          <button type="button" className="btn btn-sm btn-secondary" onClick={fetchDoctors}>
            Retry
          </button>
        </div>
      )}

      {/* 4 KPI Stats Cards */}
      <div className="clients-kpi-grid">
        <div
          className={`clients-kpi-card${!hasActiveFilters ? ' is-active' : ''}`}
          onClick={handleResetFilters}
          title="Show all doctors"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">TOTAL DOCTORS</span>
            <span className="clients-kpi-badge blue" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : doctorStats.total}</div>
          <div className="clients-kpi-sub">
            {filteredDoctors.length} showing in table
          </div>
        </div>

        <div
          className={`clients-kpi-card${highlightFilter === 'starred' ? ' is-active' : ''}`}
          onClick={() => setHighlightFilter((prev) => (prev === 'starred' ? 'all' : 'starred'))}
          title="Filter by starred doctors"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">STARRED PROFILES</span>
            <span className="clients-kpi-badge amber" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.5">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : doctorStats.starred}</div>
          <div className="clients-kpi-sub">highlighted with star</div>
        </div>

        <div
          className={`clients-kpi-card${highlightFilter === 'active' ? ' is-active' : ''}`}
          onClick={() => setHighlightFilter((prev) => (prev === 'active' ? 'all' : 'active'))}
          title="Filter by active highlighters"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">HIGHLIGHTER ACTIVE</span>
            <span className="clients-kpi-badge green" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : doctorStats.hlActive}</div>
          <div className="clients-kpi-sub">active on platform</div>
        </div>

        <div
          className={`clients-kpi-card${highlightFilter === 'inactive' ? ' is-active' : ''}`}
          onClick={() => setHighlightFilter((prev) => (prev === 'inactive' ? 'all' : 'inactive'))}
          title="Filter by inactive highlighters"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">HIGHLIGHTER INACTIVE</span>
            <span className="clients-kpi-badge indigo" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : doctorStats.hlInactive}</div>
          <div className="clients-kpi-sub">not highlighted</div>
        </div>
      </div>

      {/* Table Card */}
      <div className="clients-table-card">
        {loading ? (
          <div className="empty-state">Loading doctors...</div>
        ) : filteredDoctors.length === 0 ? (
          <div className="empty-state">
            {selectedClientId
              ? `No doctors found for Client ID "${selectedClientId}".`
              : 'No doctors match your search or filter.'}
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>CLIENT ID</th>
                  <th>DOCTOR NAME</th>
                  <th>SPECIALIZATION</th>
                  <th>CONTACT</th>
                  <th>FEE</th>
                  <th>HIGHLIGHTER STATUS</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {filteredDoctors.map((doc) => {
                  const isStarred = Boolean(doc.isHighlighted);
                  const hlStatus = (doc.highlighterStatus || 'inactive').toLowerCase();
                  const isHlActive = hlStatus === 'active';
                  const isBusy = updatingId === doc._id;
                  const isEditing = editingId === doc._id;

                  return (
                    <tr
                      key={doc._id}
                      className="clickable-row"
                      onClick={() => setSelectedDoctor(doc)}
                    >
                      <td className="mono" style={{ fontWeight: 600, color: '#26204a' }}>
                        {doc.clientId || '—'}
                      </td>
                      <td>
                        <div className="client-name-cell">
                          <span className="client-avatar" aria-hidden="true">
                            {getInitial(doc.name)}
                          </span>
                          <div>
                            <div className="primary-cell">{doc.name || '—'}</div>
                            {doc.qualification && (
                              <div className="secondary-cell">{doc.qualification}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>{doc.specialization || '—'}</td>
                      <td>
                        <div className="primary-cell">{doc.phone || '—'}</div>
                        <div className="secondary-cell">{doc.email || '—'}</div>
                      </td>
                      <td style={{ fontWeight: 600, color: '#26204a' }}>
                        {doc.consultationFee !== undefined && doc.consultationFee !== null
                          ? `₹${doc.consultationFee}`
                          : '—'}
                      </td>
                      <td>
                        <div
                          className="highlighter-status-wrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className={`highlighter-star-btn ${isStarred ? 'is-starred' : ''}`}
                            disabled={isBusy}
                            onClick={() => handleToggleStar(doc)}
                            title={
                              isStarred
                                ? 'Starred (Active) — click to deactivate'
                                : 'Inactive — click star to activate'
                            }
                            aria-label={isStarred ? 'Deactivate star highlight' : 'Activate star highlight'}
                          >
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill={isStarred ? 'currentColor' : 'none'}
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                            </svg>
                          </button>

                          <span className={`clients-pill ${isHlActive ? 'green' : 'red'}`}>
                            <span className="clients-pill-dot" />
                            {isHlActive ? 'active' : 'inactive'}
                          </span>

                          <div className={`highlighter-hover-actions ${isEditing ? 'is-editing' : ''}`}>
                            <button
                              type="button"
                              className={`highlighter-toggle-btn active-btn ${
                                isHlActive ? 'selected' : ''
                              }`}
                              disabled={isBusy}
                              onClick={() => handleUpdateHighlighterStatus(doc, 'active')}
                            >
                              Active
                            </button>
                            <button
                              type="button"
                              className={`highlighter-toggle-btn inactive-btn ${
                                !isHlActive ? 'selected' : ''
                              }`}
                              disabled={isBusy}
                              onClick={() => handleUpdateHighlighterStatus(doc, 'inactive')}
                            >
                              Deactive
                            </button>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="status-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="clients-details-btn"
                            onClick={() =>
                              setEditingId((prev) => (prev === doc._id ? '' : doc._id))
                            }
                          >
                            {isEditing ? 'Done' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            className="clients-details-btn"
                            onClick={() => setSelectedDoctor(doc)}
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
        {!loading && filteredDoctors.length > 0 && (
          <div className="clients-table-footer">
            <span>
              Showing <strong>{filteredDoctors.length}</strong> of <strong>{doctors.length}</strong> doctors • Hover a row to set <strong>Active</strong> / <strong>Inactive</strong>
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

      {selectedDoctor && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedDoctor(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="highlighter-doctor-details-title"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="highlighter-doctor-details-title" className="modal-title">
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
                  <span className="detail-label">Highlighter Status</span>
                  <span className="detail-value">
                    <span
                      className={`clients-pill ${
                        (selectedDoctor.highlighterStatus || 'inactive') === 'active'
                          ? 'green'
                          : 'red'
                      }`}
                    >
                      <span className="clients-pill-dot" />
                      {selectedDoctor.highlighterStatus || 'inactive'}
                    </span>
                  </span>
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
                  <span className="detail-label">Doctor Status</span>
                  <span className="detail-value">{selectedDoctor.status || 'active'}</span>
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
                  <span className="detail-label">Created At</span>
                  <span className="detail-value">{formatDate(selectedDoctor.createdAt)}</span>
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary"
                disabled={updatingId === selectedDoctor._id}
                onClick={() => handleToggleStar(selectedDoctor)}
              >
                {selectedDoctor.isHighlighted ? '★ Unstar Profile' : '☆ Star Profile'}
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

export default ProfileHighlighter;
