import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

const API_BASE_URL = 'http://localhost:6098/api';
const MONTHS = [
  { num: '01', label: 'Jan', full: 'January' },
  { num: '02', label: 'Feb', full: 'February' },
  { num: '03', label: 'Mar', full: 'March' },
  { num: '04', label: 'Apr', full: 'April' },
  { num: '05', label: 'May', full: 'May' },
  { num: '06', label: 'Jun', full: 'June' },
  { num: '07', label: 'Jul', full: 'July' },
  { num: '08', label: 'Aug', full: 'August' },
  { num: '09', label: 'Sep', full: 'September' },
  { num: '10', label: 'Oct', full: 'October' },
  { num: '11', label: 'Nov', full: 'November' },
  { num: '12', label: 'Dec', full: 'December' },
];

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

function getInitial(name, fallback = 'P') {
  const cleaned = typeof name === 'string' ? name.trim() : '';
  return cleaned ? cleaned.charAt(0).toUpperCase() : fallback;
}

function getPaymentPillClass(payStatus) {
  const p = (payStatus || 'pending').toLowerCase();
  if (p === 'paid') return 'green';
  if (p === 'partial' || p === 'pending') return 'amber';
  return 'red';
}

function escapeCsvCell(value) {
  const str = value == null ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function Bookings() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialDoctorId = searchParams.get('doctorId') || '';
  const initialClientId = searchParams.get('clientId') || '';

  const currentYear = String(new Date().getFullYear());
  const [selectedDoctorId, setSelectedDoctorId] = useState(initialDoctorId);
  const [selectedClientId, setSelectedClientId] = useState(initialClientId);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(''); // '01'..'12' or ''
  const [selectedDate, setSelectedDate] = useState(''); // 'YYYY-MM-DD' or ''

  const [doctors, setDoctors] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('all');

  const [selectedBooking, setSelectedBooking] = useState(null);
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [modalDateFilter, setModalDateFilter] = useState('');

  useEffect(() => {
    setSelectedDoctorId(searchParams.get('doctorId') || '');
    setSelectedClientId(searchParams.get('clientId') || '');
  }, [searchParams]);

  const fetchDoctors = useCallback(async () => {
    try {
      const url = new URL(`${API_BASE_URL}/doctors/getalldoctors`);
      url.searchParams.set('limit', '200');
      if (selectedClientId.trim()) {
        url.searchParams.set('clientId', selectedClientId.trim());
      }
      const response = await fetch(url.toString());
      const result = await response.json();
      if (response.ok && result.success && Array.isArray(result.data)) {
        setDoctors(result.data);
      }
    } catch {
      // Non-blocking
    }
  }, [selectedClientId]);

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const url = new URL(`${API_BASE_URL}/appointment-slots/getallbookings`);
      url.searchParams.set('page', '1');
      url.searchParams.set('limit', '200');
      if (selectedDoctorId.trim()) {
        url.searchParams.set('doctorId', selectedDoctorId.trim());
      }
      if (selectedClientId.trim()) {
        url.searchParams.set('clientId', selectedClientId.trim());
      }
      if (selectedDate) {
        url.searchParams.set('apptFrom', selectedDate);
        url.searchParams.set('apptTo', selectedDate);
      } else if (selectedMonth) {
        url.searchParams.set('month', `${selectedYear}-${selectedMonth}`);
      }

      const response = await fetch(url.toString());
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to fetch appointment bookings.');
      }
      setBookings(Array.isArray(result.bookings) ? result.bookings : []);
    } catch (err) {
      setError(
        err.message || 'Unable to connect to http://localhost:6098/api/appointment-slots/getallbookings'
      );
    } finally {
      setLoading(false);
    }
  }, [selectedDoctorId, selectedClientId, selectedDate, selectedMonth, selectedYear]);

  useEffect(() => {
    fetchDoctors();
  }, [fetchDoctors]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const handleDoctorChange = (doctorId) => {
    setSelectedDoctorId(doctorId);
    const nextParams = {};
    if (doctorId) nextParams.doctorId = doctorId;
    if (selectedClientId) nextParams.clientId = selectedClientId;
    setSearchParams(nextParams);
  };

  const handleSelectMonth = (monthNum) => {
    setSelectedDate('');
    setSelectedMonth(monthNum);
    setModalDateFilter('');
    if (monthNum) {
      setPeriodModalOpen(true);
    }
  };

  const handleSelectDate = (dateStr) => {
    setSelectedDate(dateStr);
    if (dateStr) {
      const [yr, mo] = dateStr.split('-');
      if (yr) setSelectedYear(yr);
      if (mo) setSelectedMonth(mo);
      setModalDateFilter(dateStr);
      setPeriodModalOpen(true);
    } else {
      setModalDateFilter('');
    }
  };

  const handleClearFilters = () => {
    setSelectedDoctorId('');
    setSelectedClientId('');
    setSelectedMonth('');
    setSelectedDate('');
    setModalDateFilter('');
    setSearchQuery('');
    setPaymentFilter('all');
    setSearchParams({});
  };

  const selectedDoctorObj = useMemo(
    () => doctors.find((d) => d._id === selectedDoctorId) || null,
    [doctors, selectedDoctorId]
  );

  const filteredBookings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      const payStatus = (b.paymentStatus || 'pending').toLowerCase();
      if (paymentFilter !== 'all' && payStatus !== paymentFilter) return false;
      if (!query) return true;

      const slot = b.slotDetails || {};
      const searchableFields = [
        b.patientName,
        b.patientPhone,
        b.customPID,
        b.clientId,
        slot.doctorName || b.doctorName,
        slot.doctorSpecialization || b.doctorSpecialization,
        b.appointmentDate,
        b.bookingType,
      ];
      return searchableFields.some(
        (val) => typeof val === 'string' && val.toLowerCase().includes(query)
      );
    });
  }, [bookings, searchQuery, paymentFilter]);

  const totalBookings = filteredBookings.length;
  const paidBookings = filteredBookings.filter(
    (b) => (b.paymentStatus || '').toLowerCase() === 'paid'
  ).length;
  const pendingBookings = filteredBookings.filter(
    (b) => (b.paymentStatus || 'pending').toLowerCase() !== 'paid'
  ).length;
  const totalPaidAmount = filteredBookings.reduce(
    (sum, b) => sum + (Number(b.amountPaid) || 0),
    0
  );

  // Date-wise breakdown inside the Period Modal
  const dateBreakdown = useMemo(() => {
    const map = new Map();
    for (const b of filteredBookings) {
      const d = b.appointmentDate || 'Unknown Date';
      if (!map.has(d)) {
        map.set(d, { date: d, count: 0, revenue: 0, payable: 0 });
      }
      const entry = map.get(d);
      entry.count += 1;
      entry.revenue += Number(b.amountPaid) || 0;
      entry.payable += Number(b.finalPayable ?? b.totalAmount) || 0;
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredBookings]);

  const modalBookings = useMemo(() => {
    if (!modalDateFilter) return filteredBookings;
    return filteredBookings.filter((b) => b.appointmentDate === modalDateFilter);
  }, [filteredBookings, modalDateFilter]);

  const modalPaidCount = modalBookings.filter(
    (b) => (b.paymentStatus || '').toLowerCase() === 'paid'
  ).length;
  const modalPendingCount = modalBookings.length - modalPaidCount;
  const modalCollectedRevenue = modalBookings.reduce(
    (sum, b) => sum + (Number(b.amountPaid) || 0),
    0
  );
  const modalTotalPayable = modalBookings.reduce(
    (sum, b) => sum + (Number(b.finalPayable ?? b.totalAmount) || 0),
    0
  );
  const modalBalanceAmount = modalBookings.reduce(
    (sum, b) => sum + (Number(b.balanceAmount) || 0),
    0
  );

  const selectedMonthLabel =
    MONTHS.find((m) => m.num === selectedMonth)?.full || 'All Months';

  const periodTitle = selectedDate
    ? `Bookings on ${selectedDate}`
    : selectedMonth
    ? `${selectedMonthLabel} ${selectedYear} Bookings`
    : 'All Bookings Summary';

  const hasActiveFilters =
    Boolean(selectedDoctorId) ||
    Boolean(selectedClientId) ||
    Boolean(selectedMonth) ||
    Boolean(selectedDate) ||
    searchQuery.trim() !== '' ||
    paymentFilter !== 'all';

  const handleExportCsv = () => {
    if (filteredBookings.length === 0) return;
    const headers = [
      'PID',
      'Patient Name',
      'Patient Phone',
      'Doctor',
      'Specialization',
      'Client ID',
      'Appointment Date',
      'Time Slot',
      'Type',
      'Final Payable',
      'Amount Paid',
      'Payment Status',
    ];
    const rows = filteredBookings.map((b) => {
      const slot = b.slotDetails || {};
      return [
        b.customPID || '',
        b.patientName || '',
        b.patientPhone || '',
        slot.doctorName || b.doctorName || '',
        slot.doctorSpecialization || b.doctorSpecialization || '',
        b.clientId || '',
        b.appointmentDate || '',
        slot.slotTime || b.slotTime || '',
        b.isOP ? 'Walk-In (OP)' : b.bookingType || 'Online',
        b.finalPayable ?? b.totalAmount ?? 0,
        b.amountPaid ?? 0,
        b.paymentStatus || 'pending',
      ];
    });
    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `bookings-list-${new Date().toISOString().slice(0, 10)}.csv`);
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
          Bookings <span className="clients-title-accent">List</span>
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
            value={selectedDoctorId}
            onChange={(e) => handleDoctorChange(e.target.value)}
            aria-label="Filter by Doctor"
          >
            <option value="">Doctor: All</option>
            {doctors.map((doc) => (
              <option key={doc._id} value={doc._id}>
                {doc.name || 'Unnamed Doctor'}
                {doc.specialization ? ` (${doc.specialization})` : ''}
              </option>
            ))}
          </select>

          <select
            className="clients-control-select"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            aria-label="Filter by payment status"
          >
            <option value="all">Payment: All ({bookings.length})</option>
            <option value="paid">
              Paid ({bookings.filter((b) => (b.paymentStatus || '').toLowerCase() === 'paid').length})
            </option>
            <option value="pending">
              Pending ({bookings.filter((b) => (b.paymentStatus || 'pending').toLowerCase() === 'pending').length})
            </option>
            <option value="partial">
              Partial ({bookings.filter((b) => (b.paymentStatus || '').toLowerCase() === 'partial').length})
            </option>
          </select>

          <button
            type="button"
            className="clients-icon-btn"
            onClick={() => {
              setModalDateFilter(selectedDate || '');
              setPeriodModalOpen(true);
            }}
          >
            Period Summary
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              className="clients-icon-btn"
              onClick={handleClearFilters}
            >
              Clear
            </button>
          )}

          <button
            type="button"
            className="clients-icon-btn"
            onClick={fetchBookings}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>

          <button
            type="button"
            className="clients-export-btn"
            onClick={handleExportCsv}
            disabled={loading || filteredBookings.length === 0}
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
          <button type="button" className="btn btn-sm btn-secondary" onClick={fetchBookings}>
            Retry
          </button>
        </div>
      )}

      {/* 4 KPI Stats Cards */}
      <div className="clients-kpi-grid">
        <div
          className={`clients-kpi-card${paymentFilter === 'all' ? ' is-active' : ''}`}
          onClick={() => setPaymentFilter('all')}
          title="Show all payment statuses"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">TOTAL BOOKINGS</span>
            <span className="clients-kpi-badge blue" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : totalBookings}</div>
          <div className="clients-kpi-sub">
            {selectedDoctorId ? `Dr. ${selectedDoctorObj?.name || 'Filtered'}` : 'filtered appointments'}
          </div>
        </div>

        <div
          className={`clients-kpi-card${paymentFilter === 'paid' ? ' is-active' : ''}`}
          onClick={() => setPaymentFilter((prev) => (prev === 'paid' ? 'all' : 'paid'))}
          title="Filter by paid bookings"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">PAID BOOKINGS</span>
            <span className="clients-kpi-badge green" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : paidBookings}</div>
          <div className="clients-kpi-sub">completed payments</div>
        </div>

        <div
          className={`clients-kpi-card${paymentFilter === 'pending' ? ' is-active' : ''}`}
          onClick={() => setPaymentFilter((prev) => (prev === 'pending' ? 'all' : 'pending'))}
          title="Filter by pending bookings"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">PENDING / PARTIAL</span>
            <span className="clients-kpi-badge amber" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : pendingBookings}</div>
          <div className="clients-kpi-sub">awaiting full payment</div>
        </div>

        <div
          className="clients-kpi-card"
          onClick={() => {
            setModalDateFilter(selectedDate || '');
            setPeriodModalOpen(true);
          }}
          title="Open Period Summary"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">TOTAL COLLECTED</span>
            <span className="clients-kpi-badge indigo" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="1" x2="12" y2="23" />
                <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">
            {loading ? '—' : formatCurrency(totalPaidAmount)}
          </div>
          <div className="clients-kpi-sub">click for period summary</div>
        </div>
      </div>

      {/* Month & Specific Date Selector */}
      <div className="clients-table-card">
        <div className="card-header">
          <h2 className="card-title">Monthly &amp; Date-Wise Filter</h2>
          <div className="header-actions">
            <select
              className="clients-control-select"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              aria-label="Select Year"
            >
              {[
                String(Number(currentYear) - 1),
                currentYear,
                String(Number(currentYear) + 1),
              ].map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
            <input
              type="date"
              className="clients-control-date"
              value={selectedDate}
              onChange={(e) => handleSelectDate(e.target.value)}
              aria-label="Select Specific Date"
            />
          </div>
        </div>
        <div className="month-pills-bar">
          <button
            type="button"
            className={`month-pill ${!selectedMonth && !selectedDate ? 'active' : ''}`}
            onClick={() => {
              setSelectedMonth('');
              setSelectedDate('');
              setModalDateFilter('');
            }}
          >
            All Months
          </button>
          {MONTHS.map((m) => (
            <button
              key={m.num}
              type="button"
              className={`month-pill ${selectedMonth === m.num && !selectedDate ? 'active' : ''}`}
              onClick={() => handleSelectMonth(m.num)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table Card */}
      <div className="clients-table-card">
        {loading ? (
          <div className="empty-state">Loading appointment bookings...</div>
        ) : filteredBookings.length === 0 ? (
          <div className="empty-state">
            No appointment bookings found for the selected filters.
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>PID</th>
                  <th>PATIENT</th>
                  <th>DOCTOR</th>
                  <th>CLIENT ID</th>
                  <th>APPOINTMENT</th>
                  <th>TYPE</th>
                  <th>AMOUNT</th>
                  <th>PAYMENT</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {filteredBookings.map((booking) => {
                  const slot = booking.slotDetails || {};
                  const doctorName = slot.doctorName || booking.doctorName || '—';
                  const doctorSpec = slot.doctorSpecialization || booking.doctorSpecialization;
                  const payStatus = (booking.paymentStatus || 'pending').toLowerCase();
                  return (
                    <tr
                      key={booking._id}
                      className="clickable-row"
                      onClick={() => setSelectedBooking(booking)}
                    >
                      <td className="mono" style={{ fontWeight: 600, color: '#26204a' }}>
                        {booking.customPID || '—'}
                      </td>
                      <td>
                        <div className="client-name-cell">
                          <span className="client-avatar" aria-hidden="true">
                            {getInitial(booking.patientName)}
                          </span>
                          <div>
                            <div className="primary-cell">{booking.patientName || '—'}</div>
                            <div className="secondary-cell">{booking.patientPhone || '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="primary-cell">{doctorName}</div>
                        {doctorSpec && <div className="secondary-cell">{doctorSpec}</div>}
                      </td>
                      <td className="mono">{booking.clientId || '—'}</td>
                      <td>
                        <div className="primary-cell">{booking.appointmentDate || '—'}</div>
                        <div className="secondary-cell">
                          {slot.slotTime || booking.slotTime || '—'}
                        </div>
                      </td>
                      <td>
                        <span className="clients-pill blue">
                          {booking.isOP ? 'Walk-In (OP)' : booking.bookingType || 'Online'}
                        </span>
                      </td>
                      <td>
                        <div className="primary-cell" style={{ fontWeight: 600, color: '#26204a' }}>
                          {formatCurrency(booking.finalPayable ?? booking.totalAmount)}
                        </div>
                        <div className="secondary-cell">
                          Paid: {formatCurrency(booking.amountPaid)}
                        </div>
                      </td>
                      <td>
                        <span className={`clients-pill ${getPaymentPillClass(payStatus)}`}>
                          <span className="clients-pill-dot" />
                          {booking.paymentStatus || 'pending'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="clients-details-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedBooking(booking);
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
        {!loading && filteredBookings.length > 0 && (
          <div className="clients-table-footer">
            <span>
              Showing <strong>{filteredBookings.length}</strong> of <strong>{bookings.length}</strong> bookings
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                className="clients-icon-btn"
                onClick={handleClearFilters}
              >
                Reset all filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Monthly / Date-wise Summary Modal with Side Count & Revenue Panel */}
      {periodModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setPeriodModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="period-modal-title"
        >
          <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="period-modal-title" className="modal-title">
                  {periodTitle}
                </h2>
                <p className="modal-subtitle">
                  {modalDateFilter
                    ? `Showing bookings for date: ${modalDateFilter}`
                    : 'Click any date on the right panel to filter by specific date'}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setPeriodModalOpen(false)}
                aria-label="Close period summary"
              >
                ✕
              </button>
            </div>

            <div className="period-modal-layout">
              {/* Left: Bookings List */}
              <div className="period-modal-main">
                {loading ? (
                  <div className="empty-state">Loading bookings...</div>
                ) : modalBookings.length === 0 ? (
                  <div className="empty-state">
                    No bookings found for this {modalDateFilter ? 'date' : 'period'}.
                  </div>
                ) : (
                  <div className="table-wrapper">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Date & Time</th>
                          <th>Patient</th>
                          <th>Doctor</th>
                          <th>Amount</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {modalBookings.map((b) => {
                          const slot = b.slotDetails || {};
                          const payStatus = (b.paymentStatus || 'pending').toLowerCase();
                          return (
                            <tr
                              key={b._id}
                              className="clickable-row"
                              onClick={() => setSelectedBooking(b)}
                            >
                              <td>
                                <div className="primary-cell">{b.appointmentDate || '—'}</div>
                                <div className="secondary-cell">
                                  {slot.slotTime || b.slotTime || '—'}
                                </div>
                              </td>
                              <td>
                                <div className="primary-cell">{b.patientName || '—'}</div>
                                <div className="secondary-cell">{b.patientPhone || '—'}</div>
                              </td>
                              <td>{slot.doctorName || b.doctorName || '—'}</td>
                              <td>
                                <div className="primary-cell">
                                  {formatCurrency(b.amountPaid)}
                                </div>
                                <div className="secondary-cell">
                                  of {formatCurrency(b.finalPayable ?? b.totalAmount)}
                                </div>
                              </td>
                              <td>
                                <span
                                  className={`badge ${
                                    payStatus === 'paid'
                                      ? 'badge-payment-paid'
                                      : payStatus === 'partial'
                                      ? 'badge-payment-pending'
                                      : 'badge-payment-failed'
                                  }`}
                                >
                                  {b.paymentStatus || 'pending'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Right Side Panel: Count & Revenue */}
              <aside className="period-modal-side">
                <div className="side-section-title">Count & Revenue</div>
                <div className="side-metric-list">
                  <div className="side-metric-card">
                    <span className="detail-label">Total Bookings</span>
                    <span className="side-metric-value">{modalBookings.length}</span>
                    <span className="secondary-cell">
                      {modalPaidCount} paid • {modalPendingCount} pending
                    </span>
                  </div>
                  <div className="side-metric-card">
                    <span className="detail-label">Collected Revenue</span>
                    <span className="side-metric-value text-success">
                      {formatCurrency(modalCollectedRevenue)}
                    </span>
                  </div>
                  <div className="side-metric-card">
                    <span className="detail-label">Total Billed</span>
                    <span className="side-metric-value text-info">
                      {formatCurrency(modalTotalPayable)}
                    </span>
                  </div>
                  <div className="side-metric-card">
                    <span className="detail-label">Pending Balance</span>
                    <span className="side-metric-value text-warning">
                      {formatCurrency(modalBalanceAmount)}
                    </span>
                  </div>
                </div>

                <div className="side-section-title" style={{ marginTop: '16px' }}>
                  Date-Wise Breakdown
                  {modalDateFilter && (
                    <button
                      type="button"
                      className="btn-link"
                      onClick={() => setModalDateFilter('')}
                    >
                      All Dates
                    </button>
                  )}
                </div>
                <div className="side-date-list">
                  {dateBreakdown.length === 0 ? (
                    <div className="secondary-cell">No dates available</div>
                  ) : (
                    dateBreakdown.map((item) => (
                      <button
                        key={item.date}
                        type="button"
                        className={`side-date-item ${
                          modalDateFilter === item.date ? 'active' : ''
                        }`}
                        onClick={() =>
                          setModalDateFilter(
                            modalDateFilter === item.date ? '' : item.date
                          )
                        }
                      >
                        <div>
                          <div className="primary-cell">{item.date}</div>
                          <div className="secondary-cell">{item.count} booking(s)</div>
                        </div>
                        <div className="primary-cell text-success">
                          {formatCurrency(item.revenue)}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </aside>
            </div>

            <div className="modal-footer">
              <div className="secondary-cell">
                Showing {modalBookings.length} booking(s) • Revenue:{' '}
                <strong>{formatCurrency(modalCollectedRevenue)}</strong>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setPeriodModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Booking Details Modal */}
      {selectedBooking && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedBooking(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-details-title"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="booking-details-title" className="modal-title">
                  {selectedBooking.patientName || 'Booking Details'}
                </h2>
                <p className="modal-subtitle mono">
                  PID: {selectedBooking.customPID || selectedBooking._id}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSelectedBooking(null)}
                aria-label="Close details"
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              <div className="details-grid">
                <div className="detail-item">
                  <span className="detail-label">Booking ID</span>
                  <span className="detail-value mono">{selectedBooking._id || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Patient ID (PID)</span>
                  <span className="detail-value mono">{selectedBooking.customPID || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Patient Name</span>
                  <span className="detail-value">{selectedBooking.patientName || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Patient Phone</span>
                  <span className="detail-value">{selectedBooking.patientPhone || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Doctor Name</span>
                  <span className="detail-value">
                    {selectedBooking.slotDetails?.doctorName || selectedBooking.doctorName || '—'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Doctor ID</span>
                  <span className="detail-value mono">
                    {selectedBooking.slotDetails?.doctorId || '—'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Specialization</span>
                  <span className="detail-value">
                    {selectedBooking.slotDetails?.doctorSpecialization ||
                      selectedBooking.doctorSpecialization ||
                      '—'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Client ID</span>
                  <span className="detail-value mono">{selectedBooking.clientId || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Appointment Date</span>
                  <span className="detail-value">{selectedBooking.appointmentDate || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Time Slot</span>
                  <span className="detail-value">
                    {selectedBooking.slotDetails?.slotTime || selectedBooking.slotTime || '—'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Booking Type</span>
                  <span className="detail-value">
                    {selectedBooking.isOP
                      ? 'Walk-In (OP)'
                      : selectedBooking.bookingType || 'Online'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Purpose</span>
                  <span className="detail-value">{selectedBooking.purpose || '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Final Payable</span>
                  <span className="detail-value">
                    {formatCurrency(selectedBooking.finalPayable ?? selectedBooking.totalAmount)}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Amount Paid</span>
                  <span className="detail-value">{formatCurrency(selectedBooking.amountPaid)}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Balance Amount</span>
                  <span className="detail-value">
                    {formatCurrency(selectedBooking.balanceAmount)}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Payment Status / Type</span>
                  <span className="detail-value">
                    {selectedBooking.paymentStatus || 'pending'} (
                    {selectedBooking.paymentType || '—'})
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Created At</span>
                  <span className="detail-value">{formatDate(selectedBooking.createdAt)}</span>
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <div />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedBooking(null)}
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

export default Bookings;
