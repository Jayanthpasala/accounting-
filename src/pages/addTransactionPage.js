import { transactionService } from '../services/transactionService.js';
import { validation } from '../utils/validation.js';
import { showToast } from '../components/ui.js';

(function () {
  const CATEGORIES = window.Config.get().categories;

  const form = document.getElementById('txnForm');
  const typeInput = document.getElementById('txnType');
  const toggleGroup = document.getElementById('typeToggle');
  const toggleSale = document.getElementById('toggleSale');
  const toggleExp = document.getElementById('toggleExpense');
  const amountEl = document.getElementById('amount');
  const categoryEl = document.getElementById('category');
  const businessEl = document.getElementById('business');
  const dateEl = document.getElementById('date');
  const noteEl = document.getElementById('note');
  const submitBtn = document.getElementById('submitBtn');
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toastMsg');
  const warningOverlay = document.getElementById('warningOverlay');
  const warningMsg = document.getElementById('warningMsg');
  const warningDetails = document.getElementById('warningDetails');
  const warningCancel = document.getElementById('warningCancel');
  const warningProceed = document.getElementById('warningProceed');

  let pendingAnomaly = null;

  function init() {
    setDefaultDate();
    populateBusinesses();
    populateCategories('sale');
    bindToggle();
    bindValidation();
    bindWarningModal();
    form.addEventListener('submit', handleSubmit);
  }

  function setDefaultDate() {
    const today = new Date();
    dateEl.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }

  function populateCategories(type) {
    const cats = CATEGORIES[type] || [];
    categoryEl.innerHTML = '<option value="" disabled selected>Select category</option>';
    cats.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      categoryEl.appendChild(opt);
    });
  }

  function populateBusinesses() {
    const biz = window.Config.get().businesses;
    businessEl.innerHTML = '<option value="" disabled selected>Select location</option>';
    Object.entries(biz).forEach(([id, name]) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = name;
      businessEl.appendChild(opt);
    });
  }

  function bindToggle() {
    toggleSale.addEventListener('click', () => setType('sale'));
    toggleExp.addEventListener('click', () => setType('expense'));
  }

  function setType(type) {
    typeInput.value = type;
    toggleSale.classList.toggle('active', type === 'sale');
    toggleExp.classList.toggle('active', type === 'expense');
    toggleGroup.classList.toggle('expense', type === 'expense');
    populateCategories(type);
    submitBtn.classList.remove('is-sale', 'is-expense');
    submitBtn.classList.add(type === 'sale' ? 'is-sale' : 'is-expense');
  }

  function bindValidation() {
    ['amount', 'category', 'business', 'date'].forEach((name) => {
      const el = form.elements[name];
      if (!el) return;
      el.addEventListener('blur', () => {
        const result = validation.validateField(name, el.value.trim());
        validation.applyFieldUI(el.closest('.field'), result.errors);
      });
      el.addEventListener('input', () => {
        const wrap = el.closest('.field');
        if (wrap) wrap.classList.remove('has-error', 'has-warning');
      });
    });
  }

  function bindWarningModal() {
    warningCancel.addEventListener('click', () => {
      pendingAnomaly = null;
      warningOverlay.classList.remove('show');
    });
    warningProceed.addEventListener('click', async () => {
      warningOverlay.classList.remove('show');
      await saveTransaction();
      pendingAnomaly = null;
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();

    const formData = {
      amount: amountEl.value.trim(),
      category: categoryEl.value,
      business: businessEl.value,
      date: dateEl.value
    };

    const result = validation.validateAll(formData);
    Object.keys(result.fieldErrors).forEach((name) => {
      const el = form.elements[name];
      if (!el) return;
      validation.applyFieldUI(el.closest('.field'), result.fieldErrors[name]);
    });
    if (!result.valid) return;

    const anomaly = await validation.checkAmountAnomaly(formData.amount, typeInput.value, formData.business);
    if (anomaly.flagged) {
      pendingAnomaly = anomaly;
      warningMsg.textContent = anomaly.reason;
      warningDetails.innerHTML = '';
      warningOverlay.classList.add('show');
      return;
    }

    await saveTransaction();
  }

  async function saveTransaction() {
    const actor = (window.CurrentUser && (window.CurrentUser.username || window.CurrentUser.email)) || 'current_user';
    const txn = {
      id: generateId(),
      type: typeInput.value,
      amount: parseFloat(amountEl.value),
      category: categoryEl.value,
      business_id: businessEl.value,
      date: dateEl.value,
      note: noteEl.value.trim() || null,
      status: 'pending',
      created_by: actor,
      created_at: new Date().toISOString()
    };

    setLoading(true);
    try {
      await transactionService.addTransaction(txn);
      await transactionService.addAuditLog({
        id: 'log_' + Date.now().toString(36),
        action: 'transaction_created',
        user: actor,
        timestamp: new Date().toISOString(),
        meta: { txn_id: txn.id, type: txn.type, amount: txn.amount, category: txn.category, business_id: txn.business_id }
      });
      showToast(toast, toastMsg, `${capitalize(txn.type)} of ₹${txn.amount.toLocaleString('en-IN')} saved`, 3000);
      resetForm();
    } catch (error) {
      console.error('Failed to save transaction:', error);
      showToast(toast, toastMsg, 'Save failed. Please try again.', 3000);
    } finally {
      setLoading(false);
    }
  }

  function setLoading(on) {
    submitBtn.classList.toggle('loading', on);
    submitBtn.disabled = on;
  }

  function resetForm() {
    amountEl.value = '';
    categoryEl.selectedIndex = 0;
    businessEl.selectedIndex = 0;
    noteEl.value = '';
    setDefaultDate();
    setType('sale');
    validation.clearAllUI(form);
  }

  function generateId() {
    return 'txn_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
