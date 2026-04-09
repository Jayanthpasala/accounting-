import { transactionService } from '../services/transactionService.js';
import { escapeHtml, showToast } from '../components/ui.js';

(function () {
  const accessDenied = document.getElementById('accessDenied');
  const roleAdmin = document.getElementById('roleAdmin');
  const roleStaff = document.getElementById('roleStaff');
  const statPending = document.getElementById('statPending');
  const statApproved = document.getElementById('statApproved');
  const statRejected = document.getElementById('statRejected');
  const badgePending = document.getElementById('badgePending');
  const tabPending = document.getElementById('tabPending');
  const tabApproved = document.getElementById('tabApproved');
  const tabRejected = document.getElementById('tabRejected');
  const txnList = document.getElementById('txnList');
  const emptyState = document.getElementById('emptyState');
  const emptyMsg = document.getElementById('emptyMsg');
  const confirmOverlay = document.getElementById('confirmOverlay');
  const modalTitle = document.getElementById('modalTitle');
  const modalDesc = document.getElementById('modalDesc');
  const modalDetails = document.getElementById('modalDetails');
  const modalCancel = document.getElementById('modalCancel');
  const modalConfirm = document.getElementById('modalConfirm');
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toastMsg');

  let currentRole = 'admin';
  let activeTab = 'pending';
  let pendingAction = null;
  let transactions = [];

  function init() {
    bindRoleSwitcher();
    bindTabs();
    bindModal();
    refresh();
  }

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

  function bindTabs() {
    [tabPending, tabApproved, tabRejected].forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.status;
        [tabPending, tabApproved, tabRejected].forEach((t) => t.classList.toggle('active', t.dataset.status === activeTab));
        renderList();
      });
    });
  }

  function bindModal() {
    modalCancel.addEventListener('click', hideConfirm);
    confirmOverlay.addEventListener('click', (e) => {
      if (e.target === confirmOverlay) hideConfirm();
    });
    modalConfirm.addEventListener('click', executeAction);
  }

  async function refresh() {
    transactions = await transactionService.fetchTransactions();
    const pending = transactions.filter((t) => t.status === 'pending');
    const approved = transactions.filter((t) => t.status === 'approved');
    const rejected = transactions.filter((t) => t.status === 'rejected');

    statPending.textContent = pending.length;
    statApproved.textContent = approved.length;
    statRejected.textContent = rejected.length;
    badgePending.textContent = pending.length;
    renderList();
  }

  function renderList() {
    const filtered = transactions
      .filter((t) => t.status === activeTab)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    if (filtered.length === 0) {
      txnList.innerHTML = '';
      emptyMsg.textContent = `No ${activeTab} transactions.`;
      emptyState.classList.add('show');
      return;
    }

    emptyState.classList.remove('show');
    txnList.innerHTML = filtered.map((t) => {
      const sign = t.type === 'sale' ? '+' : '-';
      const bizName = window.Config.getBizName(t.business_id);
      const actions = activeTab === 'pending' ? `
        <div class="card-actions">
          <button class="action-btn btn-approve" data-id="${t.id}" data-action="approved">Approve</button>
          <button class="action-btn btn-reject" data-id="${t.id}" data-action="rejected">Reject</button>
        </div>` : '';
      return `
        <div class="txn-card" id="card-${t.id}">
          <div class="card-top">
            <div class="card-type-dot ${t.type}"></div>
            <div class="card-info">
              <div class="card-category">${escapeHtml(t.category)}</div>
              <div class="card-meta"><span>${escapeHtml(bizName)}</span><span>•</span><span>${t.date}</span></div>
            </div>
            <span class="card-amount ${t.type}">${sign}₹${parseFloat(t.amount).toLocaleString('en-IN')}</span>
          </div>
          ${t.note ? `<div class="card-note">${escapeHtml(t.note)}</div>` : ''}
          <div class="card-status-bar"><span class="status-pill ${t.status}">${t.status}</span>${actions}</div>
        </div>`;
    }).join('');

    txnList.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => showConfirm(btn.dataset.id, btn.dataset.action));
    });
  }

  function showConfirm(id, action) {
    const txn = transactions.find((t) => t.id === id);
    if (!txn) return;
    pendingAction = { id, action };
    modalTitle.textContent = action === 'approved' ? 'Approve Transaction' : 'Reject Transaction';
    modalDesc.textContent = action === 'approved'
      ? 'This transaction will be marked as approved.'
      : 'This transaction will be rejected.';
    modalDetails.innerHTML = `
      <div class="modal-detail-row"><span class="modal-detail-label">Type</span><span class="modal-detail-val">${escapeHtml(txn.type)}</span></div>
      <div class="modal-detail-row"><span class="modal-detail-label">Amount</span><span class="modal-detail-val">₹${parseFloat(txn.amount).toLocaleString('en-IN')}</span></div>
      <div class="modal-detail-row"><span class="modal-detail-label">Category</span><span class="modal-detail-val">${escapeHtml(txn.category)}</span></div>
    `;
    confirmOverlay.classList.add('show');
  }

  function hideConfirm() {
    confirmOverlay.classList.remove('show');
    pendingAction = null;
  }

  async function executeAction() {
    if (!pendingAction) return;
    const { id, action } = pendingAction;
    hideConfirm();

    try {
      const actor = (window.CurrentUser && (window.CurrentUser.username || window.CurrentUser.email)) || 'admin';
      await transactionService.updateTransactionStatus(id, action, actor);
      await transactionService.addAuditLog({
        id: 'log_' + Date.now().toString(36),
        action: action === 'approved' ? 'transaction_approved' : 'transaction_rejected',
        user: actor,
        timestamp: new Date().toISOString(),
        meta: { txn_id: id }
      });
      showToast(toast, toastMsg, action === 'approved' ? 'Transaction approved' : 'Transaction rejected');
      await refresh();
    } catch (error) {
      console.error('Approval update failed:', error);
      showToast(toast, toastMsg, 'Action failed. Please try again.');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
