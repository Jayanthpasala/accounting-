/**
 * BI + Accounting Control — Audit Log Viewer
 * Renders filterable timeline of all system activity.
 */

(function () {
  'use strict';

  // Businesses managed via Config

  // ── Action display config ───────────────────────────────────
  const ACTION_CONFIG = {
    transaction_created:   { label: 'Created',    dotClass: 'created',    badgeClass: 'badge-created',    icon: '+',  description: 'New transaction logged' },
    transaction_approved:  { label: 'Approved',   dotClass: 'approved',   badgeClass: 'badge-approved',   icon: '✓',  description: 'Transaction approved' },
    transaction_rejected:  { label: 'Rejected',   dotClass: 'rejected',   badgeClass: 'badge-rejected',   icon: '✗',  description: 'Transaction rejected' },
    transaction_edited:    { label: 'Edited',     dotClass: 'edited',     badgeClass: 'badge-edited',     icon: '✎',  description: 'Transaction modified' },
    transaction_deleted:   { label: 'Deleted',    dotClass: 'rejected',   badgeClass: 'badge-rejected',   icon: '🗑',  description: 'Transaction deleted' },
    anomaly_flagged:       { label: 'Flagged',    dotClass: 'flagged',    badgeClass: 'badge-flagged',    icon: '⚠',  description: 'Anomaly detected' },
    anomaly_overridden:    { label: 'Overridden', dotClass: 'overridden', badgeClass: 'badge-overridden', icon: '⚡', description: 'Anomaly overridden by user' },
    user_login:            { label: 'Login',      dotClass: 'default',    badgeClass: 'badge-created',    icon: '→',  description: 'User logged in' },
    user_logout:           { label: 'Logout',     dotClass: 'default',    badgeClass: 'badge-created',    icon: '←',  description: 'User logged out' },
  };

  // ── DOM ─────────────────────────────────────────────────────
  const filterAction   = document.getElementById('filterAction');
  const filterDateFrom = document.getElementById('filterDateFrom');
  const filterDateTo   = document.getElementById('filterDateTo');
  const timeline       = document.getElementById('timeline');
  const emptyState     = document.getElementById('emptyState');
  const clearBtn       = document.getElementById('clearBtn');
  const summaryStrip   = document.getElementById('summaryStrip');
  const chipAll        = document.getElementById('chipAll');
  const chipCreated    = document.getElementById('chipCreated');
  const chipApproved   = document.getElementById('chipApproved');
  const chipRejected   = document.getElementById('chipRejected');
  const chipAnomaly    = document.getElementById('chipAnomaly');

  let activeChipFilter = 'all';

  // ── Init ────────────────────────────────────────────────────
  function init() {
    bindFilters();
    bindChips();
    bindClear();
    refresh();
  }

  function bindFilters() {
    filterAction.addEventListener('change', refresh);
    filterDateFrom.addEventListener('change', refresh);
    filterDateTo.addEventListener('change', refresh);
  }

  function bindChips() {
    summaryStrip.querySelectorAll('.summary-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const filter = chip.dataset.filter;
        activeChipFilter = filter;

        // Update chip active state
        summaryStrip.querySelectorAll('.summary-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');

        // Sync action dropdown
        if (filter === 'all') {
          filterAction.value = '';
        } else {
          filterAction.value = filter;
        }

        refresh();
      });
    });
  }

  function bindClear() {
    clearBtn.addEventListener('click', () => {
      if (confirm('Clear all audit logs? This cannot be undone.')) {
        AuditLog.clearAll();
        refresh();
      }
    });
  }

  // ── Refresh ─────────────────────────────────────────────────
  function refresh() {
    updateSummary();
    renderTimeline();
  }

  function updateSummary() {
    const counts = AuditLog.summary();
    const all = AuditLog.getAll();

    chipAll.textContent      = all.length;
    chipCreated.textContent  = counts['transaction_created'] || 0;
    chipApproved.textContent = counts['transaction_approved'] || 0;
    chipRejected.textContent = counts['transaction_rejected'] || 0;
    chipAnomaly.textContent  = (counts['anomaly_flagged'] || 0) + (counts['anomaly_overridden'] || 0);
  }

  function renderTimeline() {
    const filters = {};
    if (filterAction.value)   filters.action   = filterAction.value;
    if (filterDateFrom.value) filters.dateFrom  = filterDateFrom.value;
    if (filterDateTo.value)   filters.dateTo    = filterDateTo.value;

    const logs = AuditLog.query(filters);

    if (logs.length === 0) {
      timeline.innerHTML = '';
      emptyState.classList.add('show');
      return;
    }

    emptyState.classList.remove('show');

    // Group by date
    const grouped = groupByDate(logs);
    let html = '';

    for (const [date, entries] of grouped) {
      html += `<div class="date-header">${formatDateHeader(date)}</div>`;
      entries.forEach((entry, i) => {
        html += renderEntry(entry, i);
      });
    }

    timeline.innerHTML = html;
  }

  function groupByDate(logs) {
    const map = new Map();
    logs.forEach(log => {
      const date = log.timestamp.split('T')[0];
      if (!map.has(date)) map.set(date, []);
      map.get(date).push(log);
    });
    return map;
  }

  function formatDateHeader(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (dateStr === formatISO(today)) return '📅 Today';
    if (dateStr === formatISO(yesterday)) return '📅 Yesterday';

    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  function formatISO(d) {
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  function renderEntry(entry, index) {
    const cfg = ACTION_CONFIG[entry.action] || ACTION_CONFIG['user_login'];
    const time = new Date(entry.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const delay = index * 0.03;

    // Build meta lines
    const metaHtml = buildMetaHtml(entry);

    return `
      <div class="log-entry" style="animation-delay:${delay}s">
        <div class="log-dot ${cfg.dotClass}"></div>
        <div class="log-content">
          <div class="log-action">
            <span class="action-badge ${cfg.badgeClass}">${cfg.label}</span>
            <span>${cfg.description}</span>
          </div>
          ${metaHtml}
        </div>
        <span class="log-time">${time}</span>
      </div>`;
  }

  function buildMetaHtml(entry) {
    const m = entry.meta;
    if (!m || Object.keys(m).length === 0) return '';

    const rows = [];

    if (m.txn_id)      rows.push(metaRow('id', m.txn_id));
    if (m.type)        rows.push(metaRow('type', m.type));
    if (m.amount)      rows.push(metaRow('amount', '₹' + parseFloat(m.amount).toLocaleString('en-IN')));
    if (m.category)    rows.push(metaRow('category', m.category));
    if (m.business_id) rows.push(metaRow('business', Config.getBizName(m.business_id)));
    if (m.reason)      rows.push(metaRow('reason', m.reason));

    if (m.changes) {
      Object.entries(m.changes).forEach(([field, change]) => {
        rows.push(metaRow(field, `${change.old} → ${change.new}`));
      });
    }

    if (entry.user) rows.push(metaRow('user', entry.user));

    if (rows.length === 0) return '';

    return `<div class="log-meta">${rows.join('')}</div>`;
  }

  function metaRow(key, val) {
    return `<div class="log-meta-row"><span class="meta-key">${escapeHtml(key)}:</span><span class="meta-val">${escapeHtml(String(val))}</span></div>`;
  }

  function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }

  // ── Boot ────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();
