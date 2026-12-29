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

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Appointment Bookings</h1>
          <p className="page-subtitle">
            {selectedDoctorId
              ? `Doctor: ${selectedDoctorObj?.name || selectedDoctorId}`
              : 'All doctors'}
            {selectedDate
              ? ` • Date: ${selectedDate}`
              : selectedMonth
              ? ` • Month: ${selectedMonthLabel} ${selectedYear}`
              : ' • Select a month or date to view detailed breakdown'}
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setModalDateFilter(selectedDate || '');
              setPeriodModalOpen(true);
            }}
          >
            Open Period Summary
          </button>
          {(selectedDoctorId || selectedClientId || selectedMonth || selectedDate) && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleClearFilters}
            >
              Clear Filters
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={fetchBookings}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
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

      {/* Month & Specific Date Selector */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Monthly & Date-Wise Filter</h2>
          <div className="header-actions">
            <select
              className="select"
              style={{ width: 'auto', minWidth: '100px' }}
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
              className="input"
              style={{ width: 'auto' }}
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

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Bookings</div>
          <div className="stat-value">{loading ? '—' : totalBookings}</div>
          <div className="stat-meta">Filtered appointments</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Paid</div>
          <div className="stat-value text-success">{loading ? '—' : paidBookings}</div>
          <div className="stat-meta">Completed payments</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Pending / Partial</div>
          <div className="stat-value text-warning">{loading ? '—' : pendingBookings}</div>
          <div className="stat-meta">Awaiting full payment</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Collected</div>
          <div className="stat-value text-info">
            {loading ? '—' : formatCurrency(totalPaidAmount)}
          </div>
          <div className="stat-meta">Amount paid</div>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="filter-group" style={{ minWidth: '250px' }}>
            <select
              className="select"
              value={selectedDoctorId}
              onChange={(e) => handleDoctorChange(e.target.value)}
              aria-label="Filter by Doctor"
            >
              <option value="">All Doctors</option>
              {doctors.map((doc) => (
                <option key={doc._id} value={doc._id}>
                  {doc.name || 'Unnamed Doctor'}
                  {doc.specialization ? ` (${doc.specialization})` : ''}
                  {doc.clientId ? ` — ${doc.clientId}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="search-box">
            <input
              type="text"
              className="input"
              placeholder="Search by patient name, phone, PID, doctor, date, or client ID..."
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
              <option value="all">All Payments ({bookings.length})</option>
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
          </div>
        </div>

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
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Client ID</th>
                  <th>Appointment</th>
                  <th>Type</th>
                  <th>Amount</th>
                  <th>Payment</th>
                  <th>Action</th>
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
                      <td className="mono">{booking.customPID || '—'}</td>
                      <td>
                        <div className="primary-cell">{booking.patientName || '—'}</div>
                        <div className="secondary-cell">{booking.patientPhone || '—'}</div>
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
                      <td>{booking.isOP ? 'Walk-In (OP)' : booking.bookingType || 'Online'}</td>
                      <td>
                        <div className="primary-cell">
                          {formatCurrency(booking.finalPayable ?? booking.totalAmount)}
                        </div>
                        <div className="secondary-cell">
                          Paid: {formatCurrency(booking.amountPaid)}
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
                          {booking.paymentStatus || 'pending'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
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
