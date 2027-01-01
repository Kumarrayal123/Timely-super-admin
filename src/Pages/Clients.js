import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { downloadQuotationPdf, downloadInvoicePdf } from '../utils/quotationPdf';

const API_BASE_URL = 'http://localhost:6098/api';

function formatDateParts(dateValue) {
  if (!dateValue) return { date: '—', time: '' };
  const dt = new Date(dateValue);
  if (Number.isNaN(dt.getTime())) return { date: '—', time: '' };
  return {
    date: dt.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    time: dt.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

function getInitial(name, fallback = 'C') {
  const cleaned = typeof name === 'string' ? name.trim() : '';
  return cleaned ? cleaned.charAt(0).toUpperCase() : fallback;
}

function getStatusPillClass(status) {
  const s = (status || 'pending').toLowerCase();
  if (s === 'approved') return 'green';
  if (s === 'rejected' || s === 'inactive') return 'red';
  return 'amber';
}

function getPaymentPillClass(paymentStatus) {
  const p = (paymentStatus || 'pending').toLowerCase();
  if (p === 'paid') return 'green';
  if (p === 'failed') return 'red';
  return 'amber';
}

function escapeCsvCell(value) {
  const str = value == null ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function Clients() {
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const [orders, setOrders] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionBanner, setActionBanner] = useState('');
  const [lastCreatedOrder, setLastCreatedOrder] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [onboardedFilter, setOnboardedFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [onboardingId, setOnboardingId] = useState('');
  const [statusUpdatingId, setStatusUpdatingId] = useState('');
  const [onboardResult, setOnboardResult] = useState(null);
  const [copiedPassword, setCopiedPassword] = useState(false);

  // Admin Create Client / Purchase Plan Modal
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminMode, setAdminMode] = useState('new'); // 'new' | 'existing'
  const [selectedExistingClientId, setSelectedExistingClientId] = useState('');
  const [adminForm, setAdminForm] = useState({
    customerName: '',
    doctorName: '',
    clinicName: '',
    mobile: '',
    email: '',
    city: '',
    planId: '',
    period: 12,
    couponCode: '',
    paymentStatus: 'paid',
    approvalStatus: 'approved',
    onboardNow: true,
    password: '',
    notes: '',
  });
  const [quotePreview, setQuotePreview] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [submittingAdminOrder, setSubmittingAdminOrder] = useState(false);
  const [adminFormError, setAdminFormError] = useState('');

  const fetchClients = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [clientsRes, ordersRes, plansRes] = await Promise.all([
        fetch(`${API_BASE_URL}/clients`),
        fetch(`${API_BASE_URL}/pricing/orders`).catch(() => null),
        fetch(`${API_BASE_URL}/pricing/plans`).catch(() => null),
      ]);
      const result = await clientsRes.json();
      if (!clientsRes.ok || !result.success) {
        throw new Error(result.message || 'Failed to fetch clients.');
      }
      setClients(Array.isArray(result.data) ? result.data : []);

      if (ordersRes && ordersRes.ok) {
        const ordersJson = await ordersRes.json();
        if (ordersJson.success && Array.isArray(ordersJson.orders)) {
          setOrders(ordersJson.orders);
        }
      }

      if (plansRes && plansRes.ok) {
        const plansJson = await plansRes.json();
        if (plansJson.success && Array.isArray(plansJson.plans)) {
          setPlans(plansJson.plans);
          setAdminForm((prev) =>
            prev.planId || plansJson.plans.length === 0
              ? prev
              : { ...prev, planId: plansJson.plans[0].planId }
          );
        }
      }
    } catch (err) {
      setError(err.message || 'Unable to connect to http://localhost:6098/api/clients');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  // Live quote preview for Admin Purchase Plan modal
  useEffect(() => {
    if (!adminModalOpen || !adminForm.planId || !adminForm.period) {
      setQuotePreview(null);
      setQuoteError('');
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setQuoteLoading(true);
      setQuoteError('');
      try {
        const res = await fetch(`${API_BASE_URL}/pricing/calculate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            planId: adminForm.planId,
            period: Number(adminForm.period),
            couponCode: adminForm.couponCode.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || !data.success) {
          setQuotePreview(null);
          setQuoteError(data.message || 'Unable to calculate quote.');
        } else {
          setQuotePreview(data.pricing || null);
        }
      } catch {
        if (!cancelled) {
          setQuotePreview(null);
          setQuoteError('Unable to calculate quote.');
        }
      } finally {
        if (!cancelled) setQuoteLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [adminModalOpen, adminForm.planId, adminForm.period, adminForm.couponCode]);

  const openAdminModal = (existingClient = null) => {
    setAdminFormError('');
    setQuoteError('');
    const defaultPlanId = plans[0]?.planId || '';
    if (existingClient) {
      setAdminMode('existing');
      setSelectedExistingClientId(existingClient._id);
      setAdminForm({
        customerName: existingClient.name || '',
        doctorName: existingClient.doctorName || '',
        clinicName: existingClient.companyName || '',
        mobile: existingClient.mobile || '',
        email: existingClient.email || '',
        city: existingClient.city || '',
        planId: defaultPlanId,
        period: 12,
        couponCode: '',
        paymentStatus: 'paid',
        approvalStatus: existingClient.status || 'approved',
        onboardNow: !existingClient.isOnboarded,
        password: '',
        notes: '',
      });
    } else {
      setAdminMode('new');
      setSelectedExistingClientId('');
      setAdminForm({
        customerName: '',
        doctorName: '',
        clinicName: '',
        mobile: '',
        email: '',
        city: '',
        planId: defaultPlanId,
        period: 12,
        couponCode: '',
        paymentStatus: 'paid',
        approvalStatus: 'approved',
        onboardNow: true,
        password: '',
        notes: '',
      });
    }
    setAdminModalOpen(true);
  };

  const handleAdminCreateOrder = async (e) => {
    e.preventDefault();
    setAdminFormError('');
    setSubmittingAdminOrder(true);
    try {
      const payload = {
        ...(adminMode === 'existing'
          ? { existingClientId: selectedExistingClientId }
          : {
              customerName: adminForm.customerName.trim(),
              doctorName: adminForm.doctorName.trim(),
              clinicName: adminForm.clinicName.trim(),
              mobile: adminForm.mobile.trim(),
              city: adminForm.city.trim(),
            }),
        email: adminForm.email.trim(),
        planId: adminForm.planId,
        period: Number(adminForm.period),
        couponCode: adminForm.couponCode.trim() || undefined,
        paymentStatus: adminForm.paymentStatus,
        approvalStatus: adminForm.onboardNow ? 'approved' : adminForm.approvalStatus,
        onboardNow: adminForm.onboardNow,
        password: adminForm.password.trim() || undefined,
        notes: adminForm.notes.trim() || undefined,
      };

      const res = await fetch(`${API_BASE_URL}/pricing/admin-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const rawText = await res.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }
      if (!res.ok || !data.success) {
        if (res.status === 404 && !data.message) {
          throw new Error(
            'Endpoint /api/pricing/admin-order not found (404). Please restart the backend server (timely-client-backend).'
          );
        }
        throw new Error(data.message || `Failed to create client (HTTP ${res.status}).`);
      }

      setAdminModalOpen(false);
      setActionBanner(data.message || 'Client and plan order created successfully.');
      setLastCreatedOrder(data.order ? { client: data.client, order: data.order } : null);
      if (data.generatedPassword && data.client) {
        setOnboardResult({
          name: data.client.name || data.client.clientId,
          email: data.client.email,
          clientId: data.client.clientId,
          password: data.generatedPassword,
        });
        setCopiedPassword(false);
      }
      await fetchClients();
    } catch (err) {
      setAdminFormError(err.message || 'Failed to create client and plan order.');
    } finally {
      setSubmittingAdminOrder(false);
    }
  };

  const handleDownloadModalQuotation = () => {
    if (!adminForm.planId || !quotePreview) return;
    const selectedPlan = plans.find((p) => p.planId === adminForm.planId) || {};
    const selectedExisting =
      adminMode === 'existing'
        ? clients.find((c) => c._id === selectedExistingClientId)
        : null;

    downloadQuotationPdf({
      client: selectedExisting || {
        name: adminForm.customerName,
        doctorName: adminForm.doctorName,
        companyName: adminForm.clinicName,
        mobile: adminForm.mobile,
        email: adminForm.email,
        city: adminForm.city,
      },
      plan: selectedPlan,
      periodMonths: adminForm.period,
      pricing: quotePreview,
      notes: adminForm.notes,
    });
  };

  const handleDownloadOrderQuotation = (client, order) => {
    if (!order) return;
    const matchedPlan = plans.find((p) => p.planId === order.planId) || {
      planId: order.planId,
      name: order.planName || order.planId,
    };
    downloadQuotationPdf({
      quotationNumber: order.orderNumber ? `QTN-${order.orderNumber}` : undefined,
      createdAt: order.createdAt,
      client: {
        clientId: client?.clientId || order.clientId,
        name: client?.name || order.customerName,
        doctorName: client?.doctorName || '',
        companyName: client?.companyName || order.clinicName,
        mobile: client?.mobile || order.mobile,
        email: client?.email || order.email,
        city: client?.city || order.city,
      },
      plan: matchedPlan,
      periodMonths: order.periodMonths || 1,
      pricing: order.pricing || {},
      products: order.products || [],
      notes: order.notes || '',
    });
  };

  const handleDownloadOrderInvoice = (client, order) => {
    if (!order) return;
    const matchedPlan = plans.find((p) => p.planId === order.planId) || {
      planId: order.planId,
      name: order.planName || order.planId,
    };
    downloadInvoicePdf({
      invoiceNumber: order.orderNumber ? `INV-${order.orderNumber}` : undefined,
      createdAt: order.createdAt,
      client: {
        clientId: client?.clientId || order.clientId,
        name: client?.name || order.customerName,
        doctorName: client?.doctorName || '',
        companyName: client?.companyName || order.clinicName,
        mobile: client?.mobile || order.mobile,
        email: client?.email || order.email,
        city: client?.city || order.city,
      },
      plan: matchedPlan,
      periodMonths: order.periodMonths || 1,
      pricing: order.pricing || {},
      products: order.products || [],
      paymentStatus: order.paymentStatus || client?.paymentStatus || 'pending',
      paymentMethod: order.paymentMethod || 'admin',
      razorpayPaymentId: order.razorpayPaymentId || '',
      startDate: order.startDate || null,
      endDate: order.endDate || null,
      notes: order.notes || '',
    });
  };

  const handleUpdateClientStatus = async (client, nextStatus) => {
    if (!client || statusUpdatingId) return;
    setStatusUpdatingId(client._id);
    setError('');
    setActionBanner('');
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
      setClients((prev) =>
        prev.map((item) =>
          item._id === client._id ? { ...item, status: nextStatus } : item
        )
      );
      setActionBanner(
        `${client.name || client.clientId} marked as ${nextStatus}.`
      );
    } catch (err) {
      setError(err.message || 'Failed to update client status.');
    } finally {
      setStatusUpdatingId('');
    }
  };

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

  const clientPlanMap = useMemo(() => {
    const byClientId = new Map();
    const byEmail = new Map();
    const byMobile = new Map();

    const pickBetter = (existing, candidate) => {
      if (!existing) return candidate;
      const existingActive = (existing.status || '').toLowerCase() === 'active' || (existing.paymentStatus || '').toLowerCase() === 'paid';
      const candActive = (candidate.status || '').toLowerCase() === 'active' || (candidate.paymentStatus || '').toLowerCase() === 'paid';
      if (candActive && !existingActive) return candidate;
      if (candActive === existingActive) {
        const t1 = new Date(existing.createdAt || 0).getTime();
        const t2 = new Date(candidate.createdAt || 0).getTime();
        if (t2 > t1) return candidate;
      }
      return existing;
    };

    for (const o of orders) {
      if (o.clientId) {
        const key = String(o.clientId).trim().toUpperCase();
        byClientId.set(key, pickBetter(byClientId.get(key), o));
      }
      if (o.email) {
        const key = String(o.email).trim().toLowerCase();
        byEmail.set(key, pickBetter(byEmail.get(key), o));
      }
      if (o.mobile) {
        const key = String(o.mobile).trim();
        byMobile.set(key, pickBetter(byMobile.get(key), o));
      }
    }

    const result = new Map();
    for (const c of clients) {
      let matched = null;
      if (c.clientId) {
        matched = byClientId.get(String(c.clientId).trim().toUpperCase()) || null;
      }
      if (!matched && c.email) {
        matched = byEmail.get(String(c.email).trim().toLowerCase()) || null;
      }
      if (!matched && c.mobile) {
        matched = byMobile.get(String(c.mobile).trim()) || null;
      }
      if (matched) {
        result.set(c._id, matched);
      }
    }
    return result;
  }, [clients, orders]);

  const clientStats = useMemo(() => {
    const total = clients.length;
    const approved = clients.filter((c) => (c.status || 'pending') === 'approved').length;
    const pending = clients.filter((c) => (c.status || 'pending') === 'pending').length;
    const rejected = clients.filter((c) => (c.status || 'pending') === 'rejected').length;
    const inactive = clients.filter((c) => (c.status || 'pending') === 'inactive').length;
    const onboarded = clients.filter((c) => Boolean(c.isOnboarded)).length;
    const notOnboarded = total - onboarded;
    const paid = clients.filter((c) => (c.paymentStatus || 'pending').toLowerCase() === 'paid').length;
    const paymentPending = clients.filter((c) => (c.paymentStatus || 'pending').toLowerCase() === 'pending').length;
    const paymentFailed = clients.filter((c) => (c.paymentStatus || 'pending').toLowerCase() === 'failed').length;

    const cityMap = new Map();
    const planMap = new Map();
    let noPlanCount = 0;

    for (const c of clients) {
      const city = typeof c.city === 'string' ? c.city.trim() : '';
      if (city) {
        cityMap.set(city, (cityMap.get(city) || 0) + 1);
      }
      const order = clientPlanMap.get(c._id);
      const planLabel = order ? (order.planName || order.planId || '').trim() : '';
      if (planLabel) {
        planMap.set(planLabel, (planMap.get(planLabel) || 0) + 1);
      } else {
        noPlanCount += 1;
      }
    }
    const cities = Array.from(cityMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));

    const plansList = Array.from(planMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));

    return {
      total,
      approved,
      pending,
      rejected,
      inactive,
      onboarded,
      notOnboarded,
      paid,
      paymentPending,
      paymentFailed,
      cities,
      plansList,
      noPlanCount,
    };
  }, [clients, clientPlanMap]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    statusFilter !== 'all' ||
    paymentFilter !== 'all' ||
    onboardedFilter !== 'all' ||
    cityFilter !== 'all' ||
    planFilter !== 'all' ||
    fromDate !== '' ||
    toDate !== '';

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setPaymentFilter('all');
    setOnboardedFilter('all');
    setCityFilter('all');
    setPlanFilter('all');
    setFromDate('');
    setToDate('');
  };

  const filteredClients = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const fromTime = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const toTime = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;

    return clients.filter((client) => {
      const matchesStatus =
        statusFilter === 'all' || (client.status || 'pending') === statusFilter;
      if (!matchesStatus) return false;

      const clientPayment = (client.paymentStatus || 'pending').toLowerCase();
      const matchesPayment =
        paymentFilter === 'all' || clientPayment === paymentFilter;
      if (!matchesPayment) return false;

      const matchesOnboarded =
        onboardedFilter === 'all' ||
        (onboardedFilter === 'yes' ? Boolean(client.isOnboarded) : !client.isOnboarded);
      if (!matchesOnboarded) return false;

      const clientCity = typeof client.city === 'string' ? client.city.trim() : '';
      const matchesCity = cityFilter === 'all' || clientCity === cityFilter;
      if (!matchesCity) return false;

      const order = clientPlanMap.get(client._id);
      const clientPlanName = order ? (order.planName || order.planId || '').trim() : '';
      if (planFilter === 'none' && clientPlanName !== '') return false;
      if (planFilter !== 'all' && planFilter !== 'none' && clientPlanName !== planFilter) {
        return false;
      }

      if (fromTime !== null || toTime !== null) {
        const createdTime = client.createdAt ? new Date(client.createdAt).getTime() : NaN;
        if (Number.isNaN(createdTime)) return false;
        if (fromTime !== null && createdTime < fromTime) return false;
        if (toTime !== null && createdTime > toTime) return false;
      }

      if (!query) return true;

      const searchableFields = [
        client.clientId,
        client.name,
        client.doctorName,
        client.companyName,
        client.email,
        client.mobile,
        client.city,
        clientPlanName,
      ];
      return searchableFields.some(
        (val) => typeof val === 'string' && val.toLowerCase().includes(query)
      );
    });
  }, [clients, clientPlanMap, searchQuery, statusFilter, paymentFilter, onboardedFilter, cityFilter, planFilter, fromDate, toDate]);

  const handleExportCsv = () => {
    if (filteredClients.length === 0) return;
    const headers = [
      'Client ID',
      'Name',
      'Doctor Name',
      'Company',
      'Plan',
      'Mobile',
      'Email',
      'City',
      'Status',
      'Payment Status',
      'Onboarded',
      'Created At',
    ];
    const rows = filteredClients.map((c) => {
      const order = clientPlanMap.get(c._id);
      const planName = order ? order.planName || order.planId || '' : '';
      return [
        c.clientId || '',
        c.name || '',
        c.doctorName || '',
        c.companyName || '',
        planName,
        c.mobile || '',
        c.email || '',
        c.city || '',
        c.status || 'pending',
        c.paymentStatus || 'pending',
        c.isOnboarded ? 'Yes' : 'No',
        c.createdAt ? new Date(c.createdAt).toISOString() : '',
      ];
    });
    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `clients-list-${new Date().toISOString().slice(0, 10)}.csv`);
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
          Clients <span className="clients-title-accent">List</span>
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
            aria-label="Filter by status"
          >
            <option value="all">Status: All ({clientStats.total})</option>
            <option value="pending">Pending ({clientStats.pending})</option>
            <option value="approved">Approved ({clientStats.approved})</option>
            <option value="inactive">Inactive ({clientStats.inactive})</option>
            <option value="rejected">Rejected ({clientStats.rejected})</option>
          </select>

          <select
            className="clients-control-select"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            aria-label="Filter by payment status"
          >
            <option value="all">Payment: All</option>
            <option value="paid">Paid ({clientStats.paid})</option>
            <option value="pending">Pending ({clientStats.paymentPending})</option>
            <option value="failed">Failed ({clientStats.paymentFailed})</option>
          </select>

          <select
            className="clients-control-select"
            value={onboardedFilter}
            onChange={(e) => setOnboardedFilter(e.target.value)}
            aria-label="Filter by onboarding status"
          >
            <option value="all">Onboarding: All</option>
            <option value="yes">Onboarded ({clientStats.onboarded})</option>
            <option value="no">Not Onboarded ({clientStats.notOnboarded})</option>
          </select>

          <select
            className="clients-control-select"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            aria-label="Filter by city"
          >
            <option value="all">City: All ({clientStats.cities.length})</option>
            {clientStats.cities.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.count})
              </option>
            ))}
          </select>

          <select
            className="clients-control-select"
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            aria-label="Filter by plan"
          >
            <option value="all">Plan: All</option>
            {clientStats.plansList.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} ({p.count})
              </option>
            ))}
            <option value="none">No Plan ({clientStats.noPlanCount})</option>
          </select>

          <input
            type="date"
            className="clients-control-date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            title="Created from date"
          />

          <input
            type="date"
            className="clients-control-date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            title="Created to date"
          />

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
            onClick={fetchClients}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>

          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => openAdminModal(null)}
          >
            + Add Client / Plan
          </button>

          <button
            type="button"
            className="clients-export-btn"
            onClick={handleExportCsv}
            disabled={loading || filteredClients.length === 0}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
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

      {actionBanner && (
        <div className="info-banner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <span>{actionBanner}</span>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {lastCreatedOrder?.order && (
              <>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  onClick={() =>
                    handleDownloadOrderQuotation(
                      lastCreatedOrder.client,
                      lastCreatedOrder.order
                    )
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
                  className="btn btn-sm btn-secondary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  onClick={() =>
                    handleDownloadOrderInvoice(
                      lastCreatedOrder.client,
                      lastCreatedOrder.order
                    )
                  }
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
                    <path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" />
                    <path d="M12 17V7" />
                  </svg>
                  Bill / Invoice PDF
                </button>
              </>
            )}
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => {
                setActionBanner('');
                setLastCreatedOrder(null);
              }}
            >
              Dismiss
            </button>
          </div>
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

      {/* 4 KPI Stats Cards */}
      <div className="clients-kpi-grid">
        <div
          className={`clients-kpi-card${!hasActiveFilters ? ' is-active' : ''}`}
          onClick={handleResetFilters}
          title="Show all clients"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">TOTAL CLIENTS</span>
            <span className="clients-kpi-badge blue" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : clientStats.total}</div>
          <div className="clients-kpi-sub">
            {filteredClients.length} showing in table
          </div>
        </div>

        <div
          className={`clients-kpi-card${statusFilter === 'approved' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter((prev) => (prev === 'approved' ? 'all' : 'approved'))}
          title="Filter by approved clients"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">APPROVED CLIENTS</span>
            <span className="clients-kpi-badge green" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : clientStats.approved}</div>
          <div className="clients-kpi-sub">active accounts</div>
        </div>

        <div
          className={`clients-kpi-card${statusFilter === 'pending' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter((prev) => (prev === 'pending' ? 'all' : 'pending'))}
          title="Filter by pending clients"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">PENDING CLIENTS</span>
            <span className="clients-kpi-badge amber" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : clientStats.pending}</div>
          <div className="clients-kpi-sub">awaiting approval</div>
        </div>

        <div
          className={`clients-kpi-card${onboardedFilter === 'yes' ? ' is-active' : ''}`}
          onClick={() => setOnboardedFilter((prev) => (prev === 'yes' ? 'all' : 'yes'))}
          title="Filter by onboarded clients"
        >
          <div className="clients-kpi-top">
            <span className="clients-kpi-label">ONBOARDED CLIENTS</span>
            <span className="clients-kpi-badge indigo" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="8.5" cy="7" r="4" />
                <polyline points="17 11 19 13 23 9" />
              </svg>
            </span>
          </div>
          <div className="clients-kpi-value">{loading ? '—' : clientStats.onboarded}</div>
          <div className="clients-kpi-sub">
            {clientStats.notOnboarded} not onboarded
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className="clients-table-card">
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
                  <th>CLIENT ID</th>
                  <th>NAME / DOCTOR</th>
                  <th>COMPANY</th>
                  <th>PLAN</th>
                  <th>CONTACT</th>
                  <th>STATUS</th>
                  <th>PAYMENT</th>
                  <th>ONBOARDED</th>
                  <th>CREATED</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((client) => {
                  const created = formatDateParts(client.createdAt);
                  const clientOrder = clientPlanMap.get(client._id);
                  const planName = clientOrder
                    ? clientOrder.planName || clientOrder.planId || ''
                    : '';
                  return (
                    <tr
                      key={client._id}
                      className="clickable-row"
                      onClick={() => navigate(`/clients/${client._id}`)}
                    >
                      <td className="mono" style={{ fontWeight: 600, color: '#26204a' }}>
                        {client.clientId || '—'}
                      </td>
                      <td>
                        <div className="client-name-cell">
                          <span className="client-avatar" aria-hidden="true">
                            {getInitial(client.name || client.doctorName || client.companyName)}
                          </span>
                          <div>
                            <div className="primary-cell">{client.name || '—'}</div>
                            {client.doctorName && (
                              <div className="secondary-cell">Dr. {client.doctorName}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>{client.companyName || '—'}</td>
                      <td>
                        {planName ? (
                          <div>
                            <span className="clients-pill blue">{planName}</span>
                            {clientOrder?.periodMonths && (
                              <div className="secondary-cell" style={{ marginTop: '3px' }}>
                                {clientOrder.periodMonths} month(s)
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="secondary-cell">No Plan</span>
                        )}
                      </td>
                      <td>
                        <div className="primary-cell">{client.mobile || '—'}</div>
                        <div className="secondary-cell">{client.email || '—'}</div>
                      </td>
                      <td>
                        <span className={`clients-pill ${getStatusPillClass(client.status)}`}>
                          <span className="clients-pill-dot" />
                          {client.status || 'pending'}
                        </span>
                      </td>
                      <td>
                        <span className={`clients-pill ${getPaymentPillClass(client.paymentStatus)}`}>
                          <span className="clients-pill-dot" />
                          {client.paymentStatus || 'pending'}
                        </span>
                      </td>
                      <td>
                        {client.isOnboarded ? (
                          <span className="clients-pill green">
                            <span className="clients-pill-dot" />
                            Yes
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="clients-onboard-btn"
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
                      <td>
                        <div className="primary-cell">{created.date}</div>
                        {created.time && (
                          <div className="secondary-cell">{created.time}</div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {(client.status || 'pending') === 'approved' ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-secondary"
                              style={{ width: '32px', height: '32px', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                              disabled={statusUpdatingId === client._id}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleUpdateClientStatus(client, 'inactive');
                              }}
                              title="Mark Client Inactive"
                              aria-label="Mark Client Inactive"
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <circle cx="12" cy="12" r="10" />
                                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                              </svg>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                style={{ width: '32px', height: '32px', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                                disabled={statusUpdatingId === client._id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUpdateClientStatus(client, 'approved');
                                }}
                                title="Approve Client"
                                aria-label="Approve Client"
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <polyline points="20 6 9 17 4 12" />
                                </svg>
                              </button>
                              {(client.status || 'pending') === 'pending' && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-danger"
                                  style={{ width: '32px', height: '32px', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                                  disabled={statusUpdatingId === client._id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleUpdateClientStatus(client, 'rejected');
                                  }}
                                  title="Reject Client"
                                  aria-label="Reject Client"
                                >
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <line x1="18" y1="6" x2="6" y2="18" />
                                    <line x1="6" y1="6" x2="18" y2="18" />
                                  </svg>
                                </button>
                              )}
                            </>
                          )}
                          {clientOrder && (
                            <>
                              <button
                                type="button"
                                className="clients-icon-btn"
                                style={{ width: '32px', height: '32px', padding: 0, justifyContent: 'center' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadOrderQuotation(client, clientOrder);
                                }}
                                title="Quotation PDF"
                                aria-label="Download Quotation PDF"
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                  <polyline points="14 2 14 8 20 8" />
                                  <line x1="16" y1="13" x2="8" y2="13" />
                                  <line x1="16" y1="17" x2="8" y2="17" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                className="clients-icon-btn"
                                style={{ width: '32px', height: '32px', padding: 0, justifyContent: 'center' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadOrderInvoice(client, clientOrder);
                                }}
                                title="Bill / Invoice PDF"
                                aria-label="Download Invoice PDF"
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
                                  <path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" />
                                  <path d="M12 17V7" />
                                </svg>
                              </button>
                            </>
                          )}
                          {!planName && (
                            <button
                              type="button"
                              className="clients-icon-btn"
                              style={{ padding: '4px 8px', fontSize: '12px', height: 'auto' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                openAdminModal(client);
                              }}
                              title="Assign / Purchase Plan for this client"
                            >
                              + Plan
                            </button>
                          )}
                          <button
                            type="button"
                            className="clients-icon-btn"
                            style={{ width: '32px', height: '32px', padding: 0, justifyContent: 'center' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/clients/${client._id}`);
                            }}
                            title="View Details"
                            aria-label="View client details"
                          >
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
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
        {!loading && filteredClients.length > 0 && (
          <div className="clients-table-footer">
            <span>
              Showing <strong>{filteredClients.length}</strong> of <strong>{clients.length}</strong> clients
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

      {/* Admin Add Client / Purchase Plan Modal */}
      {adminModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-client-modal-title"
          onClick={() => !submittingAdminOrder && setAdminModalOpen(false)}
        >
          <div
            className="modal-card modal-card-wide"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 id="admin-client-modal-title" className="modal-title">
                  {adminMode === 'existing' ? 'Assign Plan & Manage Client' : 'Add Client & Purchase Plan'}
                </h2>
                <p className="modal-subtitle">
                  Create client, purchase subscription plan, approve &amp; onboard directly from Admin.
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => !submittingAdminOrder && setAdminModalOpen(false)}
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            <form
              onSubmit={handleAdminCreateOrder}
              style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}
            >
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px', flex: 1, minHeight: 0 }}>
                {adminFormError && (
                  <div className="alert alert-error" role="alert">
                    <span>{adminFormError}</span>
                  </div>
                )}

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${adminMode === 'new' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setAdminMode('new')}
                  >
                    New Client
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${adminMode === 'existing' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setAdminMode('existing')}
                    disabled={clients.length === 0}
                  >
                    Existing Client
                  </button>
                </div>

                {adminMode === 'existing' ? (
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                      Select Client *
                    </label>
                    <select
                      className="clients-control-select"
                      style={{ width: '100%', maxWidth: 'none' }}
                      value={selectedExistingClientId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        setSelectedExistingClientId(cid);
                        const found = clients.find((c) => c._id === cid);
                        if (found) {
                          setAdminForm((prev) => ({
                            ...prev,
                            email: found.email || '',
                            approvalStatus: found.status || 'approved',
                            onboardNow: !found.isOnboarded,
                          }));
                        }
                      }}
                      required
                    >
                      <option value="">-- Choose a client --</option>
                      {clients.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.clientId || '—'} · {c.name || 'Unnamed'} ({c.companyName || c.mobile || ''})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                        Full Name *
                      </label>
                      <input
                        type="text"
                        className="clients-control-input"
                        style={{ width: '100%', paddingLeft: '12px' }}
                        placeholder="e.g. Rajesh Kumar"
                        value={adminForm.customerName}
                        onChange={(e) => setAdminForm((p) => ({ ...p, customerName: e.target.value }))}
                        required
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                        Doctor Name
                      </label>
                      <input
                        type="text"
                        className="clients-control-input"
                        style={{ width: '100%', paddingLeft: '12px' }}
                        placeholder="e.g. Dr. Rajesh Kumar"
                        value={adminForm.doctorName}
                        onChange={(e) => setAdminForm((p) => ({ ...p, doctorName: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                        Clinic / Company Name *
                      </label>
                      <input
                        type="text"
                        className="clients-control-input"
                        style={{ width: '100%', paddingLeft: '12px' }}
                        placeholder="e.g. Timely Care Clinic"
                        value={adminForm.clinicName}
                        onChange={(e) => setAdminForm((p) => ({ ...p, clinicName: e.target.value }))}
                        required
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                        Mobile (10 digits) *
                      </label>
                      <input
                        type="tel"
                        className="clients-control-input"
                        style={{ width: '100%', paddingLeft: '12px' }}
                        placeholder="e.g. 9876543210"
                        value={adminForm.mobile}
                        onChange={(e) => setAdminForm((p) => ({ ...p, mobile: e.target.value }))}
                        required
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                        City
                      </label>
                      <input
                        type="text"
                        className="clients-control-input"
                        style={{ width: '100%', paddingLeft: '12px' }}
                        placeholder="e.g. Hyderabad"
                        value={adminForm.city}
                        onChange={(e) => setAdminForm((p) => ({ ...p, city: e.target.value }))}
                      />
                    </div>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                      Email {adminForm.onboardNow ? '*' : '(optional)'}
                    </label>
                    <input
                      type="email"
                      className="clients-control-input"
                      style={{ width: '100%', paddingLeft: '12px' }}
                      placeholder="client@clinic.com"
                      value={adminForm.email}
                      onChange={(e) => setAdminForm((p) => ({ ...p, email: e.target.value }))}
                      required={adminForm.onboardNow}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                      Select Plan
                    </label>
                    <select
                      className="clients-control-select"
                      style={{ width: '100%', maxWidth: 'none' }}
                      value={adminForm.planId}
                      onChange={(e) => setAdminForm((p) => ({ ...p, planId: e.target.value }))}
                    >
                      <option value="">No Plan (Client Only)</option>
                      {plans.map((plan) => (
                        <option key={plan.planId} value={plan.planId}>
                          {plan.name} (₹{plan.price?.now}/{plan.price?.unit || 'day'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                      Duration
                    </label>
                    <select
                      className="clients-control-select"
                      style={{ width: '100%', maxWidth: 'none' }}
                      value={adminForm.period}
                      disabled={!adminForm.planId}
                      onChange={(e) => setAdminForm((p) => ({ ...p, period: Number(e.target.value) }))}
                    >
                      <option value={1}>1 Month</option>
                      <option value={6}>6 Months</option>
                      <option value={12}>12 Months</option>
                      <option value={48}>48 Months (+1000 Credits)</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                      Coupon Code
                    </label>
                    <input
                      type="text"
                      className="clients-control-input"
                      style={{ width: '100%', paddingLeft: '12px', textTransform: 'uppercase' }}
                      placeholder="Optional"
                      value={adminForm.couponCode}
                      disabled={!adminForm.planId}
                      onChange={(e) => setAdminForm((p) => ({ ...p, couponCode: e.target.value }))}
                    />
                  </div>
                </div>

                {/* Live Quote Summary */}
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    fontSize: '13px',
                  }}
                >
                  {quoteLoading ? (
                    <span>Calculating quote...</span>
                  ) : quoteError ? (
                    <span style={{ color: '#b91c1c' }}>{quoteError}</span>
                  ) : quotePreview ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <span>
                        Base: <strong>₹{quotePreview.basePrice?.toLocaleString('en-IN')}</strong>
                        {quotePreview.couponDiscount > 0 && (
                          <> · Coupon: <strong style={{ color: '#15803d' }}>-₹{quotePreview.couponDiscount?.toLocaleString('en-IN')}</strong></>
                        )}
                        {' '}· GST (18%): <strong>₹{quotePreview.gstAmount?.toLocaleString('en-IN')}</strong>
                      </span>
                      <span>
                        Total Payable: <strong style={{ fontSize: '15px', color: '#1e1b4b' }}>₹{quotePreview.totalAmount?.toLocaleString('en-IN')}</strong>
                      </span>
                    </div>
                  ) : (
                    <span>Select a plan to preview pricing.</span>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                      Payment Status
                    </label>
                    <select
                      className="clients-control-select"
                      style={{ width: '100%', maxWidth: 'none' }}
                      value={adminForm.paymentStatus}
                      onChange={(e) => setAdminForm((p) => ({ ...p, paymentStatus: e.target.value }))}
                    >
                      <option value="paid">Paid (Activate Plan)</option>
                      <option value="pending">Pending</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                      Approval Status
                    </label>
                    <select
                      className="clients-control-select"
                      style={{ width: '100%', maxWidth: 'none' }}
                      value={adminForm.onboardNow ? 'approved' : adminForm.approvalStatus}
                      disabled={adminForm.onboardNow}
                      onChange={(e) => setAdminForm((p) => ({ ...p, approvalStatus: e.target.value }))}
                    >
                      <option value="approved">Approved</option>
                      <option value="pending">Pending</option>
                      <option value="inactive">Inactive</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                      Custom Password (optional)
                    </label>
                    <input
                      type="text"
                      className="clients-control-input"
                      style={{ width: '100%', paddingLeft: '12px' }}
                      placeholder="Leave blank to auto-generate 6 digits"
                      value={adminForm.password}
                      disabled={!adminForm.onboardNow}
                      onChange={(e) => setAdminForm((p) => ({ ...p, password: e.target.value }))}
                    />
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={adminForm.onboardNow}
                    onChange={(e) => setAdminForm((p) => ({ ...p, onboardNow: e.target.checked }))}
                  />
                  Approve &amp; Onboard client immediately (generates login password)
                </label>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                    Notes (optional)
                  </label>
                  <input
                    type="text"
                    className="clients-control-input"
                    style={{ width: '100%', paddingLeft: '12px' }}
                    placeholder="Admin notes or payment reference"
                    value={adminForm.notes}
                    onChange={(e) => setAdminForm((p) => ({ ...p, notes: e.target.value }))}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setAdminModalOpen(false)}
                  disabled={submittingAdminOrder}
                >
                  Cancel
                </button>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {adminForm.planId && quotePreview && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      onClick={handleDownloadModalQuotation}
                      disabled={submittingAdminOrder}
                      title="Download / Print Quotation PDF to share with client"
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <line x1="16" y1="13" x2="8" y2="13" />
                        <line x1="16" y1="17" x2="8" y2="17" />
                      </svg>
                      Quotation PDF
                    </button>
                  )}
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={submittingAdminOrder}
                  >
                    {submittingAdminOrder
                      ? 'Saving...'
                      : adminMode === 'existing'
                      ? 'Assign Plan & Save'
                      : adminForm.planId
                      ? 'Create Client & Purchase Plan'
                      : 'Create Client'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Clients;
