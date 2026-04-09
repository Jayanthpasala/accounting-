import { firebaseService } from './firebaseService.js';

const TXN_KEY = 'transactions';
const AUDIT_KEY = 'audit_logs';
const VALID_TYPES = new Set(['sale', 'expense']);
const VALID_STATUSES = new Set(['pending', 'approved', 'rejected']);

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch (_) {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function generateId() {
  return 'txn_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function normalizeTransaction(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const amount = Number(raw.amount);
  const normalized = {
    id: raw.id || generateId(),
    type: raw.type,
    amount: Number.isFinite(amount) ? amount : NaN,
    category: raw.category,
    businessId: raw.businessId || raw.business_id,
    date: raw.date,
    status: raw.status || 'pending',
    createdBy: raw.createdBy || raw.created_by,
    createdAt: raw.createdAt || raw.created_at || new Date().toISOString(),
    note: raw.note || null,
    documentRef: raw.documentRef || raw.document_ref || null,
    extraction: raw.extraction || null
  };

  return withLegacyAliases(normalized);
}

function normalizeUpdatePayload(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};

  if (raw.type !== undefined) out.type = raw.type;
  if (raw.amount !== undefined) out.amount = Number(raw.amount);
  if (raw.category !== undefined) out.category = raw.category;
  if (raw.businessId !== undefined || raw.business_id !== undefined) out.businessId = raw.businessId || raw.business_id;
  if (raw.date !== undefined) out.date = raw.date;
  if (raw.status !== undefined) out.status = raw.status;
  if (raw.createdBy !== undefined || raw.created_by !== undefined) out.createdBy = raw.createdBy || raw.created_by;
  if (raw.createdAt !== undefined || raw.created_at !== undefined) out.createdAt = raw.createdAt || raw.created_at;
  if (raw.note !== undefined) out.note = raw.note;
  if (raw.documentRef !== undefined || raw.document_ref !== undefined) out.documentRef = raw.documentRef || raw.document_ref;
  if (raw.extraction !== undefined) out.extraction = raw.extraction;
  if (raw.resolvedBy !== undefined || raw.resolved_by !== undefined) out.resolvedBy = raw.resolvedBy || raw.resolved_by;
  if (raw.resolvedAt !== undefined || raw.resolved_at !== undefined) out.resolvedAt = raw.resolvedAt || raw.resolved_at;

  return withLegacyAliases(out);
}

function withLegacyAliases(txn) {
  return {
    ...txn,
    business_id: txn.businessId,
    created_by: txn.createdBy,
    created_at: txn.createdAt,
    document_ref: txn.documentRef
  };
}

function validateTransaction(input, { isUpdate = false } = {}) {
  if (!input || typeof input !== 'object') {
    throw new Error('Transaction payload is required.');
  }

  const requiredFields = ['type', 'amount', 'category', 'businessId', 'date', 'createdBy'];
  if (!isUpdate) {
    requiredFields.forEach((field) => {
      const value = input[field] ?? input[toLegacy(field)];
      if (value === undefined || value === null || value === '') {
        throw new Error(`Missing required field: ${field}`);
      }
    });
  }

  const type = input.type;
  if (type !== undefined && !VALID_TYPES.has(type)) {
    throw new Error('Invalid transaction type. Allowed: sale, expense.');
  }

  const amount = Number(input.amount);
  if (input.amount !== undefined && (!Number.isFinite(amount) || amount <= 0)) {
    throw new Error('Invalid amount. Amount must be greater than 0.');
  }

  const status = input.status;
  if (status !== undefined && !VALID_STATUSES.has(status)) {
    throw new Error('Invalid status. Allowed: pending, approved, rejected.');
  }
}

function toLegacy(field) {
  if (field === 'businessId') return 'business_id';
  if (field === 'createdBy') return 'created_by';
  if (field === 'createdAt') return 'created_at';
  return field;
}

function matchFilters(txn, filters = {}) {
  const id = filters.id;
  const businessId = filters.businessId || filters.business_id;
  const status = filters.status;
  const type = filters.type;

  if (id && txn.id !== id) return false;
  if (businessId && businessId !== 'all' && txn.businessId !== businessId) return false;
  if (filters.date && txn.date !== filters.date) return false;
  if (status && txn.status !== status) return false;
  if (type && txn.type !== type) return false;
  return true;
}

export const transactionService = {
  async getTransactions(filters = {}) {
    const normalizedFilters = {
      ...filters,
      businessId: filters.businessId || filters.business_id
    };

    if (firebaseService.isConfigured()) {
      const remote = await firebaseService.fetchTransactions(normalizedFilters);
      if (Array.isArray(remote)) {
        return remote
          .map(normalizeTransaction)
          .filter(Boolean)
          .filter((txn) => matchFilters(txn, normalizedFilters))
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      }
    }

    const txns = readJson(TXN_KEY, [])
      .map(normalizeTransaction)
      .filter(Boolean)
      .filter((txn) => matchFilters(txn, normalizedFilters));

    return txns.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  async addTransaction(data) {
    validateTransaction(data);
    const txn = normalizeTransaction({
      ...data,
      status: data.status || 'pending',
      createdAt: data.createdAt || new Date().toISOString()
    });

    if (firebaseService.isConfigured()) {
      await firebaseService.upsertTransaction(txn);
    }

    const txns = readJson(TXN_KEY, []).map(normalizeTransaction).filter(Boolean);
    txns.push(txn);
    writeJson(TXN_KEY, txns.map(withLegacyAliases));
    return txn;
  },

  async updateTransaction(id, updates) {
    if (!id) throw new Error('Transaction id is required.');
    validateTransaction(updates || {}, { isUpdate: true });

    const normalizedUpdates = normalizeUpdatePayload(updates);

    if (firebaseService.isConfigured()) {
      await firebaseService.updateTransaction(id, normalizedUpdates);
    }

    const txns = readJson(TXN_KEY, []).map(normalizeTransaction).filter(Boolean);
    const idx = txns.findIndex((t) => t.id === id);
    if (idx !== -1) {
      txns[idx] = withLegacyAliases({ ...txns[idx], ...normalizedUpdates, id });
      writeJson(TXN_KEY, txns.map(withLegacyAliases));
      return txns[idx];
    }
    return null;
  },

  async fetchTransactions(filters = {}) {
    return this.getTransactions(filters);
  },

  async updateTransactionStatus(id, status, resolvedBy) {
    return this.updateTransaction(id, {
      status,
      resolvedBy: resolvedBy || 'admin',
      resolvedAt: new Date().toISOString()
    });
  },

  async addAuditLog(entry) {
    if (firebaseService.isConfigured()) {
      await firebaseService.addAuditLog(entry);
    }
    const logs = readJson(AUDIT_KEY, []);
    logs.push(entry);
    writeJson(AUDIT_KEY, logs);
    return entry;
  },

  async fetchAuditLogs() {
    if (firebaseService.isConfigured()) {
      const remote = await firebaseService.fetchAuditLogs();
      if (Array.isArray(remote)) return remote;
    }
    return readJson(AUDIT_KEY, []);
  }
};
