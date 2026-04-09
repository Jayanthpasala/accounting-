/**
 * BI + Accounting Control — Global Config
 * Centralises Categories, Businesses, and Threshold parameters.
 */

const Config = (function () {
  'use strict';

  const STORAGE_KEY = 'app_settings';

  const DEFAULT_SETTINGS = {
    businesses: {
      biz_001: 'Al-Noor Supermarket',
      biz_002: 'Spice Route Restaurant',
      biz_003: 'Fresh Mart',
    },
    categories: {
      sale: [
        'Dine-in Sales',
        'Takeaway Sales',
        'Online Orders',
        'Catering',
        'Retail Sales',
        'Wholesale',
        'Other Income',
      ],
      expense: [
        'Food & Ingredients',
        'Utilities',
        'Rent',
        'Salaries',
        'Equipment',
        'Marketing',
        'Transport',
        'Maintenance',
        'Taxes & Fees',
        'Miscellaneous',
      ],
    },
    thresholds: {
      absoluteCeiling: 50000,
      multiplierCeiling: 5,
    }
  };

  /**
   * Fetch current settings. If none exist, persist and return defaults.
   */
  function get() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      save(DEFAULT_SETTINGS);
      return DEFAULT_SETTINGS;
    }
    try {
      return JSON.parse(raw);
    } catch (e) {
      console.warn('Config Error:', e);
      return DEFAULT_SETTINGS;
    }
  }

  /**
   * Save entirely new config object to LocalStorage.
   */
  function save(newConfig) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newConfig));
  }

  /**
   * Convenience lookup for Business display name.
   */
  function getBizName(id) {
    const s = get();
    return s.businesses[id] || id;
  }

  /**
   * Generates a unique business id for newly added locations.
   */
  function generateBizId() {
    return 'biz_' + Date.now().toString(36);
  }

  // Auto-init on load
  get();

  return {
    get,
    save,
    getBizName,
    generateBizId,
    DEFAULT_SETTINGS
  };
})();

if (typeof window !== 'undefined') {
  window.Config = Config;
}
