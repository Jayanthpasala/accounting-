import { transactionService } from './transactionService.js';

function resolveActor(user) {
  if (!user) return { id: 'unknown', role: '', raw: null };
  if (typeof user === 'string') {
    return { id: user, role: user.toLowerCase() === 'admin' ? 'admin' : '', raw: user };
  }
  const id = user.username || user.email || user.uid || 'unknown';
  const role = (user.role || '').toLowerCase();
  return { id, role, raw: user };
}

function assertAdmin(user) {
  const actor = resolveActor(user);
  if (actor.role !== 'admin') {
    throw new Error('Only admin users can approve or reject transactions.');
  }
  return actor;
}

async function setApprovalStatus(id, status, user) {
  if (!id) throw new Error('Transaction id is required.');
  const actor = assertAdmin(user);

  const current = await transactionService.getTransactions({ id });
  const txn = Array.isArray(current) ? current.find((t) => t.id === id) : null;
  if (!txn) throw new Error('Transaction not found.');
  if ((txn.status || 'pending') !== 'pending') {
    throw new Error('Only pending transactions can be approved or rejected.');
  }

  await transactionService.updateTransaction(id, {
    status,
    resolvedBy: actor.id,
    resolvedAt: new Date().toISOString()
  });

  await transactionService.addAuditLog({
    id: 'log_' + Date.now().toString(36),
    action: status === 'approved' ? 'transaction_approved' : 'transaction_rejected',
    user: actor.id,
    timestamp: new Date().toISOString(),
    meta: {
      txn_id: id,
      previous_status: txn.status || 'pending',
      new_status: status
    }
  });

  return { id, status, updatedBy: actor.id };
}

export const approvalService = {
  async approveTransaction(id, user) {
    return setApprovalStatus(id, 'approved', user);
  },

  async rejectTransaction(id, user) {
    return setApprovalStatus(id, 'rejected', user);
  },

  async getPendingTransactions(filters = {}) {
    return transactionService.getTransactions({ ...filters, status: 'pending' });
  }
};
