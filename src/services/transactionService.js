import { firebaseService } from './firebaseService.js';

const TXN_KEY = 'transactions';
const AUDIT_KEY = 'audit_logs';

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

export const transactionService = {
  async fetchTransactions(filters = {}) {
    if (firebaseService.isConfigured()) {
      const remote = await firebaseService.fetchTransactions(filters);
      if (Array.isArray(remote)) return remote;
    }

    let txns = readJson(TXN_KEY, []);
    if (filters.businessId && filters.businessId !== 'all') {
      txns = txns.filter((t) => t.business_id === filters.businessId);
    }
    if (filters.date) {
      txns = txns.filter((t) => t.date === filters.date);
    }
    return txns;
  },

  async addTransaction(txn) {
    if (firebaseService.isConfigured()) {
      await firebaseService.upsertTransaction(txn);
    }
    const txns = readJson(TXN_KEY, []);
    txns.push(txn);
    writeJson(TXN_KEY, txns);
    return txn;
  },

  async updateTransactionStatus(id, status, resolvedBy) {
    const updates = {
      status,
      resolved_at: new Date().toISOString(),
      resolved_by: resolvedBy || 'admin'
    };
    if (firebaseService.isConfigured()) {
      await firebaseService.updateTransaction(id, updates);
    }

    const txns = readJson(TXN_KEY, []);
    const idx = txns.findIndex((t) => t.id === id);
    if (idx !== -1) {
      txns[idx] = { ...txns[idx], ...updates };
      writeJson(TXN_KEY, txns);
      return txns[idx];
    }
    return null;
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
