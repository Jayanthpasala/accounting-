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

  const documentInput = document.getElementById('documentInput');
  const uploadDropzone = document.getElementById('uploadDropzone');
  const chooseFileBtn = document.getElementById('chooseFileBtn');
  const removeFileBtn = document.getElementById('removeFileBtn');
  const uploadPreview = document.getElementById('uploadPreview');
  const extractStatus = document.getElementById('extractStatus');

  let pendingAnomaly = null;
  let uploadedDocument = null;

  function init() {
    setDefaultDate();
    populateBusinesses();
    populateCategories('sale');
    bindToggle();
    bindValidation();
    bindWarningModal();
    bindUpload();
    form.addEventListener('submit', handleSubmit);
    renderUploadPreview();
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
    if (uploadedDocument && uploadedDocument.extraction) {
      maybeApplyCategory(uploadedDocument.extraction.category);
    }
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

  function bindUpload() {
    chooseFileBtn.addEventListener('click', () => documentInput.click());
    uploadDropzone.addEventListener('click', () => documentInput.click());
    uploadDropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        documentInput.click();
      }
    });

    documentInput.addEventListener('change', async () => {
      const file = documentInput.files && documentInput.files[0];
      if (file) await handleFile(file);
    });

    ['dragenter', 'dragover'].forEach((evt) => {
      uploadDropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        uploadDropzone.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      uploadDropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        uploadDropzone.classList.remove('dragover');
      });
    });
    uploadDropzone.addEventListener('drop', async (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) await handleFile(file);
    });

    removeFileBtn.addEventListener('click', clearUpload);
  }

  async function handleFile(file) {
    if (!isSupportedFile(file)) {
      setDocumentError('Only image and PDF files are supported.');
      return;
    }

    clearDocumentError();
    if (uploadedDocument && uploadedDocument.objectUrl) {
      URL.revokeObjectURL(uploadedDocument.objectUrl);
    }
    const localDataUrl = await readFileAsDataUrl(file);
    const objectUrl = URL.createObjectURL(file);
    const extraction = await extractDocumentData(file);

    uploadedDocument = {
      id: 'doc_' + Date.now().toString(36),
      name: file.name,
      type: file.type || inferMimeType(file.name),
      size: file.size || 0,
      uploadedAt: new Date().toISOString(),
      objectUrl,
      localDataUrl,
      extraction
    };

    if (extraction) {
      applyExtraction(extraction);
      renderExtractionStatus(extraction, false);
    } else {
      renderExtractionStatus(null, true);
    }

    removeFileBtn.disabled = false;
    renderUploadPreview();
  }

  function isSupportedFile(file) {
    if (!file) return false;
    if ((file.type || '').startsWith('image/')) return true;
    if ((file.type || '').toLowerCase() === 'application/pdf') return true;
    return /\.pdf$/i.test(file.name || '');
  }

  function inferMimeType(name) {
    if (/\.pdf$/i.test(name || '')) return 'application/pdf';
    return 'image/*';
  }

  async function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result || '');
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(file);
    });
  }

  async function extractDocumentData(file) {
    // Future Gemini integration entry point.
    // For now, use lightweight filename hints so users can still benefit from auto-fill.
    const name = (file.name || '').toLowerCase();

    const amountMatch = name.match(/(\d{2,7}(?:\.\d{1,2})?)/);
    const dateIsoMatch = name.match(/(\d{4})[-_](\d{2})[-_](\d{2})/);
    const dateDmyMatch = name.match(/(\d{2})[-_](\d{2})[-_](\d{4})/);

    let date = null;
    if (dateIsoMatch) {
      date = `${dateIsoMatch[1]}-${dateIsoMatch[2]}-${dateIsoMatch[3]}`;
    } else if (dateDmyMatch) {
      date = `${dateDmyMatch[3]}-${dateDmyMatch[2]}-${dateDmyMatch[1]}`;
    }

    const category = guessCategoryFromFilename(name, typeInput.value);
    const amount = amountMatch ? Number(amountMatch[1]) : null;

    if (!amount && !date && !category) return null;

    return {
      amount,
      date,
      category,
      source: 'filename_heuristic'
    };
  }

  function guessCategoryFromFilename(name, type) {
    const allCategories = CATEGORIES[type] || [];
    const key = name.toLowerCase();
    return allCategories.find((cat) => key.includes(cat.toLowerCase())) || null;
  }

  function applyExtraction(extraction) {
    if (!extraction) return;
    if (!amountEl.value && Number.isFinite(extraction.amount) && extraction.amount > 0) {
      amountEl.value = String(extraction.amount);
    }
    if (!dateEl.value && extraction.date) {
      dateEl.value = extraction.date;
    }
    maybeApplyCategory(extraction.category);
  }

  function maybeApplyCategory(category) {
    if (!category) return;
    const exists = Array.from(categoryEl.options).some((opt) => opt.value === category);
    if (exists) categoryEl.value = category;
  }

  function renderUploadPreview() {
    if (!uploadedDocument) {
      uploadPreview.classList.add('empty');
      uploadPreview.innerHTML = '<div class="upload-sub-text">No file attached</div>';
      return;
    }

    uploadPreview.classList.remove('empty');
    const sizeKb = Math.max(1, Math.round(uploadedDocument.size / 1024));
    const meta = `<div class="preview-meta"><span>${escapeHtml(uploadedDocument.name)}</span><span>${sizeKb} KB</span></div>`;

    if ((uploadedDocument.type || '').startsWith('image/')) {
      uploadPreview.innerHTML = `${meta}<img src="${uploadedDocument.objectUrl}" alt="Document preview" />`;
      return;
    }

    uploadPreview.innerHTML = `${meta}<a class="preview-link" href="${uploadedDocument.objectUrl}" target="_blank" rel="noopener">Open PDF preview</a>`;
  }

  function renderExtractionStatus(extraction, failed) {
    if (failed) {
      extractStatus.innerHTML = 'Could not extract details. Continue with manual entry.';
      return;
    }

    const rows = [];
    if (extraction.amount) rows.push(row('Amount', `Rs ${Number(extraction.amount).toLocaleString('en-IN')}`));
    if (extraction.date) rows.push(row('Date', extraction.date));
    if (extraction.category) rows.push(row('Category', extraction.category));

    extractStatus.innerHTML = `Auto-filled from document (${extraction.source}).${rows.length ? `<div class="extract-list">${rows.join('')}</div>` : ''}`;
  }

  function row(label, value) {
    return `<div class="extract-row"><span class="extract-label">${escapeHtml(label)}</span><span class="extract-value">${escapeHtml(String(value))}</span></div>`;
  }

  function clearUpload() {
    if (uploadedDocument && uploadedDocument.objectUrl) {
      URL.revokeObjectURL(uploadedDocument.objectUrl);
    }
    uploadedDocument = null;
    documentInput.value = '';
    removeFileBtn.disabled = true;
    extractStatus.textContent = 'Upload a document to attempt auto-fill.';
    renderUploadPreview();
    clearDocumentError();
  }

  function setDocumentError(msg) {
    const field = document.getElementById('fieldDocument');
    const err = document.getElementById('errorDocument');
    if (field) field.classList.add('has-error');
    if (err) err.textContent = msg;
  }

  function clearDocumentError() {
    const field = document.getElementById('fieldDocument');
    const err = document.getElementById('errorDocument');
    if (field) field.classList.remove('has-error');
    if (err) err.textContent = '';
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
      businessId: businessEl.value,
      date: dateEl.value,
      note: noteEl.value.trim() || null,
      status: 'pending',
      createdBy: actor,
      createdAt: new Date().toISOString(),
      documentRef: uploadedDocument ? {
        id: uploadedDocument.id,
        name: uploadedDocument.name,
        type: uploadedDocument.type,
        size: uploadedDocument.size,
        uploadedAt: uploadedDocument.uploadedAt,
        localDataUrl: uploadedDocument.localDataUrl
      } : null,
      extraction: uploadedDocument ? uploadedDocument.extraction : null
    };

    setLoading(true);
    try {
      await transactionService.addTransaction(txn);
      await transactionService.addAuditLog({
        id: 'log_' + Date.now().toString(36),
        action: 'transaction_created',
        user: actor,
        timestamp: new Date().toISOString(),
        meta: {
          txn_id: txn.id,
          type: txn.type,
          amount: txn.amount,
          category: txn.category,
          business_id: txn.businessId,
          has_document: Boolean(txn.documentRef)
        }
      });
      showToast(toast, toastMsg, `${capitalize(txn.type)} of Rs ${txn.amount.toLocaleString('en-IN')} saved`, 3000);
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
    clearUpload();
    validation.clearAllUI(form);
  }

  function generateId() {
    return 'txn_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
  }

  document.addEventListener('DOMContentLoaded', init);
})();
