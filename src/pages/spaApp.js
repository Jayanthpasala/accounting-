import { transactionService } from '../services/transactionService.js';
import { dashboardService } from '../services/dashboardService.js';
import { formatCurrency, formatDateISO } from '../utils/calculations.js';
import { escapeHtml } from '../components/ui.js';

(function () {
  const today = formatDateISO(new Date());
  const state = {
    type: 'sale',
    date: today,
    categories: window.Config.get().categories,
    businesses: window.Config.get().businesses,
    isLoadingDashboard: false,
    isSaving: false
  };

  const todayLabel = document.getElementById('todayLabel');
  const kpiSales = document.getElementById('kpiSales');
  const kpiExpenses = document.getElementById('kpiExpenses');
  const kpiProfit = document.getElementById('kpiProfit');
  const txnList = document.getElementById('txnList');
  const txnEmpty = document.getElementById('txnEmpty');
  const dashboardLoading = document.getElementById('dashboardLoading');

  const addTxnFab = document.getElementById('addTxnFab');
  const txnModal = document.getElementById('txnModal');
  const closeModal = document.getElementById('closeModal');
  const typeToggle = document.getElementById('typeToggle');
  const txnAmount = document.getElementById('txnAmount');
  const txnCategory = document.getElementById('txnCategory');
  const txnNote = document.getElementById('txnNote');
  const saveTxn = document.getElementById('saveTxn');
  const modalError = document.getElementById('modalError');
  const toast = document.getElementById('toast');

  function init() {
    todayLabel.textContent = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    bindEvents();
    renderCategoryOptions();
    refreshDashboard();
    updateSaveState();
  }

  function bindEvents() {
    addTxnFab.addEventListener('click', openModal);
    closeModal.addEventListener('click', closeTxnModal);
    txnModal.addEventListener('click', (e) => {
      if (e.target === txnModal) closeTxnModal();
    });

    typeToggle.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.type = btn.dataset.type;
        typeToggle.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
        renderCategoryOptions();
        updateSaveState();
      });
    });

    txnAmount.addEventListener('input', updateSaveState);
    txnCategory.addEventListener('change', updateSaveState);
    saveTxn.addEventListener('click', handleSaveTransaction);
  }

  async function refreshDashboard() {
    if (state.isLoadingDashboard) return;
    state.isLoadingDashboard = true;
    dashboardLoading.classList.add('show');

    try {
      const summary = await dashboardService.getDailySummary(state.date, 'all');
      kpiSales.textContent = formatCurrency(summary.totalSales);
      kpiExpenses.textContent = formatCurrency(summary.totalExpenses);
      kpiProfit.textContent = formatCurrency(summary.profit);

      const txns = await transactionService.getTransactions({ date: state.date });
      const sorted = [...txns].sort((a, b) => new Date(b.createdAt || b.created_at || 0) - new Date(a.createdAt || a.created_at || 0));

      if (!sorted.length) {
        txnList.innerHTML = '';
        txnEmpty.style.display = 'block';
      } else {
        txnEmpty.style.display = 'none';
        txnList.innerHTML = sorted.slice(0, 30).map((t) => {
          const amount = Number(t.amount || 0);
          const sign = t.type === 'expense' ? '-' : '+';
          return `<article class="txn-item">
            <div>
              <div class="txn-type ${escapeHtml(t.type || 'sale')}">${escapeHtml(t.type || 'sale')}</div>
              <div>${escapeHtml(t.category || 'Uncategorized')}</div>
              <div class="txn-meta">${escapeHtml(t.note || 'No note')} • <span class="status ${escapeHtml(t.status || 'pending')}">${escapeHtml(t.status || 'pending')}</span></div>
            </div>
            <strong class="txn-amt ${escapeHtml(t.type || 'sale')}">${sign}${formatCurrency(Math.abs(amount))}</strong>
          </article>`;
        }).join('');
      }
    } finally {
      dashboardLoading.classList.remove('show');
      state.isLoadingDashboard = false;
    }
  }

  function renderCategoryOptions() {
    const options = state.categories[state.type] || [];
    txnCategory.innerHTML = options.map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join('');
  }


  function clearForm() {
    txnAmount.value = '';
    txnNote.value = '';
    state.type = 'sale';
    typeToggle.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.type === 'sale'));
    renderCategoryOptions();
    modalError.textContent = '';
    updateSaveState();
  }

  function openModal() {
    clearForm();
    txnModal.classList.add('show');
  }

  function closeTxnModal() {
    txnModal.classList.remove('show');
  }

  function updateSaveState() {
    const amount = Number(txnAmount.value);
    const category = txnCategory.value;
    const valid = Number.isFinite(amount) && amount > 0 && Boolean(category);
    saveTxn.disabled = !valid || state.isSaving;
  }

  async function handleSaveTransaction() {
    const amount = Number(txnAmount.value);
    const category = txnCategory.value;

    if (!Number.isFinite(amount) || amount <= 0 || !category) {
      modalError.textContent = 'Enter amount and choose category.';
      return;
    }

    state.isSaving = true;
    updateSaveState();
    modalError.textContent = '';
    saveTxn.textContent = 'Saving...';

    try {
      await transactionService.addTransaction({
        type: state.type,
        amount,
        category,
        businessId: Object.keys(state.businesses)[0],
        date: state.date,
        note: txnNote.value.trim() || null,
        createdBy: (window.CurrentUser && (window.CurrentUser.username || window.CurrentUser.email)) || 'current_user',
        status: 'pending'
      });

      closeTxnModal();
      clearForm();
      await refreshDashboard();
      showToast('Transaction added.');
    } catch (error) {
      modalError.textContent = `Save failed: ${error.message || 'Unknown error'}`;
    } finally {
      state.isSaving = false;
      saveTxn.textContent = 'Save Transaction';
      updateSaveState();
    }
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 1800);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
