import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  setDoc,
  updateDoc,
  addDoc,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import { getFirebaseInstances, hasFirebaseEnv } from '../config/firebase.js';

function mapDoc(snapshot) {
  return { id: snapshot.id, ...snapshot.data() };
}

export const firebaseService = {
  isConfigured() {
    return hasFirebaseEnv();
  },

  getCurrentUser() {
    if (!this.isConfigured()) return null;
    const { auth } = getFirebaseInstances();
    return auth.currentUser;
  },

  onAuthStateChanged(callback) {
    if (!this.isConfigured()) return () => {};
    const { auth } = getFirebaseInstances();
    return onAuthStateChanged(auth, callback);
  },

  async signIn(email, password) {
    if (!this.isConfigured()) throw new Error('Firebase is not configured.');
    const { auth } = getFirebaseInstances();
    const credential = await signInWithEmailAndPassword(auth, email, password);
    return credential.user;
  },

  async signOut() {
    if (!this.isConfigured()) return;
    const { auth } = getFirebaseInstances();
    await signOut(auth);
  },

  async fetchUserProfile(uid) {
    if (!this.isConfigured() || !uid) return null;
    const { db } = getFirebaseInstances();
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? mapDoc(snap) : null;
  },

  async upsertTransaction(txn) {
    if (!this.isConfigured()) return null;
    const { db } = getFirebaseInstances();
    await setDoc(doc(db, 'transactions', txn.id), {
      ...txn,
      updated_at: new Date().toISOString(),
      updated_at_server: serverTimestamp()
    }, { merge: true });
    return txn.id;
  },

  async fetchTransactions(filters = {}) {
    if (!this.isConfigured()) return null;
    const { db } = getFirebaseInstances();
    const constraints = [];

    if (filters.id) constraints.push(where('id', '==', filters.id));
    const businessId = filters.businessId || filters.business_id;
    if (businessId && businessId !== 'all') constraints.push(where('businessId', '==', businessId));
    if (filters.date) constraints.push(where('date', '==', filters.date));
    if (filters.status) constraints.push(where('status', '==', filters.status));
    if (filters.type) constraints.push(where('type', '==', filters.type));

    const col = collection(db, 'transactions');
    const snaps = constraints.length ? await getDocs(query(col, ...constraints)) : await getDocs(col);
    return snaps.docs.map(mapDoc);
  },

  async updateTransaction(id, updates) {
    if (!this.isConfigured()) return null;
    const { db } = getFirebaseInstances();
    await updateDoc(doc(db, 'transactions', id), {
      ...updates,
      updated_at: new Date().toISOString(),
      updated_at_server: serverTimestamp()
    });
    return id;
  },

  async addAuditLog(entry) {
    if (!this.isConfigured()) return null;
    const { db } = getFirebaseInstances();
    const result = await addDoc(collection(db, 'audit_logs'), {
      ...entry,
      created_at: entry.created_at || new Date().toISOString(),
      created_at_server: serverTimestamp()
    });
    return result.id;
  },

  async fetchAuditLogs() {
    if (!this.isConfigured()) return [];
    const { db } = getFirebaseInstances();
    const snaps = await getDocs(collection(db, 'audit_logs'));
    return snaps.docs.map(mapDoc);
  }
};
