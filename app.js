/**
 * BI + Accounting Control — Add Transaction
 * Form logic integrated with the centralised Validator.
 */

(function () {
  'use strict';

  const CATEGORIES = Config.get().categories;

  // ── DOM references ──────────────────────────────────────────
  const form           = document.getElementById('txnForm');
  const typeInput      = document.getElementById('txnType');
  const toggleGroup    = document.getElementById('typeToggle');
  const toggleSale     = document.getElementById('toggleSale');
  const toggleExp      = document.getElementById('toggleExpense');
  const amountEl       = document.getElementById('amount');
  const categoryEl     = document.getElementById('category');
  const businessEl     = document.getElementById('business');
  const dateEl         = document.getElementById('date');
  const noteEl         = document.getElementById('note');
  const submitBtn      = document.getElementById('submitBtn');
  const toast          = document.getElementById('toast');
  const toastMsg       = document.getElementById('toastMsg');
  const warningOverlay = document.getElementById('warningOverlay');
  const warningMsg     = document.getElementById('warningMsg');
  const warningDetails = document.getElementById('warningDetails');
  const warningCancel  = document.getElementById('warningCancel');
  const warningProceed = document.getElementById('warningProceed');

  let pendingSave = null; // holds transaction data awaiting anomaly confirmation

  // ── Initialise ──────────────────────────────────────────────
  function init() {
    setDefaultDate();
    populateBusinesses();
    populateCategories('sale');
    bindToggle();
    bindFieldValidation();
    bindWarningModal();
    form.addEventListener('submit', handleSubmit);
  }

  /** Set date input to today */
  function setDefaultDate() {
    const today = new Date();
    const yyyy  = today.getFullYear();
    const mm    = String(today.getMonth() + 1).padStart(2, '0');
    const dd    = String(today.getDate()).padStart(2, '0');
    dateEl.value = `${yyyy}-${mm}-${dd}`;
  }

  /** Fill the category <select> based on type */
  function populateCategories(type) {
    const cats = CATEGORIES[type] || [];
    categoryEl.innerHTML = '<option value="" disabled selected>Select category</option>';
    cats.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      categoryEl.appendChild(opt);
    });
  }

  function populateBusinesses() {
    const biz = Config.get().businesses;
    businessEl.innerHTML = '<option value="" disabled selected>Select location</option>';
    Object.entries(biz).forEach(([id, name]) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = name;
      businessEl.appendChild(opt);
    });
  }

  // ── Toggle: Sale / Expense ──────────────────────────────────
  function bindToggle() {
    toggleSale.addEventListener('click', () => setType('sale'));
    toggleExp.addEventListener('click',  () => setType('expense'));
  }

  function setType(type) {
    typeInput.value = type;

    toggleSale.classList.toggle('active', type === 'sale');
    toggleExp.classList.toggle('active',  type === 'expense');
    toggleGroup.classList.toggle('expense', type === 'expense');

    populateCategories(type);

    submitBtn.classList.remove('is-sale', 'is-expense');
    submitBtn.classList.add(type === 'sale' ? 'is-sale' : 'is-expense');
  }

  // ── Field-Level Validation (on blur / input) ────────────────
  function bindFieldValidation() {
    const fields = ['amount', 'category', 'business', 'date'];

    fields.forEach(name => {
      const el = form.elements[name];
      if (!el) return;

      // Validate on blur
      el.addEventListener('blur', () => {
        const result = Validator.validateField(name, el.value.trim());
        const fieldWrap = el.closest('.field');
        Validator.applyFieldUI(fieldWrap, result.errors);
      });

      // Clear error on input
      el.addEventListener('input', () => {
        const fieldWrap = el.closest('.field');
        if (fieldWrap) {
          fieldWrap.classList.remove('has-error', 'has-warning');
        }
      });
    });
  }

  // ── Form Submit ─────────────────────────────────────────────
  function handleSubmit(e) {
    e.preventDefault();

    const formData = {
      amount:   amountEl.value.trim(),
      category: categoryEl.value,
      business: businessEl.value,
      date:     dateEl.value,
    };

    // Step 1: Run full validation
    const result = Validator.validateAll(formData);

    // Apply UI for all fields
    Object.keys(result.fieldErrors).forEach(name => {
      const el = form.elements[name];
      if (!el) return;
      Validator.applyFieldUI(el.closest('.field'), result.fieldErrors[name]);
    });

    if (!result.valid) {
      // Focus first error field
      const firstErr = form.querySelector('.field.has-error input, .field.has-error select');
      if (firstErr) firstErr.focus();
      shakeButton();
      return;
    }

    // Step 2: Check for anomalies
    const anomaly = Validator.checkAmountAnomaly(
      formData.amount,
      typeInput.value,
      formData.business
    );

    if (anomaly.flagged) {
      // Log the anomaly detection
      AuditLog.logAnomalyFlagged('current_user', formData, anomaly);
      // Show warning modal — user decides
      showAnomalyWarning(anomaly, formData);
      return;
    }

    // Step 3: All clear — save
    saveTransaction();
  }

  /** Build transaction object and persist */
  function saveTransaction() {
    const txn = {
      id:          generateId(),
      type:        typeInput.value,
      amount:      parseFloat(amountEl.value),
      category:    categoryEl.value,
      business_id: businessEl.value,
      date:        dateEl.value,
      note:        noteEl.value.trim() || null,
      status:      'pending',
      created_by:  'current_user',
      created_at:  new Date().toISOString(),
    };

    setLoading(true);
    setTimeout(() => {
      persistTxn(txn);
      // Audit log: transaction created
      AuditLog.logTxnCreated(txn.created_by, txn);
      setLoading(false);
      showToast(`${capitalise(txn.type)} of ₹${txn.amount.toLocaleString('en-IN')} saved`);
      resetForm();
    }, 600);
  }

  // ── Anomaly Warning Modal ──────────────────────────────────
  function bindWarningModal() {
    warningCancel.addEventListener('click', () => {
      warningOverlay.classList.remove('show');
      pendingSave = null;
      amountEl.focus();
    });

    warningProceed.addEventListener('click', () => {
      warningOverlay.classList.remove('show');
      // Audit log: user overrode the anomaly warning
      AuditLog.logAnomalyOverridden('current_user', {
        amount:   amountEl.value,
        category: categoryEl.value,
        business: businessEl.value,
      });
      pendingSave = null;
      saveTransaction();
    });

    warningOverlay.addEventListener('click', (e) => {
      if (e.target === warningOverlay) {
        warningOverlay.classList.remove('show');
        pendingSave = null;
      }
    });
  }

  function showAnomalyWarning(anomaly, formData) {
    warningMsg.textContent = anomaly.reason;

    const d = anomaly.details;
    let detailsHtml = '';

    detailsHtml += `<div class="warning-detail-row">
      <span class="warning-detail-label">Entered Amount</span>
      <span class="warning-detail-val flagged">₹${parseFloat(formData.amount).toLocaleString('en-IN')}</span>
    </div>`;

    if (d.check === 'absolute') {
      detailsHtml += `<div class="warning-detail-row">
        <span class="warning-detail-label">Threshold</span>
        <span class="warning-detail-val">₹${d.threshold.toLocaleString('en-IN')}</span>
      </div>`;
    }

    if (d.check === 'average') {
      detailsHtml += `<div class="warning-detail-row">
        <span class="warning-detail-label">Historical Average</span>
        <span class="warning-detail-val">₹${Math.round(d.average).toLocaleString('en-IN')}</span>
      </div>`;
      detailsHtml += `<div class="warning-detail-row">
        <span class="warning-detail-label">Times Higher</span>
        <span class="warning-detail-val flagged">${d.multiplier.toFixed(1)}×</span>
      </div>`;
    }

    warningDetails.innerHTML = detailsHtml;
    warningOverlay.classList.add('show');
  }

  // ── Button shake on validation failure ──────────────────────
  function shakeButton() {
    submitBtn.style.animation = 'shake 0.4s ease';
    submitBtn.addEventListener('animationend', () => {
      submitBtn.style.animation = '';
    }, { once: true });
  }

  // ── Helpers ─────────────────────────────────────────────────
  function setLoading(on) {
    submitBtn.classList.toggle('loading', on);
    submitBtn.disabled = on;
  }

  function persistTxn(txn) {
    const stored = JSON.parse(localStorage.getItem('transactions') || '[]');
    stored.push(txn);
    localStorage.setItem('transactions', JSON.stringify(stored));
    console.log('✅ Transaction saved:', txn);
  }

  function resetForm() {
    amountEl.value = '';
    categoryEl.selectedIndex = 0;
    businessEl.selectedIndex = 0;
    noteEl.value = '';
    setDefaultDate();
    setType('sale');
    Validator.clearAllUI(form);
  }

  function generateId() {
    return 'txn_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function capitalise(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function showToast(msg) {
    toastMsg.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
  }

  // ── Boot ────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();
