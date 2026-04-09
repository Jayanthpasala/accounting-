/**
 * BI + Accounting Control — Approvals
 * Role-based approval workflow.
 */

(function () {
  'use strict';

  // Businesses managed via Config

  // ── DOM ─────────────────────────────────────────────────────
  const accessDenied   = document.getElementById('accessDenied');
  const approvalsBody  = document.getElementById('approvalsBody');
  const roleAdmin      = document.getElementById('roleAdmin');
  const roleStaff      = document.getElementById('roleStaff');
  const statPending    = document.getElementById('statPending');
  const statApproved   = document.getElementById('statApproved');
  const statRejected   = document.getElementById('statRejected');
  const badgePending   = document.getElementById('badgePending');
  const tabPending     = document.getElementById('tabPending');
  const tabApproved    = document.getElementById('tabApproved');
  const tabRejected    = document.getElementById('tabRejected');
  const txnList        = document.getElementById('txnList');
  const emptyState     = document.getElementById('emptyState');
  const emptyMsg       = document.getElementById('emptyMsg');
  const confirmOverlay = document.getElementById('confirmOverlay');
  const modalIcon      = document.getElementById('modalIcon');
  const modalTitle     = document.getElementById('modalTitle');
  const modalDesc      = document.getElementById('modalDesc');
  const modalDetails   = document.getElementById('modalDetails');
  const modalCancel    = document.getElementById('modalCancel');
  const modalConfirm   = document.getElementById('modalConfirm');
  const toast          = document.getElementById('toast');
  const toastIcon      = document.getElementById('toastIcon');
  const toastMsg       = document.getElementById('toastMsg');

  let currentRole   = 'admin';
  let activeTab     = 'pending';
  let pendingAction = null; // { id, action }

  // ── Initialise ──────────────────────────────────────────────
  function init() {
    bindRoleSwitcher();
    bindTabs();
    bindModal();
    refresh();
  }

  // ── Data Layer ──────────────────────────────────────────────
  function getAll() {
    return JSON.parse(localStorage.getItem('transactions') || '[]');
  }

  function saveAll(txns) {
    localStorage.setItem('transactions', JSON.stringify(txns));
  }

  function updateStatus(id, newStatus) {
    const txns = getAll();
    const idx = txns.findIndex(t => t.id === id);
    if (idx === -1) return false;
    txns[idx].status = newStatus;
    txns[idx].resolved_at = new Date().toISOString();
    txns[idx].resolved_by = 'admin'; // placeholder
    saveAll(txns);
    return true;
  }

  // ── Role Switcher ──────────────────────────────────────────
  function bindRoleSwitcher() {
    roleAdmin.addEventListener('click', () => setRole('admin'));
    roleStaff.addEventListener('click', () => setRole('staff'));
  }

  function setRole(role) {
    currentRole = role;
    roleAdmin.classList.toggle('active', role === 'admin');
    roleStaff.classList.toggle('active', role === 'staff');
    accessDenied.classList.toggle('show', role === 'staff');
  }

  // ── Tabs ────────────────────────────────────────────────────
  function bindTabs() {
    [tabPending, tabApproved, tabRejected].forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.status;
        updateTabUI();
        renderList();
      });
    });
  }

  function updateTabUI() {
    [tabPending, tabApproved, tabRejected].forEach(btn => {
      btn.classList.toggle('active', btn.dataset.status === activeTab);
    });
  }

  // ── Render ──────────────────────────────────────────────────
  function refresh() {
    const txns = getAll();
    const pending  = txns.filter(t => t.status === 'pending');
    const approved = txns.filter(t => t.status === 'approved');
    const rejected = txns.filter(t => t.status === 'rejected');

    statPending.textContent  = pending.length;
    statApproved.textContent = approved.length;
    statRejected.textContent = rejected.length;
    badgePending.textContent = pending.length;

    renderList();
  }

  function renderList() {
    const txns = getAll()
      .filter(t => t.status === activeTab)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    if (txns.length === 0) {
      txnList.innerHTML = '';
      emptyMsg.textContent = `No ${activeTab} transactions.`;
      emptyState.classList.add('show');
      return;
    }

    emptyState.classList.remove('show');
    txnList.innerHTML = txns.map((t, i) => renderCard(t, i)).join('');

    // Bind action buttons
    txnList.querySelectorAll('[data-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id     = btn.dataset.id;
        const action = btn.dataset.action;
        showConfirm(id, action);
      });
    });
  }

  function renderCard(t, index) {
    const sign    = t.type === 'sale' ? '+' : '-';
    const bizName = Config.getBizName(t.business_id);
    const amount  = parseFloat(t.amount).toLocaleString('en-IN');
    const delay   = index * 0.05;

    let noteHtml = '';
    if (t.note) {
      noteHtml = `<div class="card-note">${escapeHtml(t.note)}</div>`;
    }

    let actionsHtml = '';
    if (activeTab === 'pending') {
      actionsHtml = `
        <div class="card-actions">
          <button class="action-btn btn-approve" data-id="${t.id}" data-action="approved">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            Approve
          </button>
          <button class="action-btn btn-reject" data-id="${t.id}" data-action="rejected">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            Reject
          </button>
        </div>`;
    } else {
      const resolvedTime = t.resolved_at ? new Date(t.resolved_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : '';
      actionsHtml = `<span class="card-resolved">${resolvedTime}</span>`;
    }

    return `
      <div class="txn-card" id="card-${t.id}" style="animation-delay:${delay}s">
        <div class="card-top">
          <div class="card-type-dot ${t.type}"></div>
          <div class="card-info">
            <div class="card-category">${escapeHtml(t.category)}</div>
            <div class="card-meta">
              <span>${bizName}</span>
              <span>•</span>
              <span>${t.date}</span>
            </div>
          </div>
          <span class="card-amount ${t.type}">${sign}₹${amount}</span>
        </div>
        ${noteHtml}
        <div class="card-status-bar">
          <span class="status-pill ${t.status}">${t.status}</span>
          ${actionsHtml}
        </div>
      </div>`;
  }

  // ── Confirm Modal ──────────────────────────────────────────
  function bindModal() {
    modalCancel.addEventListener('click', hideConfirm);
    confirmOverlay.addEventListener('click', (e) => {
      if (e.target === confirmOverlay) hideConfirm();
    });
    modalConfirm.addEventListener('click', executeAction);
  }

  function showConfirm(id, action) {
    const txn = getAll().find(t => t.id === id);
    if (!txn) return;

    pendingAction = { id, action };
    const isApprove = action === 'approved';
    const bizName = BIZ[txn.business_id] || txn.business_id;

    // Icon
    modalIcon.className = `modal-icon ${isApprove ? 'approve' : 'reject'}`;
    modalIcon.innerHTML = isApprove
      ? '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
      : '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

    modalTitle.textContent = isApprove ? 'Approve Transaction' : 'Reject Transaction';
    modalDesc.textContent  = isApprove
      ? 'This transaction will be marked as approved and become final.'
      : 'This transaction will be rejected and excluded from reports.';

    // Details
    const sign = txn.type === 'sale' ? '+' : '-';
    modalDetails.innerHTML = `
      <div class="modal-detail-row"><span class="modal-detail-label">Type</span><span class="modal-detail-val">${capitalize(txn.type)}</span></div>
      <div class="modal-detail-row"><span class="modal-detail-label">Amount</span><span class="modal-detail-val">${sign}₹${parseFloat(txn.amount).toLocaleString('en-IN')}</span></div>
      <div class="modal-detail-row"><span class="modal-detail-label">Category</span><span class="modal-detail-val">${txn.category}</span></div>
      <div class="modal-detail-row"><span class="modal-detail-label">Business</span><span class="modal-detail-val">${bizName}</span></div>`;

    // Button style
    modalConfirm.className = `modal-btn modal-confirm ${isApprove ? 'approve-action' : 'reject-action'}`;
    modalConfirm.textContent = isApprove ? 'Approve' : 'Reject';

    confirmOverlay.classList.add('show');
  }

  function hideConfirm() {
    confirmOverlay.classList.remove('show');
    pendingAction = null;
  }

  function executeAction() {
    if (!pendingAction) return;
    const { id, action } = pendingAction;

    // Animate card out
    const card = document.getElementById(`card-${id}`);
    if (card) card.classList.add('removing');

    // Update data
    updateStatus(id, action);

    // Audit log: record approve/reject
    const txn = getAll().find(t => t.id === id);
    const txnSummary = txn ? { type: txn.type, amount: txn.amount, category: txn.category, business_id: txn.business_id } : {};
    if (action === 'approved') {
      AuditLog.logTxnApproved('admin', id, txnSummary);
    } else {
      AuditLog.logTxnRejected('admin', id, txnSummary);
    }

    hideConfirm();

    // Toast
    const isApprove = action === 'approved';
    toastIcon.className = `toast-icon ${isApprove ? 'green' : 'red'}`;
    toastIcon.innerHTML = isApprove
      ? '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>'
      : '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>';
    showToast(isApprove ? 'Transaction approved' : 'Transaction rejected');

    // Refresh after animation
    setTimeout(() => refresh(), 400);
  }

  // ── Toast ───────────────────────────────────────────────────
  function showToast(msg) {
    toastMsg.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2500);
  }

  // ── Helpers ─────────────────────────────────────────────────
  function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }

  // ── Boot ────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();
