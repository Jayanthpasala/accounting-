import { hasFirebaseEnv } from '../config/firebase.js';

/**
 * Firebase adapter placeholder.
 * This keeps the architecture ready for Firebase while localStorage remains
 * the default runtime for this static app.
 */
export const firebaseService = {
  isConfigured() {
    return hasFirebaseEnv() && typeof window.FirebaseService !== 'undefined';
  },

  async upsertTransaction(txn) {
    if (!this.isConfigured()) return null;
    return window.FirebaseService.upsertTransaction(txn);
  },

  async fetchTransactions(filters = {}) {
    if (!this.isConfigured()) return null;
    return window.FirebaseService.fetchTransactions(filters);
  },

  async updateTransaction(id, updates) {
    if (!this.isConfigured()) return null;
    return window.FirebaseService.updateTransaction(id, updates);
  },

  async addAuditLog(entry) {
    if (!this.isConfigured()) return null;
    return window.FirebaseService.addAuditLog(entry);
  },

  async fetchAuditLogs(filters = {}) {
    if (!this.isConfigured()) return null;
    return window.FirebaseService.fetchAuditLogs(filters);
  }
};
