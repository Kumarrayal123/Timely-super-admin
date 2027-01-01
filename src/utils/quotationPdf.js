function escapeHtml(value) {
  const str = value == null ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInr(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}

function formatDisplayDate(dateValue) {
  const dt = dateValue ? new Date(dateValue) : new Date();
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function openDocumentPdf({
  docType = 'Quotation',
  docNumber,
  createdAt,
  validUntilDate,
  client = {},
  plan = {},
  periodMonths = 12,
  pricing = {},
  products = [],
  paymentStatus = '',
  paymentMethod = '',
  razorpayPaymentId = '',
  startDate = null,
  endDate = null,
  notes = '',
}) {
  const isInvoice = docType.toLowerCase().includes('invoice');
  const now = createdAt ? new Date(createdAt) : new Date();
  const validUntil = validUntilDate ? new Date(validUntilDate) : new Date(now);
  if (!validUntilDate) {
    validUntil.setDate(validUntil.getDate() + 15);
  }

  const numberPrefix = isInvoice ? 'INV' : 'QTN';
  const resolvedDocNumber =
    docNumber ||
    `${numberPrefix}-${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;

  const clientName = client.name || client.customerName || 'Valued Client';
  const doctorName = client.doctorName || '';
  const clinicName = client.companyName || client.clinicName || '';
  const mobile = client.mobile || '';
  const email = client.email || '';
  const city = client.city || '';
  const clientId = client.clientId || '';

  const planName = plan.name || plan.planName || plan.planId || 'Subscription Plan';
  const planSub = plan.subName || '';
  const periodLabel = `${Number(periodMonths) || 1} Month${Number(periodMonths) === 1 ? '' : 's'}`;

  const oldBase = Number(pricing.oldBasePrice || 0);
  const basePrice = Number(pricing.basePrice || 0);
  const planDiscount = Number(pricing.planDiscount || Math.max(0, oldBase - basePrice));
  const couponCode = pricing.couponCode || '';
  const couponDiscount = Number(pricing.couponDiscount || 0);
  const priceAfterCoupon = Number(
    pricing.priceAfterCoupon != null ? pricing.priceAfterCoupon : Math.max(0, basePrice - couponDiscount)
  );
  const gstAmount = Number(pricing.gstAmount || 0);
  const totalAmount = Number(pricing.totalAmount || priceAfterCoupon + gstAmount);
  const totalSaved = Number(pricing.totalSaved || 0);
  const timelyCredits = Number(pricing.timelyCredits || 0);

  const featureRows = [];
  if (Array.isArray(products) && products.length > 0) {
    products.forEach((p) => {
      featureRows.push({
        group: p.groupTitle || '',
        label: p.label || '',
        subItems: Array.isArray(p.subItems) ? p.subItems : [],
      });
    });
  } else if (Array.isArray(plan.groups) && plan.groups.length > 0) {
    plan.groups.forEach((g) => {
      if (Array.isArray(g.items)) {
        g.items.forEach((item) => {
          featureRows.push({
            group: g.title || '',
            label: item.label || '',
            subItems: Array.isArray(item.subItems) ? item.subItems : [],
          });
        });
      }
    });
  }

  const featuresHtml = featureRows.length
    ? `<div class="section">
        <div class="section-title">Included Modules &amp; Features</div>
        <div class="features-grid">
          ${featureRows
            .map(
              (f) => `
            <div class="feature-card">
              <div class="feature-title">${escapeHtml(f.label)}</div>
              ${
                f.subItems.length
                  ? `<ul class="feature-list">${f.subItems
                      .map((s) => `<li>${escapeHtml(s)}</li>`)
                      .join('')}</ul>`
                  : ''
              }
            </div>`
            )
            .join('')}
        </div>
      </div>`
    : '';

  const normalizedPayStatus = (paymentStatus || '').toUpperCase();
  const payBadgeClass =
    normalizedPayStatus === 'PAID'
      ? 'badge-paid'
      : normalizedPayStatus === 'FAILED'
      ? 'badge-failed'
      : 'badge-pending';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(docType)} - ${escapeHtml(resolvedDocNumber)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Arial, sans-serif;
      color: #1e293b;
      margin: 0;
      padding: 28px 34px;
      background: #ffffff;
      font-size: 13px;
      line-height: 1.5;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #26204a;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-mark {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      background: #26204a;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 16px;
      letter-spacing: 0.5px;
    }
    .brand-name {
      font-size: 20px;
      font-weight: 800;
      color: #26204a;
      margin: 0;
    }
    .brand-sub {
      font-size: 12px;
      color: #64748b;
      margin: 2px 0 0;
    }
    .doc-meta { text-align: right; }
    .doc-type {
      font-size: 22px;
      font-weight: 800;
      color: #26204a;
      letter-spacing: 1px;
      text-transform: uppercase;
      margin: 0 0 6px;
    }
    .meta-line {
      font-size: 12px;
      color: #475569;
    }
    .status-badge {
      display: inline-block;
      margin-top: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    .badge-paid { background: #dcfce7; color: #166534; }
    .badge-pending { background: #fef3c7; color: #92400e; }
    .badge-failed { background: #fee2e2; color: #991b1b; }
    .two-col {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-bottom: 20px;
    }
    .info-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
    }
    .info-box-title {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
      font-weight: 700;
      margin-bottom: 6px;
    }
    .info-primary {
      font-size: 15px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 4px;
    }
    .info-row {
      font-size: 12.5px;
      color: #334155;
      margin-bottom: 2px;
    }
    .section { margin-bottom: 20px; }
    .section-title {
      font-size: 13px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #26204a;
      margin-bottom: 8px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #e2e8f0;
    }
    th {
      background: #26204a;
      color: #ffffff;
      text-align: left;
      padding: 10px 12px;
      font-size: 11.5px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    td {
      padding: 10px 12px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    .text-right { text-align: right; }
    .summary-wrap {
      display: flex;
      justify-content: flex-end;
      margin-top: 14px;
    }
    .summary-table {
      width: 340px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      overflow: hidden;
    }
    .summary-table td {
      padding: 7px 12px;
      font-size: 12.5px;
    }
    .summary-total td {
      background: #26204a;
      color: #ffffff;
      font-weight: 700;
      font-size: 14px;
      border-bottom: none;
    }
    .features-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .feature-card {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 12px;
      background: #fcfcfd;
    }
    .feature-title {
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 4px;
    }
    .feature-list {
      margin: 0;
      padding-left: 16px;
      color: #475569;
      font-size: 12px;
    }
    .footer-notes {
      margin-top: 22px;
      padding-top: 12px;
      border-top: 1px solid #e2e8f0;
      font-size: 11.5px;
      color: #64748b;
    }
    @media print {
      body { padding: 14px 18px; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <div class="brand-mark">TH</div>
      <div>
        <h1 class="brand-name">Timely Health Care</h1>
        <p class="brand-sub">Clinic Website, OPD &amp; HRMS Platform</p>
      </div>
    </div>
    <div class="doc-meta">
      <div class="doc-type">${escapeHtml(docType)}</div>
      <div class="meta-line"><strong>${isInvoice ? 'Invoice #' : 'Quote #'}:</strong> ${escapeHtml(resolvedDocNumber)}</div>
      <div class="meta-line"><strong>Date:</strong> ${escapeHtml(formatDisplayDate(now))}</div>
      ${
        isInvoice
          ? normalizedPayStatus
            ? `<div class="status-badge ${payBadgeClass}">${escapeHtml(normalizedPayStatus)}</div>`
            : ''
          : `<div class="meta-line"><strong>Valid Until:</strong> ${escapeHtml(formatDisplayDate(validUntil))}</div>`
      }
    </div>
  </div>

  <div class="two-col">
    <div class="info-box">
      <div class="info-box-title">${isInvoice ? 'Billed To' : 'Prepared For'}</div>
      <div class="info-primary">${escapeHtml(clientName)}</div>
      ${doctorName ? `<div class="info-row">Doctor: ${escapeHtml(doctorName)}</div>` : ''}
      ${clinicName ? `<div class="info-row">Clinic / Company: ${escapeHtml(clinicName)}</div>` : ''}
      ${city ? `<div class="info-row">City: ${escapeHtml(city)}</div>` : ''}
      ${mobile ? `<div class="info-row">Mobile: ${escapeHtml(mobile)}</div>` : ''}
      ${email ? `<div class="info-row">Email: ${escapeHtml(email)}</div>` : ''}
      ${clientId ? `<div class="info-row">Client ID: ${escapeHtml(clientId)}</div>` : ''}
    </div>

    <div class="info-box">
      <div class="info-box-title">${isInvoice ? 'Subscription & Payment' : 'Plan Summary'}</div>
      <div class="info-primary">${escapeHtml(planName)}</div>
      ${planSub ? `<div class="info-row">${escapeHtml(planSub)}</div>` : ''}
      <div class="info-row"><strong>Duration:</strong> ${escapeHtml(periodLabel)}</div>
      ${
        isInvoice && paymentMethod
          ? `<div class="info-row"><strong>Payment Method:</strong> ${escapeHtml(paymentMethod.toUpperCase())}</div>`
          : ''
      }
      ${
        isInvoice && razorpayPaymentId
          ? `<div class="info-row"><strong>Transaction ID:</strong> ${escapeHtml(razorpayPaymentId)}</div>`
          : ''
      }
      ${
        isInvoice && startDate
          ? `<div class="info-row"><strong>Validity:</strong> ${escapeHtml(formatDisplayDate(startDate))} → ${escapeHtml(formatDisplayDate(endDate))}</div>`
          : ''
      }
      ${
        !isInvoice && pricing.dailyRateNow != null
          ? `<div class="info-row"><strong>Effective Rate:</strong> ₹${escapeHtml(pricing.dailyRateNow)} / day</div>`
          : ''
      }
      ${
        timelyCredits > 0
          ? `<div class="info-row"><strong>Bonus Credits:</strong> ${escapeHtml(timelyCredits)} Timely Credits</div>`
          : ''
      }
    </div>
  </div>

  <div class="section">
    <div class="section-title">Pricing Breakdown</div>
    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th>Duration</th>
          <th class="text-right">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <strong>${escapeHtml(planName)}</strong>
            ${planSub ? `<div style="font-size:12px;color:#64748b;">${escapeHtml(planSub)}</div>` : ''}
          </td>
          <td>${escapeHtml(periodLabel)}</td>
          <td class="text-right">${escapeHtml(formatInr(oldBase > basePrice ? oldBase : basePrice))}</td>
        </tr>
      </tbody>
    </table>

    <div class="summary-wrap">
      <table class="summary-table">
        <tbody>
          ${
            planDiscount > 0
              ? `<tr><td>Plan Discount</td><td class="text-right" style="color:#15803d;">-${escapeHtml(formatInr(planDiscount))}</td></tr>`
              : ''
          }
          <tr>
            <td><strong>Subtotal (Base Price)</strong></td>
            <td class="text-right"><strong>${escapeHtml(formatInr(basePrice))}</strong></td>
          </tr>
          ${
            couponDiscount > 0
              ? `<tr><td>Coupon (${escapeHtml(couponCode || 'Applied')})</td><td class="text-right" style="color:#15803d;">-${escapeHtml(formatInr(couponDiscount))}</td></tr>`
              : ''
          }
          <tr>
            <td>GST (18%)</td>
            <td class="text-right">${escapeHtml(formatInr(gstAmount))}</td>
          </tr>
          <tr class="summary-total">
            <td>${isInvoice ? 'Total Amount' : 'Total Payable'}</td>
            <td class="text-right">${escapeHtml(formatInr(totalAmount))}</td>
          </tr>
        </tbody>
      </table>
    </div>
    ${
      totalSaved > 0
        ? `<div style="text-align:right;margin-top:6px;font-size:12px;color:#15803d;font-weight:600;">Total Savings: ${escapeHtml(formatInr(totalSaved))}</div>`
        : ''
    }
  </div>

  ${featuresHtml}

  <div class="footer-notes">
    ${notes ? `<div style="margin-bottom:6px;color:#334155;"><strong>Notes:</strong> ${escapeHtml(notes)}</div>` : ''}
    <div><strong>Terms &amp; Conditions:</strong></div>
    ${
      isInvoice
        ? `<div>1. GST @ 18% is included in the Total Amount.</div>
           <div>2. Subscription is subject to Timely Health Care service terms.</div>
           <div>3. This is a computer-generated tax invoice and does not require a physical signature.</div>`
        : `<div>1. This quotation is valid for 15 days from the date of issue.</div>
           <div>2. Subscription activation &amp; onboarding credentials will be issued upon payment confirmation.</div>
           <div>3. GST @ 18% is included in the Total Payable amount.</div>`
    }
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }
  }, 250);
}

/**
 * Generates and opens a print-ready Quotation PDF via a hidden iframe.
 */
export function downloadQuotationPdf(params) {
  openDocumentPdf({
    ...params,
    docType: 'Quotation',
    docNumber: params?.quotationNumber,
  });
}

/**
 * Generates and opens a print-ready Tax Invoice PDF via a hidden iframe.
 */
export function downloadInvoicePdf(params) {
  openDocumentPdf({
    ...params,
    docType: 'Tax Invoice',
    docNumber: params?.invoiceNumber,
  });
}
